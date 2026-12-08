/**
 * Video helpers for the CLI: probe the display size, and burn an ASS file into the video.
 * Both shell out to ffprobe/ffmpeg, which `opencaptions doctor` already expects.
 */

import { spawn } from "node:child_process";
import { basename, dirname } from "node:path";

export type VideoInfo = {
	/** Display width in pixels (rotation applied). */
	width: number;
	/** Display height in pixels (rotation applied). */
	height: number;
};

type ProbeJson = {
	streams?: Array<{
		width?: number;
		height?: number;
		tags?: { rotate?: string };
		side_data_list?: Array<{ rotation?: number }>;
	}>;
};

/**
 * Turn ffprobe JSON into a display size. Phones often store a portrait clip as
 * 1920x1080 plus a 90° rotation flag; ffmpeg rotates on decode, so captions must
 * be laid out against the rotated size.
 */
export function parseProbe(json: ProbeJson): VideoInfo | null {
	const stream = json.streams?.[0];
	if (!stream?.width || !stream.height) return null;

	const sideRotation = stream.side_data_list?.find((d) => d.rotation !== undefined)?.rotation;
	const tagRotation = stream.tags?.rotate ? Number.parseInt(stream.tags.rotate, 10) : undefined;
	const rotation = sideRotation ?? tagRotation ?? 0;
	const quarterTurn = Math.abs(rotation) % 180 === 90;

	return quarterTurn
		? { width: stream.height, height: stream.width }
		: { width: stream.width, height: stream.height };
}

function run(cmd: string, args: string[], cwd?: string): Promise<{ code: number; out: string }> {
	return new Promise((resolvePromise, reject) => {
		const child = spawn(cmd, args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
		let out = "";
		child.stdout.on("data", (d) => {
			out += d;
		});
		child.stderr.on("data", (d) => {
			out += d;
		});
		child.on("error", reject);
		child.on("close", (code) => resolvePromise({ code: code ?? 1, out }));
	});
}

/** Probe a video's display size. Returns null if ffprobe is missing or fails. */
export async function probeVideo(path: string): Promise<VideoInfo | null> {
	try {
		const { code, out } = await run("ffprobe", [
			"-v",
			"error",
			"-select_streams",
			"v:0",
			"-show_entries",
			"stream=width,height:stream_tags=rotate:stream_side_data=rotation",
			"-of",
			"json",
			path,
		]);
		if (code !== 0) return null;
		return parseProbe(JSON.parse(out) as ProbeJson);
	} catch {
		return null;
	}
}

/** Escape a value for use inside an ffmpeg filtergraph option. */
export function escapeFilterValue(value: string): string {
	return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/:/g, "\\:");
}

/**
 * Build the ffmpeg argument list. ffmpeg runs with cwd set to the ASS file's
 * folder so the filter takes a bare file name and needs no path escaping.
 */
export function buildBurnArgs(opts: {
	video: string;
	assFile: string;
	output: string;
	fontsDir?: string;
}): string[] {
	let filter = `ass=${escapeFilterValue(basename(opts.assFile))}`;
	if (opts.fontsDir) filter += `:fontsdir=${escapeFilterValue(opts.fontsDir)}`;
	return [
		"-y",
		"-i",
		opts.video,
		"-vf",
		filter,
		"-c:v",
		"libx264",
		"-crf",
		"18",
		"-pix_fmt",
		"yuv420p",
		"-c:a",
		"copy",
		"-movflags",
		"+faststart",
		opts.output,
	];
}

/** Burn an ASS subtitle file into a video. Paths must be absolute. */
export async function burnCaptions(opts: {
	video: string;
	assFile: string;
	output: string;
	fontsDir?: string;
}): Promise<void> {
	const { code, out } = await run("ffmpeg", buildBurnArgs(opts), dirname(opts.assFile));
	if (code !== 0) {
		const tail = out.trim().split("\n").slice(-8).join("\n");
		throw new Error(`ffmpeg failed (exit ${code}):\n${tail}`);
	}
}

/** True if fontconfig can find Roboto Flex (the CWI font). Unknown counts as true. */
export async function hasRobotoFlex(): Promise<boolean> {
	try {
		const { code, out } = await run("fc-list", ["Roboto Flex"]);
		return code !== 0 ? true : out.trim().length > 0;
	} catch {
		return true;
	}
}

/** Video length in seconds, or null if ffprobe is missing or fails. */
export async function probeDuration(path: string): Promise<number | null> {
	try {
		const { code, out } = await run("ffprobe", [
			"-v",
			"error",
			"-show_entries",
			"format=duration",
			"-of",
			"csv=p=0",
			path,
		]);
		const seconds = Number.parseFloat(out.trim());
		return code === 0 && Number.isFinite(seconds) ? seconds : null;
	} catch {
		return null;
	}
}

/**
 * Render one captioned frame as a PNG. setpts shifts the seeked frame back to its
 * real timestamp so the subtitle timeline lines up. Paths must be absolute.
 */
export async function renderFrame(opts: {
	video: string;
	assFile: string;
	time: number;
	output: string;
	fontsDir?: string;
}): Promise<void> {
	let filter = `setpts=PTS+${opts.time}/TB,ass=${escapeFilterValue(basename(opts.assFile))}`;
	if (opts.fontsDir) filter += `:fontsdir=${escapeFilterValue(opts.fontsDir)}`;
	const { code, out } = await run(
		"ffmpeg",
		[
			"-y",
			"-ss",
			String(opts.time),
			"-i",
			opts.video,
			"-vf",
			filter,
			"-frames:v",
			"1",
			opts.output,
		],
		dirname(opts.assFile),
	);
	if (code !== 0)
		throw new Error(`ffmpeg preview failed:\n${out.trim().split("\n").slice(-6).join("\n")}`);
}
