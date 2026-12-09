/**
 * Runs captioning jobs from the library queue, one at a time (transcription and
 * speaker detection already use the whole machine). Each job shells out to the same
 * `opencaptions caption` command as the terminal, and its log, step and percentage
 * are written to the library database as they arrive, so any client (web page,
 * mobile app) can poll progress, and it survives a page reload.
 */

import { spawn } from "node:child_process";
import { resolve } from "node:path";
import type { JobRecord, Library } from "./library.js";
import { type UiOptions, layoutFlags } from "./options.js";
import { lastError, parseProgress } from "./progress.js";

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

/** Keep the stored log bounded: the tail is what matters for progress and errors. */
const MAX_LOG_LINES = 2000;

/** CLI arguments for a job (after the entry script). */
export function captionArgs(video: string, o: UiOptions, output: string): string[] {
	const args = ["caption", video, "--output", output];
	if (o.regen) args.push("--regen");
	if (o.speakers !== undefined) args.push("--speakers", String(Math.round(o.speakers)));
	if (o.referenceText) args.push("--reference-text", resolve(o.referenceText));
	args.push(...layoutFlags(o));
	return args;
}

export class JobRunner {
	private running: string | null = null;

	constructor(
		private readonly library: Library,
		/** Command that runs the CLI, e.g. [bun, path/to/index.ts]. */
		private readonly cli: string[] = [process.execPath, process.argv[1]],
	) {}

	/** Queue a job for a video and start it if nothing else is running. */
	enqueue(videoId: string, options: UiOptions): JobRecord {
		const video = this.library.getVideo(videoId);
		if (!video) throw new Error("Unknown video");
		const output = resolve(options.output ?? video.path.replace(/\.[^.]+$/, ".captioned.mp4"));
		const job = this.library.createJob(videoId, options, output);
		this.tick();
		return this.library.getJob(job.id) ?? job;
	}

	/** Start the next queued job if the runner is idle. */
	tick(): void {
		if (this.running) return;
		const job = this.library.nextQueuedJob();
		if (job) this.start(job);
	}

	private start(job: JobRecord): void {
		const video = this.library.getVideo(job.video_id);
		if (!video) {
			this.library.updateJob(job.id, {
				status: "error",
				error: "The video was removed",
				finished_at: new Date().toISOString(),
			});
			this.tick();
			return;
		}
		this.running = job.id;
		const options = JSON.parse(job.options) as UiOptions;
		const lines: string[] = [];
		this.library.updateJob(job.id, {
			status: "running",
			started_at: new Date().toISOString(),
			label: "Starting",
			percent: 1,
		});

		const [cmd, ...pre] = this.cli;
		const child = spawn(cmd, [...pre, ...captionArgs(video.path, options, job.output_path ?? "")], {
			stdio: ["ignore", "pipe", "pipe"],
		});

		let partial = "";
		const onData = (chunk: Buffer) => {
			const parts = (partial + chunk.toString()).replace(ANSI, "").split(/\r?\n/);
			partial = parts.pop() ?? "";
			let added = false;
			for (const line of parts) {
				if (line.trim()) {
					lines.push(line);
					added = true;
				}
			}
			if (!added) return;
			if (lines.length > MAX_LOG_LINES) lines.splice(0, lines.length - MAX_LOG_LINES);
			const p = parseProgress(lines);
			this.library.updateJob(job.id, {
				step: p.step,
				step_total: p.total,
				label: p.label,
				percent: p.percent,
				log: lines.join("\n"),
			});
		};
		child.stdout.on("data", onData);
		child.stderr.on("data", onData);

		const finish = (ok: boolean, error?: string) => {
			if (this.running !== job.id) return; // already finished (error then close)
			if (partial.trim()) lines.push(partial.replace(ANSI, ""));
			this.library.updateJob(job.id, {
				status: ok ? "done" : "error",
				percent: ok ? 100 : parseProgress(lines).percent,
				label: ok ? "Done" : "Failed",
				error: ok ? null : (error ?? lastError(lines) ?? "Captioning failed. See the log."),
				log: lines.join("\n"),
				finished_at: new Date().toISOString(),
			});
			this.running = null;
			this.tick();
		};
		child.on("error", (err) => finish(false, err.message));
		child.on("close", (code) => finish(code === 0));
	}
}
