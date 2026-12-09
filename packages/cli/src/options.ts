/**
 * Caption options shared by the web UI, the HTTP API and the job runner, plus
 * small path helpers. Everything arriving over HTTP is validated here.
 */

import { existsSync, statSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";

/** The layout options the page can send. All optional; blank means "use the default". */
export type UiOptions = {
	position?: "top" | "middle" | "bottom";
	marginV?: number;
	maxChars?: number;
	fontSize?: number;
	marginL?: number;
	marginR?: number;
	box?: boolean;
	fontsDir?: string;
	referenceText?: string;
	output?: string;
	regen?: boolean;
	/** Hint for automatic speaker detection. */
	speakers?: number;
};

const POSITIONS = new Set(["top", "middle", "bottom"]);

export function finiteNumber(
	v: unknown,
	label: string,
	min: number,
	max: number,
): number | undefined {
	if (v === undefined || v === null || v === "") return undefined;
	const n = Number(v);
	if (!Number.isFinite(n) || n < min || n > max) {
		throw new Error(`${label} must be a number between ${min} and ${max}`);
	}
	return n;
}

/** Validate untrusted JSON from the page into typed options. Throws on bad input. */
export function parseUiOptions(raw: unknown): UiOptions {
	const o = (raw ?? {}) as Record<string, unknown>;
	const position = o.position === "" || o.position === undefined ? undefined : String(o.position);
	if (position !== undefined && !POSITIONS.has(position)) {
		throw new Error("position must be top, middle or bottom");
	}
	const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
	return {
		position: position as UiOptions["position"],
		marginV: finiteNumber(o.marginV, "Margin from edge", 0, 4000),
		maxChars: finiteNumber(o.maxChars, "Characters per line", 8, 120),
		fontSize: finiteNumber(o.fontSize, "Font size", 8, 400),
		marginL: finiteNumber(o.marginL, "Left margin", 0, 2000),
		marginR: finiteNumber(o.marginR, "Right margin", 0, 2000),
		box: o.box === true,
		fontsDir: text(o.fontsDir),
		referenceText: text(o.referenceText),
		output: text(o.output),
		regen: o.regen === true,
		speakers: finiteNumber(o.speakers, "Number of speakers", 1, 99),
	};
}

/** CLI layout flags for the options (shared by caption and burn). */
export function layoutFlags(o: UiOptions): string[] {
	const flags: string[] = [];
	if (o.position && o.position !== "bottom") flags.push("--position", o.position);
	if (o.marginV !== undefined) flags.push("--margin-v", String(o.marginV));
	if (o.maxChars !== undefined) flags.push("--max-chars", String(o.maxChars));
	if (o.fontSize !== undefined) flags.push("--font-size", String(o.fontSize));
	if (o.marginL !== undefined) flags.push("--margin-l", String(o.marginL));
	if (o.marginR !== undefined) flags.push("--margin-r", String(o.marginR));
	if (o.box) flags.push("--box");
	if (o.fontsDir) flags.push("--fonts-dir", resolve(o.fontsDir));
	return flags;
}

export function cwiPathFor(video: string): string {
	return video.replace(/\.[^.]+$/, ".cwi.json");
}

/** Resolve a user-typed path (supports ~) and require it to be an existing file. */
export function resolveVideoPath(input: unknown): string {
	if (typeof input !== "string" || !input.trim()) throw new Error("Enter a video file path");
	let p = input.trim().replace(/^["']|["']$/g, "");
	if (p === "~" || p.startsWith("~/")) p = join(process.env.HOME ?? "", p.slice(1));
	p = resolve(p);
	if (!existsSync(p)) throw new Error(`File not found: ${p}`);
	if (!statSync(p).isFile()) throw new Error(`Not a file: ${p}`);
	return p;
}

const VIDEO_EXTS = new Set([".mp4", ".mov", ".mkv", ".webm", ".m4v", ".avi"]);

/** Reduce an uploaded file name to a safe base name with a video extension, or null. */
export function safeUploadName(input: string | null): string | null {
	if (!input) return null;
	const base = basename(input.replace(/\\/g, "/")).replace(/[^\w.\- ]/g, "_");
	return VIDEO_EXTS.has(extname(base).toLowerCase()) ? base : null;
}
