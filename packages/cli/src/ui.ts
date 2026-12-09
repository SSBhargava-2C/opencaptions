/**
 * `opencaptions ui` — the local web page plus a small HTTP API (/api/v1) that a
 * mobile app can use to upload videos, start captioning and follow progress.
 * Videos and jobs live in the library database (library.ts); jobs run one at a time
 * through the same CLI commands as the terminal (jobs.ts).
 *
 * Safety:
 * - Binds to 127.0.0.1 unless started with --host (e.g. 0.0.0.0 for phones on the
 *   same Wi-Fi). The web page and every path-based route (/api/probe, /api/preview,
 *   ...) answer only a browser on this computer: loopback address plus matching
 *   Host/Origin (blocks DNS rebinding and cross-site requests).
 * - /api/v1 from any other device needs `Authorization: Bearer <token>`. The token
 *   is generated once and kept in ~/.opencaptions/api-token (or OPENCAPTIONS_API_TOKEN).
 * - Remote callers can never pass file paths: options naming files are dropped.
 * - Arguments go to the CLI as an argv array, never through a shell.
 */

import { timingSafeEqual } from "node:crypto";
import {
	chmodSync,
	copyFileSync,
	createWriteStream,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { networkInterfaces, tmpdir } from "node:os";
import { basename, extname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { exportASS } from "@opencaptions/renderer";
import type { CWIDocument } from "@opencaptions/types";
import { JobRunner } from "./jobs.js";
import { type JobRecord, Library, type VideoRecord, uploadsDir } from "./library.js";
import {
	type UiOptions,
	cwiPathFor,
	finiteNumber,
	parseUiOptions,
	resolveVideoPath,
	safeUploadName,
} from "./options.js";
import { type TextEdit, applyTextEdits } from "./review.js";
import { type SpeakerEdits, applySpeakerEdits } from "./speakers.js";
import { UI_HTML } from "./ui-page.js";
import { probeDuration, probeVideo, renderFrame } from "./video.js";

export {
	type UiOptions,
	cwiPathFor,
	layoutFlags,
	parseUiOptions,
	resolveVideoPath,
	safeUploadName,
} from "./options.js";

/** True when Host (and Origin, if sent) point at this local server. */
export function isLocalRequest(host: string | null, origin: string | null): boolean {
	if (!host || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return false;
	return origin === null || origin === `http://${host}`;
}

export function isLoopback(address: string | undefined): boolean {
	return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
}

/** Options a remote (API) caller may set: anything that names a file on this computer is dropped. */
export function remoteSafeOptions(o: UiOptions): UiOptions {
	const { fontsDir: _f, referenceText: _r, output: _o, ...safe } = o;
	return safe;
}

/** The API token: OPENCAPTIONS_API_TOKEN, else the saved one, else a new one saved with 0600. */
export function loadApiToken(home: string): string {
	const fromEnv = process.env.OPENCAPTIONS_API_TOKEN?.trim();
	if (fromEnv) return fromEnv;
	const file = join(home, "api-token");
	if (existsSync(file)) {
		const saved = readFileSync(file, "utf-8").trim();
		if (saved) return saved;
	}
	const token = Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("base64url");
	mkdirSync(home, { recursive: true });
	writeFileSync(file, `${token}\n`, { mode: 0o600 });
	chmodSync(file, 0o600);
	return token;
}

function tokenMatches(given: string | null, expected: string): boolean {
	if (!given) return false;
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

function json(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "content-type": "application/json" },
	});
}

const MIME: Record<string, string> = {
	".mp4": "video/mp4",
	".m4v": "video/mp4",
	".mov": "video/quicktime",
	".webm": "video/webm",
	".mkv": "video/x-matroska",
	".avi": "video/x-msvideo",
};

function serveFile(path: string, req: Request): Response {
	const size = statSync(path).size;
	const file = Bun.file(path);
	const type = MIME[extname(path).toLowerCase()] ?? "application/octet-stream";
	const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
	if (!range) {
		return new Response(file, {
			headers: { "content-type": type, "accept-ranges": "bytes", "content-length": String(size) },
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
			"content-type": type,
			"accept-ranges": "bytes",
			"content-range": `bytes ${start}-${end}/${size}`,
			"content-length": String(end - start + 1),
		},
	});
}

function readCwi(video: VideoRecord): CWIDocument | null {
	const cwi = cwiPathFor(video.path);
	if (!existsSync(cwi)) return null;
	return JSON.parse(readFileSync(cwi, "utf-8")) as CWIDocument;
}

export function jobView(job: JobRecord, withLog = false) {
	return {
		id: job.id,
		video_id: job.video_id,
		status: job.status,
		step: job.step,
		step_total: job.step_total,
		label: job.label,
		percent: job.percent,
		error: job.error,
		created_at: job.created_at,
		started_at: job.started_at,
		finished_at: job.finished_at,
		output_url:
			job.status === "done" && job.output_path && existsSync(job.output_path)
				? `/api/v1/jobs/${job.id}/output`
				: null,
		...(withLog ? { log: job.log ? job.log.split("\n") : [] } : {}),
	};
}

export type ServerOptions = {
	port: number;
	/** Interface to bind. Default 127.0.0.1 (this computer only). */
	host?: string;
	/** Library location (tests use a temp folder). Default ~/.opencaptions. */
	home?: string;
	/** Command that runs the CLI (tests substitute a stub). */
	cli?: string[];
};

export type UiServer = {
	url: string;
	/** Addresses other devices can use, when bound beyond loopback. */
	lanUrls: string[];
	token: string;
	library: Library;
	stop: () => void;
};

export function startUiServer(opts: ServerOptions | number): UiServer {
	const o: ServerOptions = typeof opts === "number" ? { port: opts } : opts;
	const host = o.host ?? "127.0.0.1";
	const library = new Library(o.home);
	library.failInterruptedJobs();
	library.importUploads();
	// Imported videos have no size/length yet: read them in the background. Records
	// whose file is gone, or is not a readable video, are dropped from the list (the
	// files themselves are left alone).
	void (async () => {
		for (const v of library.listVideos()) {
			if (!existsSync(v.path)) {
				library.deleteVideo(v.id, { keepFiles: true });
				continue;
			}
			if (v.duration !== null) continue;
			const [size, duration] = await Promise.all([probeVideo(v.path), probeDuration(v.path)]);
			if (!size && !duration) {
				library.deleteVideo(v.id, { keepFiles: true });
				continue;
			}
			library.updateVideoMeta(v.id, { width: size?.width, height: size?.height, duration });
		}
	})().catch(() => {});
	const runner = new JobRunner(library, o.cli);
	runner.tick(); // resume anything queued before a restart
	const token = loadApiToken(library.home);

	function videoView(v: VideoRecord, local: boolean, detail = false) {
		const latest = library.latestJobFor(v.id);
		const lastDone = library.jobsFor(v.id).find((j) => j.status === "done");
		const hasCaptions = existsSync(cwiPathFor(v.path));
		const doc = detail && hasCaptions ? readCwi(v) : null;
		return {
			id: v.id,
			name: v.name,
			size_bytes: v.size_bytes,
			width: v.width,
			height: v.height,
			duration: v.duration,
			created_at: v.created_at,
			has_captions: hasCaptions,
			...(doc
				? {
						caption_count: doc.captions.length,
						speaker_count: doc.cast.length,
						word_count: doc.captions.reduce((n, c) => n + c.words.length, 0),
					}
				: {}),
			latest_job: latest ? jobView(latest) : null,
			urls: {
				source: `/api/v1/videos/${v.id}/source`,
				cwi: hasCaptions ? `/api/v1/videos/${v.id}/cwi` : null,
				captioned:
					lastDone?.output_path && existsSync(lastDone.output_path)
						? `/api/v1/jobs/${lastDone.id}/output`
						: null,
			},
			...(detail ? { jobs: library.jobsFor(v.id).map((j) => jobView(j)) } : {}),
			// Paths are only shown to the page on this computer, never to other devices.
			...(local ? { path: v.path } : {}),
		};
	}

	async function addProbed(path: string, source: VideoRecord["source"], name?: string) {
		const existing = library.findVideoByPath(path);
		if (existing) return existing;
		const [size, duration] = await Promise.all([probeVideo(path), probeDuration(path)]);
		return library.addVideo({
			path,
			name,
			source,
			width: size?.width,
			height: size?.height,
			duration,
		});
	}

	/** Save an upload (raw body with ?name=, or multipart field "file") into its own folder. */
	async function saveUpload(req: Request, url: URL): Promise<VideoRecord | Response> {
		const type = req.headers.get("content-type") ?? "";
		let name: string | null;
		let body: Blob | ReadableStream<Uint8Array> | null;
		if (type.startsWith("multipart/form-data")) {
			const form = await req.formData();
			const file = form.get("file");
			if (!(file instanceof Blob)) return json({ error: 'Send the video in a "file" field' }, 400);
			name = safeUploadName((file as File).name || url.searchParams.get("name"));
			body = file;
		} else {
			name = safeUploadName(url.searchParams.get("name"));
			body = req.body;
		}
		if (!name) return json({ error: "Choose a video file (mp4, mov, mkv, webm, m4v, avi)" }, 400);
		if (!body) return json({ error: "Empty upload" }, 400);
		const dir = join(uploadsDir(library.home), crypto.randomUUID());
		mkdirSync(dir, { recursive: true });
		const dest = join(dir, name);
		if (body instanceof Blob) await Bun.write(dest, body);
		// Stream to disk. `Bun.write(dest, new Response(stream))` hangs on Bun 1.3.3.
		else await pipeline(Readable.fromWeb(body as never), createWriteStream(dest));
		const reject = (error: string) => {
			rmSync(dir, { recursive: true, force: true });
			return json({ error }, 400);
		};
		if (statSync(dest).size === 0) return reject("Empty upload");
		// Check it is a real, complete video before it enters the library.
		const [size, duration] = await Promise.all([probeVideo(dest), probeDuration(dest)]);
		if (!size || !duration) {
			return reject(
				"This file is not a playable video. It may be incomplete (still copying or downloading) or damaged.",
			);
		}
		return library.addVideo({
			path: dest,
			name,
			source: "upload",
			width: size.width,
			height: size.height,
			duration,
		});
	}

	// ------------------------------------------------------------------ /api/v1

	async function handleApi(req: Request, url: URL, local: boolean): Promise<Response> {
		const parts = url.pathname.slice("/api/v1/".length).split("/").filter(Boolean);
		const [res, id, sub] = parts;
		const m = req.method;

		if (res === "health" && m === "GET") return json({ ok: true, version: "0.1.0" });

		if (res === "videos" && !id) {
			if (m === "GET")
				return json({ videos: library.listVideos().map((v) => videoView(v, local)) });
			if (m === "POST") {
				const saved = await saveUpload(req, url);
				if (saved instanceof Response) return saved;
				return json(videoView(saved, local, true), 201);
			}
		}

		// Register a file already on this computer (the page's "use a file path" option).
		if (res === "videos" && id === "register" && m === "POST") {
			if (!local) return json({ error: "Only available on this computer" }, 403);
			const body = (await req.json()) as { path?: unknown };
			const v = await addProbed(resolveVideoPath(body.path), "local");
			return json(videoView(v, local, true), 201);
		}

		if (res === "videos" && id) {
			const v = library.getVideo(id);
			if (!v) return json({ error: "Unknown video" }, 404);
			if (!sub && m === "GET") return json(videoView(v, local, true));
			if (!sub && m === "DELETE") {
				if (library.activeJobFor(v.id)) {
					return json({ error: "This video is being captioned. Try again when it finishes." }, 409);
				}
				library.deleteVideo(v.id);
				return new Response(null, { status: 204 });
			}
			if (sub === "jobs" && m === "GET") {
				return json({ jobs: library.jobsFor(v.id).map((j) => jobView(j)) });
			}
			if (sub === "jobs" && m === "POST") {
				const active = library.activeJobFor(v.id);
				if (active) return json({ error: "Already in progress", job: jobView(active) }, 409);
				let raw: unknown = {};
				if (req.headers.get("content-type")?.includes("application/json")) {
					raw = ((await req.json()) as { options?: unknown }).options ?? {};
				}
				const parsed = parseUiOptions(raw);
				const job = runner.enqueue(v.id, local ? parsed : remoteSafeOptions(parsed));
				return json(jobView(job), 202);
			}
			if (sub === "cwi" && m === "GET") {
				const cwi = cwiPathFor(v.path);
				if (!existsSync(cwi)) return json({ error: "No captions yet" }, 404);
				return new Response(Bun.file(cwi), {
					headers: {
						"content-type": "application/json",
						"content-disposition": `inline; filename="${basename(cwi)}"`,
					},
				});
			}
			if (sub === "source" && m === "GET") {
				if (!existsSync(v.path)) return json({ error: "Video file is missing" }, 404);
				return serveFile(v.path, req);
			}
		}

		if (res === "jobs" && id) {
			const job = library.getJob(id);
			if (!job) return json({ error: "Unknown job" }, 404);
			if (!sub && m === "GET") return json(jobView(job, url.searchParams.get("log") === "1"));
			if (sub === "output" && m === "GET") {
				if (job.status !== "done" || !job.output_path || !existsSync(job.output_path)) {
					return json({ error: "Not ready" }, 404);
				}
				return serveFile(job.output_path, req);
			}
		}

		return json({ error: "Not found" }, 404);
	}

	// ------------------------------------------------------------------ router

	async function handle(
		req: Request,
		server: { requestIP(r: Request): { address: string } | null },
	) {
		const url = new URL(req.url);
		const local =
			isLoopback(server.requestIP(req)?.address) &&
			isLocalRequest(req.headers.get("host"), req.headers.get("origin"));

		if (url.pathname.startsWith("/api/v1/")) {
			const bearer = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;
			// Media players can't always set headers, so GETs may pass ?token= instead.
			const queryToken = req.method === "GET" ? url.searchParams.get("token") : null;
			if (!local && !tokenMatches(bearer ?? queryToken, token)) {
				return json({ error: "Missing or invalid API token" }, 401);
			}
			try {
				return await handleApi(req, url, local);
			} catch (err) {
				return json({ error: err instanceof Error ? err.message : String(err) }, 400);
			}
		}

		// Everything below is for the page on this computer only.
		if (!local) return new Response("Forbidden", { status: 403 });

		if (req.method === "GET" && url.pathname === "/") {
			return new Response(UI_HTML, { headers: { "content-type": "text/html; charset=utf-8" } });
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
				const rec = await addProbed(video, "local");
				return json({
					sourceId: rec.id,
					sourceUrl: `/api/v1/videos/${rec.id}/source`,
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

	const server = Bun.serve({
		hostname: host,
		port: o.port,
		fetch: handle,
		maxRequestBodySize: 8 * 1024 ** 3,
	});

	const lanUrls: string[] = [];
	if (host !== "127.0.0.1" && host !== "localhost") {
		const addrs =
			host === "0.0.0.0"
				? Object.values(networkInterfaces())
						.flat()
						.filter((a) => a && a.family === "IPv4" && !a.internal)
						.map((a) => a?.address as string)
				: [host];
		for (const a of addrs) lanUrls.push(`http://${a}:${server.port}`);
	}

	return {
		url: `http://127.0.0.1:${server.port}`,
		lanUrls,
		token,
		library,
		stop: () => {
			server.stop(true);
			library.close();
		},
	};
}
