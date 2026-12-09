/**
 * The video library: a small SQLite database (bun:sqlite, no extra dependency)
 * recording every video added through the UI or API, and every captioning job with
 * its live progress. Video files stay on disk next to their outputs
 * (<name>.cwi.json, <name>.captioned.mp4); the database only stores paths and state,
 * so it can always be rebuilt by re-importing the uploads folder.
 *
 * Default location: ~/.opencaptions (override with OPENCAPTIONS_HOME).
 */

import { Database } from "bun:sqlite";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";

export type VideoRecord = {
	id: string;
	name: string;
	path: string;
	size_bytes: number;
	width: number | null;
	height: number | null;
	duration: number | null;
	/** "upload" (copied into the library folder, deleted with the record) or "local" (registered in place). */
	source: "upload" | "local";
	created_at: string;
	updated_at: string;
};

export type JobStatus = "queued" | "running" | "done" | "error";

export type JobRecord = {
	id: string;
	video_id: string;
	status: JobStatus;
	step: number;
	step_total: number;
	label: string;
	percent: number;
	output_path: string | null;
	error: string | null;
	/** JSON-encoded UiOptions the job was started with. */
	options: string;
	log: string;
	created_at: string;
	started_at: string | null;
	finished_at: string | null;
};

export function opencaptionsHome(): string {
	return resolve(process.env.OPENCAPTIONS_HOME ?? join(homedir(), ".opencaptions"));
}

/** Where uploaded videos are stored, one folder per video. */
export function uploadsDir(home = opencaptionsHome()): string {
	return join(home, "uploads");
}

const VIDEO_EXTS = new Set([".mp4", ".mov", ".mkv", ".webm", ".m4v", ".avi"]);

const now = () => new Date().toISOString();

export class Library {
	readonly db: Database;
	readonly home: string;

	constructor(home = opencaptionsHome(), dbFile = join(home, "library.db")) {
		this.home = home;
		mkdirSync(home, { recursive: true });
		this.db = new Database(dbFile, { create: true });
		this.db.exec("PRAGMA journal_mode = WAL;");
		this.db.exec("PRAGMA foreign_keys = ON;");
		this.db.exec(`
			CREATE TABLE IF NOT EXISTS videos (
				id TEXT PRIMARY KEY,
				name TEXT NOT NULL,
				path TEXT NOT NULL UNIQUE,
				size_bytes INTEGER NOT NULL DEFAULT 0,
				width INTEGER,
				height INTEGER,
				duration REAL,
				source TEXT NOT NULL DEFAULT 'upload',
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			);
			CREATE TABLE IF NOT EXISTS jobs (
				id TEXT PRIMARY KEY,
				video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
				status TEXT NOT NULL,
				step INTEGER NOT NULL DEFAULT 0,
				step_total INTEGER NOT NULL DEFAULT 5,
				label TEXT NOT NULL DEFAULT '',
				percent REAL NOT NULL DEFAULT 0,
				output_path TEXT,
				error TEXT,
				options TEXT NOT NULL DEFAULT '{}',
				log TEXT NOT NULL DEFAULT '',
				created_at TEXT NOT NULL,
				started_at TEXT,
				finished_at TEXT
			);
			CREATE INDEX IF NOT EXISTS jobs_video ON jobs(video_id, created_at);
			CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status, created_at);
		`);
	}

	close(): void {
		this.db.close();
	}

	// ---------------------------------------------------------------- videos

	addVideo(v: {
		path: string;
		name?: string;
		source: VideoRecord["source"];
		width?: number | null;
		height?: number | null;
		duration?: number | null;
	}): VideoRecord {
		const path = resolve(v.path);
		const existing = this.findVideoByPath(path);
		if (existing) return existing;
		const t = now();
		const rec: VideoRecord = {
			id: crypto.randomUUID(),
			name: v.name ?? basename(path),
			path,
			size_bytes: existsSync(path) ? statSync(path).size : 0,
			width: v.width ?? null,
			height: v.height ?? null,
			duration: v.duration ?? null,
			source: v.source,
			created_at: t,
			updated_at: t,
		};
		this.db
			.query(
				`INSERT INTO videos (id,name,path,size_bytes,width,height,duration,source,created_at,updated_at)
				 VALUES ($id,$name,$path,$size_bytes,$width,$height,$duration,$source,$created_at,$updated_at)`,
			)
			.run(prefix(rec));
		return rec;
	}

	updateVideoMeta(
		id: string,
		meta: { width?: number | null; height?: number | null; duration?: number | null },
	) {
		this.db
			.query(
				`UPDATE videos SET width = COALESCE($width, width), height = COALESCE($height, height),
				 duration = COALESCE($duration, duration), updated_at = $t WHERE id = $id`,
			)
			.run({
				$id: id,
				$width: meta.width ?? null,
				$height: meta.height ?? null,
				$duration: meta.duration ?? null,
				$t: now(),
			});
	}

	getVideo(id: string): VideoRecord | null {
		return this.db.query("SELECT * FROM videos WHERE id = ?").get(id) as VideoRecord | null;
	}

	findVideoByPath(path: string): VideoRecord | null {
		return this.db
			.query("SELECT * FROM videos WHERE path = ?")
			.get(resolve(path)) as VideoRecord | null;
	}

	listVideos(): VideoRecord[] {
		return this.db.query("SELECT * FROM videos ORDER BY created_at DESC").all() as VideoRecord[];
	}

	/**
	 * Remove a video record (and its jobs). Uploaded videos also lose their folder on
	 * disk; videos registered in place from elsewhere on the computer are never deleted.
	 */
	deleteVideo(id: string, opts: { keepFiles?: boolean } = {}): boolean {
		const v = this.getVideo(id);
		if (!v) return false;
		this.db.query("DELETE FROM videos WHERE id = ?").run(id);
		const folder = dirname(v.path);
		if (!opts.keepFiles && v.source === "upload" && dirname(folder) === uploadsDir(this.home)) {
			rmSync(folder, { recursive: true, force: true });
		}
		return true;
	}

	/** Register videos already sitting in the uploads folder (from before the library existed). */
	importUploads(): number {
		const root = uploadsDir(this.home);
		if (!existsSync(root)) return 0;
		let added = 0;
		for (const folder of readdirSync(root)) {
			const dir = join(root, folder);
			if (!statSync(dir).isDirectory()) continue;
			for (const file of readdirSync(dir)) {
				const p = join(dir, file);
				if (!VIDEO_EXTS.has(extname(file).toLowerCase())) continue;
				if (file.includes(".captioned.")) continue; // an output, not a source
				if (this.findVideoByPath(p)) continue;
				const rec = this.addVideo({ path: p, source: "upload" });
				// keep the original upload time so the list stays in order
				const t = statSync(p).birthtime.toISOString();
				this.db
					.query("UPDATE videos SET created_at = $t, updated_at = $t WHERE id = $id")
					.run({ $t: t, $id: rec.id });
				added++;
			}
		}
		return added;
	}

	// ---------------------------------------------------------------- jobs

	createJob(videoId: string, options: unknown, outputPath: string): JobRecord {
		const rec: JobRecord = {
			id: crypto.randomUUID(),
			video_id: videoId,
			status: "queued",
			step: 0,
			step_total: 5,
			label: "Waiting to start",
			percent: 0,
			output_path: outputPath,
			error: null,
			options: JSON.stringify(options ?? {}),
			log: "",
			created_at: now(),
			started_at: null,
			finished_at: null,
		};
		this.db
			.query(
				`INSERT INTO jobs (id,video_id,status,step,step_total,label,percent,output_path,error,options,log,created_at,started_at,finished_at)
				 VALUES ($id,$video_id,$status,$step,$step_total,$label,$percent,$output_path,$error,$options,$log,$created_at,$started_at,$finished_at)`,
			)
			.run(prefix(rec));
		return rec;
	}

	updateJob(id: string, patch: Partial<Omit<JobRecord, "id" | "video_id" | "created_at">>): void {
		const keys = Object.keys(patch) as (keyof typeof patch)[];
		if (keys.length === 0) return;
		const allowed = new Set([
			"status",
			"step",
			"step_total",
			"label",
			"percent",
			"output_path",
			"error",
			"options",
			"log",
			"started_at",
			"finished_at",
		]);
		const sets = keys.filter((k) => allowed.has(k)).map((k) => `${k} = $${k}`);
		const params: Record<string, string | number | null> = { $id: id };
		for (const k of keys) params[`$${k}`] = (patch[k] ?? null) as string | number | null;
		this.db.query(`UPDATE jobs SET ${sets.join(", ")} WHERE id = $id`).run(params);
	}

	getJob(id: string): JobRecord | null {
		return this.db.query("SELECT * FROM jobs WHERE id = ?").get(id) as JobRecord | null;
	}

	jobsFor(videoId: string): JobRecord[] {
		return this.db
			.query("SELECT * FROM jobs WHERE video_id = ? ORDER BY created_at DESC")
			.all(videoId) as JobRecord[];
	}

	latestJobFor(videoId: string): JobRecord | null {
		return this.db
			.query("SELECT * FROM jobs WHERE video_id = ? ORDER BY created_at DESC LIMIT 1")
			.get(videoId) as JobRecord | null;
	}

	/** The job that is queued or running for this video, if any. */
	activeJobFor(videoId: string): JobRecord | null {
		return this.db
			.query(
				"SELECT * FROM jobs WHERE video_id = ? AND status IN ('queued','running') ORDER BY created_at LIMIT 1",
			)
			.get(videoId) as JobRecord | null;
	}

	nextQueuedJob(): JobRecord | null {
		return this.db
			.query("SELECT * FROM jobs WHERE status = 'queued' ORDER BY created_at LIMIT 1")
			.get() as JobRecord | null;
	}

	/** Jobs left "running" by a server that stopped mid-way can never finish: mark them failed. */
	failInterruptedJobs(): number {
		const res = this.db
			.query(
				`UPDATE jobs SET status = 'error', error = 'Interrupted: the server stopped while this was running. Start it again.',
				 finished_at = $t WHERE status = 'running'`,
			)
			.run({ $t: now() });
		return res.changes;
	}
}

/** bun:sqlite named parameters need the "$" prefix. */
function prefix(o: Record<string, unknown>): Record<string, string | number | null> {
	const out: Record<string, string | number | null> = {};
	for (const [k, v] of Object.entries(o)) out[`$${k}`] = (v ?? null) as string | number | null;
	return out;
}
