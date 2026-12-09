/**
 * `opencaptions ui` — a local web page to pick a video by path, set caption layout,
 * preview a frame, and run the burn-in. It shells out to the same CLI commands, so
 * the UI and the terminal always agree.
 *
 * Safety: binds to 127.0.0.1 only, rejects foreign Host/Origin headers (DNS
 * rebinding and cross-site requests), takes only JSON bodies, passes arguments as
 * an argv array (never through a shell), and serves video only from job outputs.
 */

import { spawn } from "node:child_process";
import {
	copyFileSync,
	existsSync,
	mkdtempSync,
	readFileSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { exportASS } from "@opencaptions/renderer";
import type { CWIDocument } from "@opencaptions/types";
import { type TextEdit, applyTextEdits } from "./review.js";
import { type SpeakerEdits, applySpeakerEdits } from "./speakers.js";
import { UI_HTML } from "./ui-page.js";
import { probeDuration, probeVideo, renderFrame } from "./video.js";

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

function finiteNumber(v: unknown, label: string, min: number, max: number): number | undefined {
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

/** True when Host (and Origin, if sent) point at this local server. */
export function isLocalRequest(host: string | null, origin: string | null): boolean {
	if (!host || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return false;
	return origin === null || origin === `http://${host}`;
}

type Job = {
	id: string;
	status: "running" | "done" | "error";
	log: string[];
	output?: string;
};

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

function json(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "content-type": "application/json" },
	});
}

function serveFile(path: string, req: Request): Response {
	const size = statSync(path).size;
	const file = Bun.file(path);
	const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
	if (!range) {
		return new Response(file, {
			headers: {
				"content-type": "video/mp4",
				"accept-ranges": "bytes",
				"content-length": String(size),
			},
		});
	}
	const start = range[1]
		? Number.parseInt(range[1], 10)
		: Math.max(0, size - Number.parseInt(range[2], 10));
	const end = range[1] && range[2] ? Math.min(Number.parseInt(range[2], 10), size - 1) : size - 1;
	if (start > end || start >= size) {
		return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
	}
	return new Response(file.slice(start, end + 1), {
		status: 206,
		headers: {
			"content-type": "video/mp4",
			"accept-ranges": "bytes",
			"content-range": `bytes ${start}-${end}/${size}`,
			"content-length": String(end - start + 1),
		},
	});
}

export function startUiServer(port: number): { url: string; stop: () => void } {
	const jobs = new Map<string, Job>();
	/** Source videos the page may stream back for the speaker panel, keyed by random id. */
	const sources = new Map<string, string>();
	const cliEntry = process.argv[1];

	function startJob(video: string, o: UiOptions): Job {
		const args = [cliEntry, "caption", video];
		if (o.regen) args.push("--regen");
		if (o.speakers !== undefined) args.push("--speakers", String(Math.round(o.speakers)));
		if (o.referenceText) args.push("--reference-text", resolve(o.referenceText));
		if (o.output) args.push("--output", resolve(o.output));
		args.push(...layoutFlags(o));

		const job: Job = { id: crypto.randomUUID(), status: "running", log: [] };
		job.output = resolve(o.output ?? video.replace(/\.[^.]+$/, ".captioned.mp4"));
		jobs.set(job.id, job);

		const child = spawn(process.execPath, args, { stdio: ["ignore", "pipe", "pipe"] });
		const onData = (chunk: Buffer) => {
			for (const line of chunk.toString().replace(ANSI, "").split(/\r?\n/)) {
				if (line.trim()) job.log.push(line);
			}
		};
		child.stdout.on("data", onData);
		child.stderr.on("data", onData);
		child.on("error", (err) => {
			job.log.push(`Error: ${err.message}`);
			job.status = "error";
		});
		child.on("close", (code) => {
			if (job.status === "running") job.status = code === 0 ? "done" : "error";
		});
		return job;
	}

	async function handle(req: Request): Promise<Response> {
		const url = new URL(req.url);
		if (!isLocalRequest(req.headers.get("host"), req.headers.get("origin"))) {
			return new Response("Forbidden", { status: 403 });
		}
		if (req.method === "GET" && url.pathname === "/") {
			return new Response(UI_HTML, { headers: { "content-type": "text/html; charset=utf-8" } });
		}

		if (req.method === "GET" && url.pathname.startsWith("/api/jobs/")) {
			const job = jobs.get(url.pathname.slice("/api/jobs/".length));
			if (!job) return json({ error: "Unknown job" }, 404);
			return json({
				status: job.status,
				log: job.log,
				output: job.status === "done" ? job.output : null,
			});
		}

		if (req.method === "GET" && url.pathname.startsWith("/api/video/")) {
			const job = jobs.get(url.pathname.slice("/api/video/".length));
			if (!job?.output || job.status !== "done" || !existsSync(job.output)) {
				return new Response("Not found", { status: 404 });
			}
			return serveFile(job.output, req);
		}

		if (req.method === "GET" && url.pathname.startsWith("/api/source/")) {
			const path = sources.get(url.pathname.slice("/api/source/".length));
			if (!path || !existsSync(path)) return new Response("Not found", { status: 404 });
			return serveFile(path, req);
		}

		if (req.method !== "POST" || !req.headers.get("content-type")?.includes("application/json")) {
			return new Response("Not found", { status: 404 });
		}

		try {
			const body = (await req.json()) as Record<string, unknown>;
			const video = resolveVideoPath(body.path);

			if (url.pathname === "/api/probe") {
				const [size, duration] = await Promise.all([probeVideo(video), probeDuration(video)]);
				const cwi = cwiPathFor(video);
				let captions: number | null = null;
				if (existsSync(cwi)) {
					captions = (JSON.parse(readFileSync(cwi, "utf-8")) as CWIDocument).captions.length;
				}
				return json({
					name: basename(video),
					size,
					duration,
					hasCaptions: captions !== null,
					captions,
				});
			}

			if (url.pathname === "/api/captions") {
				const cwi = cwiPathFor(video);
				if (!existsSync(cwi))
					return json({ error: "No captions yet. Run once to generate them." }, 409);
				const doc = JSON.parse(readFileSync(cwi, "utf-8")) as CWIDocument;
				let sourceId = [...sources.entries()].find(([, p]) => p === video)?.[0];
				if (!sourceId) {
					sourceId = crypto.randomUUID();
					sources.set(sourceId, video);
				}
				return json({
					sourceId,
					cast: doc.cast.map((s) => ({ id: s.id, name: s.name, color: s.color })),
					captions: doc.captions.map((c, index) => ({
						index,
						start: c.start,
						end: c.end,
						speaker: c.speaker_id,
						text: c.words.map((w) => (w.emphasis ? `*${w.text}*` : w.text)).join(" "),
					})),
				});
			}

			if (url.pathname === "/api/speakers") {
				const cwi = cwiPathFor(video);
				if (!existsSync(cwi))
					return json({ error: "No captions yet. Run once to generate them." }, 409);
				const doc = JSON.parse(readFileSync(cwi, "utf-8")) as CWIDocument;
				const edits = body as unknown as Partial<SpeakerEdits>;
				if (!Array.isArray(edits.cast) || !Array.isArray(edits.assignments)) {
					return json({ error: "Expected cast and assignments" }, 400);
				}
				const result = applySpeakerEdits(doc, { cast: edits.cast, assignments: edits.assignments });
				const texts = (body as { texts?: TextEdit[] }).texts;
				let textsChanged = 0;
				if (texts !== undefined) {
					if (!Array.isArray(texts)) return json({ error: "texts must be a list" }, 400);
					const t = applyTextEdits(result.document, texts);
					result.document = t.document;
					textsChanged = t.changed;
				}
				copyFileSync(cwi, `${cwi}.bak`);
				writeFileSync(cwi, JSON.stringify(result.document, null, 2));
				return json({ ...result.summary, textsChanged });
			}

			const options = parseUiOptions(body.options);

			if (url.pathname === "/api/run") {
				const job = startJob(video, options);
				return json({ jobId: job.id });
			}

			if (url.pathname === "/api/preview") {
				const cwi = cwiPathFor(video);
				if (!existsSync(cwi)) {
					return json(
						{ error: "No captions yet. Run once to generate them, then previews are quick." },
						409,
					);
				}
				const doc = JSON.parse(readFileSync(cwi, "utf-8")) as CWIDocument;
				if (!doc.metadata.video) {
					const size = await probeVideo(video);
					if (size) doc.metadata.video = size;
				}
				const dir = mkdtempSync(join(tmpdir(), "opencaptions-preview-"));
				const assFile = join(dir, "preview.ass");
				const png = join(dir, "frame.png");
				writeFileSync(
					assFile,
					exportASS(doc, {
						baseFontSize: options.fontSize,
						marginL: options.marginL,
						marginR: options.marginR,
						marginV: options.marginV,
						maxCharsPerLine: options.maxChars,
						alignment:
							options.position === "top" ? 8 : options.position === "middle" ? 5 : undefined,
						backgroundBox: options.box,
					}),
				);
				const time = finiteNumber(body.time, "Time", 0, 86400) ?? 0;
				await renderFrame({
					video,
					assFile,
					time,
					output: png,
					fontsDir: options.fontsDir ? resolve(options.fontsDir) : undefined,
				});
				return new Response(Bun.file(png), { headers: { "content-type": "image/png" } });
			}
		} catch (err) {
			return json({ error: err instanceof Error ? err.message : String(err) }, 400);
		}
		return new Response("Not found", { status: 404 });
	}

	const server = Bun.serve({ hostname: "127.0.0.1", port, fetch: handle });
	return { url: `http://127.0.0.1:${server.port}`, stop: () => server.stop() };
}
