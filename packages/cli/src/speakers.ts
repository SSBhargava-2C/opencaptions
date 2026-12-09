/**
 * Manual speaker marking. Automatic diarization needs pyannote plus a Hugging Face
 * token; without it every caption lands on one speaker. These helpers let a person
 * define the cast and say who speaks each caption.
 */

import { type CWIDocument, SPEAKER_COLORS, type Speaker } from "@opencaptions/types";

const HEX = /^#[0-9a-fA-F]{6}$/;

export type CastInput = { id: string; name: string; color: string };

export type SpeakerEdits = {
	/** The full cast after editing. Speakers not listed here are removed if unused. */
	cast: CastInput[];
	/** Caption index (0-based) to speaker id. Captions not listed keep their speaker. */
	assignments: Array<{ index: number; speaker: string }>;
};

/** First palette colour not already used by the cast. */
export function nextSpeakerColor(cast: Pick<Speaker, "color">[]): string {
	const used = new Set(cast.map((s) => s.color.toLowerCase()));
	return SPEAKER_COLORS.find((c) => !used.has(c.toLowerCase())) ?? SPEAKER_COLORS[0];
}

/** Build a speaker, borrowing the first speaker's voice profile so the document stays valid. */
export function makeSpeaker(doc: CWIDocument, id: string, name?: string, color?: string): Speaker {
	const base = doc.cast[0]?.voice_profile ?? {
		pitch_baseline_hz: 150,
		pitch_p10: 100,
		pitch_p90: 220,
		volume_baseline_db: -20,
		volume_p10: -30,
		volume_p90: -10,
	};
	return {
		id,
		name: name ?? `Speaker ${doc.cast.length + 1}`,
		color: color ?? nextSpeakerColor(doc.cast),
		voice_profile: { ...base },
	};
}

/** Add a new speaker to the document's cast and return it. */
export function addSpeaker(doc: CWIDocument, id: string, name?: string, color?: string): Speaker {
	const speaker = makeSpeaker(doc, id, name, color);
	doc.cast.push(speaker);
	return speaker;
}

export type SpeakerSummary = { speakers: number; reassigned: number; removed: number };

/** Apply cast and assignment edits to a copy of the document. Throws on invalid input. */
export function applySpeakerEdits(
	doc: CWIDocument,
	edits: SpeakerEdits,
): { document: CWIDocument; summary: SpeakerSummary } {
	const next: CWIDocument = structuredClone(doc);
	const errors: string[] = [];

	const ids = new Set<string>();
	for (const c of edits.cast) {
		if (!c.id.trim()) errors.push("Every speaker needs an id");
		if (ids.has(c.id)) errors.push(`Duplicate speaker id "${c.id}"`);
		ids.add(c.id);
		if (!c.name.trim()) errors.push(`Speaker ${c.id} needs a name`);
		if (!HEX.test(c.color)) errors.push(`Speaker ${c.id}: colour must be #RRGGBB`);
	}
	if (ids.size === 0) errors.push("At least one speaker is required");

	for (const a of edits.assignments) {
		if (!Number.isInteger(a.index) || a.index < 0 || a.index >= next.captions.length) {
			errors.push(`No caption ${a.index + 1}`);
		} else if (!ids.has(a.speaker)) {
			errors.push(`Caption ${a.index + 1}: unknown speaker "${a.speaker}"`);
		}
	}
	if (errors.length > 0) throw new Error(errors.join("\n"));

	// Build the new cast, keeping each existing speaker's voice profile.
	const old = new Map(next.cast.map((s) => [s.id, s]));
	const rebuilt: Speaker[] = [];
	for (const c of edits.cast) {
		const existing = old.get(c.id);
		if (existing) {
			rebuilt.push({ ...existing, name: c.name.trim(), color: c.color });
		} else {
			rebuilt.push(makeSpeaker(next, c.id, c.name.trim(), c.color));
		}
	}

	let reassigned = 0;
	for (const a of edits.assignments) {
		const cap = next.captions[a.index];
		if (cap.speaker_id !== a.speaker) {
			cap.speaker_id = a.speaker;
			reassigned++;
		}
	}

	// A caption must never point at a speaker that no longer exists.
	const keep = new Set(rebuilt.map((s) => s.id));
	const orphan = next.captions.find((c) => !keep.has(c.speaker_id));
	if (orphan) {
		throw new Error(
			`Speaker "${orphan.speaker_id}" is still used by a caption. Reassign those captions or keep the speaker.`,
		);
	}

	const removed = next.cast.filter((s) => !keep.has(s.id)).length;
	next.cast = rebuilt;
	return { document: next, summary: { speakers: rebuilt.length, reassigned, removed } };
}
