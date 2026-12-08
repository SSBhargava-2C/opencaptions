/**
 * Review loop: turn a CWI document into a plain-text file a producer can edit in
 * any editor, then apply the edits back. Emphasis edits are also returned as
 * MapperCorrection pairs, the training signal for the learned mapper.
 *
 * File format:
 *
 *   @S0  Host   #6B8AFF
 *   001 [S0] 0:03.2  Welcome to *the* show
 *
 * - `@id  Name  #hex` lines edit the cast (name, colour).
 * - Caption lines are `NNN [speaker] m:ss.s  text`. Edit the text to fix words,
 *   change the speaker in the brackets, wrap a word in *stars* to emphasize it.
 * - Leave a caption's text empty to delete it. Lines you remove are left unchanged.
 */

import type { CWIDocument, CWIWord, CaptionEvent, MapperCorrection } from "@opencaptions/types";

const HEX = /^#[0-9a-fA-F]{6}$/;

export function formatClock(seconds: number): string {
	const m = Math.floor(seconds / 60);
	const s = seconds - m * 60;
	return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

function wordToken(w: CWIWord): string {
	return w.emphasis ? `*${w.text}*` : w.text;
}

export function renderReview(doc: CWIDocument): string {
	const lines: string[] = [
		"# OpenCaptions review. Edit, save, then run: opencaptions apply <doc.cwi.json> <this file>",
		"# Cast:     @id  Name  #hexcolor",
		"# Captions: NNN [speaker] time  text   (*word* = emphasis, empty text = delete the caption)",
		"",
	];
	for (const s of doc.cast) lines.push(`@${s.id}  ${s.name}  ${s.color}`);
	lines.push("");
	doc.captions.forEach((c, i) => {
		const n = String(i + 1).padStart(3, "0");
		lines.push(
			`${n} [${c.speaker_id}] ${formatClock(c.start)}  ${c.words.map(wordToken).join(" ")}`,
		);
	});
	return `${lines.join("\n")}\n`;
}

export type ReviewSummary = {
	textEdits: number;
	speakerChanges: number;
	emphasisChanges: number;
	deleted: number;
	castChanges: number;
};

export type ApplyResult = {
	document: CWIDocument;
	corrections: MapperCorrection[];
	summary: ReviewSummary;
};

type Token = { text: string; emphasis: boolean };

function tokenize(text: string): Token[] {
	return text
		.split(/\s+/)
		.filter(Boolean)
		.map((raw) => {
			const emphasis = raw.length > 2 && raw.startsWith("*") && raw.endsWith("*");
			return { text: raw.replace(/^\*+|\*+$/g, ""), emphasis };
		})
		.filter((t) => t.text.length > 0);
}

/** Rebuild a caption's words from edited tokens. Same count keeps timing exactly. */
function rebuildWords(old: CWIWord[], tokens: Token[]): CWIWord[] {
	if (tokens.length === old.length) {
		return old.map((w, i) => ({ ...w, text: tokens[i].text, emphasis: tokens[i].emphasis }));
	}
	// Word count changed: spread the new words evenly across the same time span and
	// borrow weight/size from the proportionally nearest original word.
	const start = old[0].start;
	const end = old[old.length - 1].end;
	const step = (end - start) / tokens.length;
	return tokens.map((t, i) => {
		const src = old[Math.min(old.length - 1, Math.floor((i / tokens.length) * old.length))];
		return {
			...src,
			text: t.text,
			start: start + i * step,
			end: start + (i + 1) * step,
			emphasis: t.emphasis,
		};
	});
}

export function applyReview(doc: CWIDocument, reviewText: string): ApplyResult {
	const next: CWIDocument = structuredClone(doc);
	const summary: ReviewSummary = {
		textEdits: 0,
		speakerChanges: 0,
		emphasisChanges: 0,
		deleted: 0,
		castChanges: 0,
	};
	const corrections: MapperCorrection[] = [];
	const originals = doc.captions;
	const deletedIndexes = new Set<number>();
	const errors: string[] = [];

	const lines = reviewText.split("\n");
	lines.forEach((raw, lineNo) => {
		const line = raw.trim();
		if (!line || line.startsWith("#")) return;
		const where = `line ${lineNo + 1}`;

		const castMatch = line.match(/^@(\S+)\s+(.+?)\s+(#[0-9a-fA-F]{6})$/);
		if (line.startsWith("@")) {
			if (!castMatch) {
				errors.push(`${where}: cast lines look like "@S0  Host  #6B8AFF"`);
				return;
			}
			const speaker = next.cast.find((s) => s.id === castMatch[1]);
			if (!speaker) {
				errors.push(`${where}: unknown speaker "${castMatch[1]}"`);
				return;
			}
			if (!HEX.test(castMatch[3])) {
				errors.push(`${where}: colour must be #RRGGBB`);
				return;
			}
			if (
				speaker.name !== castMatch[2] ||
				speaker.color.toLowerCase() !== castMatch[3].toLowerCase()
			) {
				speaker.name = castMatch[2];
				speaker.color = castMatch[3];
				summary.castChanges++;
			}
			return;
		}

		const capMatch = line.match(/^(\d+)\s+\[([^\]]+)\]\s+\d+:\d{2}(?:\.\d)?\s*(.*)$/);
		if (!capMatch) {
			errors.push(`${where}: could not read "${line.slice(0, 40)}"`);
			return;
		}
		const index = Number.parseInt(capMatch[1], 10) - 1;
		const target = next.captions[index];
		if (!target) {
			errors.push(`${where}: no caption ${capMatch[1]}`);
			return;
		}
		const original: CaptionEvent = originals[index];

		const speakerId = capMatch[2];
		if (!next.cast.some((s) => s.id === speakerId)) {
			errors.push(`${where}: unknown speaker "${speakerId}"`);
			return;
		}
		if (speakerId !== target.speaker_id) {
			target.speaker_id = speakerId;
			summary.speakerChanges++;
		}

		const tokens = tokenize(capMatch[3]);
		if (tokens.length === 0) {
			deletedIndexes.add(index);
			summary.deleted++;
			return;
		}

		const oldText = original.words.map((w) => w.text).join(" ");
		if (tokens.map((t) => t.text).join(" ") !== oldText) summary.textEdits++;

		target.words = rebuildWords(original.words, tokens);

		// Emphasis flips on an unchanged word are mapper corrections.
		if (tokens.length === original.words.length && original.intent) {
			original.words.forEach((w, i) => {
				if (w.emphasis === tokens[i].emphasis) return;
				summary.emphasisChanges++;
				corrections.push({
					trace_id: doc.metadata.trace_id ?? "local",
					correction_id: crypto.randomUUID(),
					intent_snapshot: original.intent as NonNullable<typeof original.intent>,
					predicted: { weight: w.weight, size: w.size, emphasis: w.emphasis },
					corrected: { weight: w.weight, size: w.size, emphasis: tokens[i].emphasis },
				});
			});
		} else if (tokens.length === original.words.length) {
			original.words.forEach((w, i) => {
				if (w.emphasis !== tokens[i].emphasis) summary.emphasisChanges++;
			});
		}
	});

	if (errors.length > 0) {
		throw new Error(`Review file has problems, nothing applied:\n  ${errors.join("\n  ")}`);
	}

	next.captions = next.captions.filter((_, i) => !deletedIndexes.has(i));
	return { document: next, corrections, summary };
}
