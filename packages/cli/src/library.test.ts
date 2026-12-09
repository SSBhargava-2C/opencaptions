import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Library, uploadsDir } from "./library.js";
import { lastError, parseProgress } from "./progress.js";
import { remoteSafeOptions, startUiServer } from "./ui.js";

// biome-ignore lint/suspicious/noExplicitAny: API responses in tests are loose JSON
type Json = any;

let home: string;
beforeEach(() => {
	home = mkdtempSync(join(tmpdir(), "oc-lib-"));
});
afterEach(() => {
	rmSync(home, { recursive: true, force: true });
});

function fakeUpload(name: string): string {
	const dir = join(uploadsDir(home), crypto.randomUUID());
	mkdirSync(dir, { recursive: true });
	const p = join(dir, name);
	writeFileSync(p, "not really a video");
	return p;
}

describe("Library", () => {
	test("adds, finds, lists and deletes videos; deleting an upload removes its folder", () => {
		const lib = new Library(home);
		const p = fakeUpload("a.mp4");
		const v = lib.addVideo({ path: p, source: "upload", duration: 12 });
		expect(lib.addVideo({ path: p, source: "upload" }).id).toBe(v.id); // same path, same record
		expect(lib.listVideos().map((x) => x.id)).toEqual([v.id]);
		expect(lib.getVideo(v.id)?.size_bytes).toBeGreaterThan(0);
		expect(lib.deleteVideo(v.id)).toBe(true);
		expect(lib.getVideo(v.id)).toBeNull();
		expect(existsSync(p)).toBe(false);
		lib.close();
	});

	test("deleting a video registered in place never touches the file", () => {
		const lib = new Library(home);
		const p = join(home, "elsewhere.mp4");
		writeFileSync(p, "x");
		const v = lib.addVideo({ path: p, source: "local" });
		lib.deleteVideo(v.id);
		expect(existsSync(p)).toBe(true);
		lib.close();
	});

	test("imports existing uploads once, skipping captioned outputs", () => {
		const lib = new Library(home);
		const p = fakeUpload("clip.mp4");
		writeFileSync(p.replace(".mp4", ".captioned.mp4"), "out");
		expect(lib.importUploads()).toBe(1);
		expect(lib.importUploads()).toBe(0);
		expect(lib.listVideos()[0].path).toBe(p);
		lib.close();
	});

	test("jobs left running by a stopped server are marked failed on restart", () => {
		const lib = new Library(home);
		const v = lib.addVideo({ path: fakeUpload("a.mp4"), source: "upload" });
		const j = lib.createJob(v.id, {}, "/out.mp4");
		lib.updateJob(j.id, { status: "running" });
		expect(lib.activeJobFor(v.id)?.id).toBe(j.id);
		expect(lib.failInterruptedJobs()).toBe(1);
		const after = lib.getJob(j.id);
		expect(after?.status).toBe("error");
		expect(after?.error).toContain("Interrupted");
		lib.close();
	});
});

describe("parseProgress", () => {
	test("maps steps to a steadily rising percentage", () => {
		expect(parseProgress([]).percent).toBe(1);
		const s1 = parseProgress(["[1/5] Transcribing speech..."]);
		const s2 = parseProgress(["[1/5] Transcribing speech...", "[2/5] Detecting speakers..."]);
		expect(s1).toMatchObject({ step: 1, total: 5, label: "Transcribing speech" });
		expect(s2.percent).toBeGreaterThan(s1.percent);
	});

	test("the burn step follows ffmpeg's percentage", () => {
		const p = parseProgress(["[5/5] Burning captions into the video...", "    Burning 50%"]);
		expect(p.percent).toBe(86);
		expect(p.label).toBe("Burning captions into the video 50%");
	});

	test("when captions are reused, the burn is the whole bar", () => {
		const p = parseProgress(["Reusing a.cwi.json", "[5/5] Burning...", "Burning 50%"]);
		expect(p.percent).toBe(50);
	});

	test("lastError finds the CLI's failure reason", () => {
		expect(lastError(["x", "Error: ffmpeg is missing", "y"])).toBe("ffmpeg is missing");
		expect(lastError(["fine"])).toBeNull();
	});
});

describe("remoteSafeOptions", () => {
	test("drops every option that names a file on this computer", () => {
		const safe = remoteSafeOptions({
			position: "top",
			speakers: 2,
			fontsDir: "/etc",
			referenceText: "/etc/passwd",
			output: "/tmp/x.mp4",
		});
		expect(safe).toEqual({ position: "top", speakers: 2 });
	});
});

/** A real one-second video, so upload validation (ffprobe) accepts it. Null without ffmpeg. */
const tinyVideo: Uint8Array | null = (() => {
	const dir = mkdtempSync(join(tmpdir(), "oc-vid-"));
	const out = join(dir, "tiny.mp4");
	const r = spawnSync("ffmpeg", [
		"-v",
		"error",
		"-y",
		"-f",
		"lavfi",
		"-i",
		"color=c=black:s=64x64:d=1",
		"-pix_fmt",
		"yuv420p",
		out,
	]);
	const bytes = r.status === 0 && existsSync(out) ? new Uint8Array(readFileSync(out)) : null;
	rmSync(dir, { recursive: true, force: true });
	return bytes;
})();

describe("HTTP API", () => {
	/** A stand-in for the CLI: prints progress lines and writes the outputs. */
	function stubCli(): string[] {
		const script = join(home, "stub.ts");
		writeFileSync(
			script,
			`import { writeFileSync } from "node:fs";
const [, , cmd, video, , output] = process.argv;
console.log("[1/5] Transcribing speech...");
writeFileSync(video.replace(/\\.[^.]+$/, ".cwi.json"), JSON.stringify({ version: "1.0", cast: [], captions: [] }));
console.log("[5/5] Burning captions into the video...");
console.log("    Burning 50%");
writeFileSync(output, "captioned");
`,
		);
		return [process.execPath, script];
	}

	async function waitForJob(base: string, id: string) {
		for (let i = 0; i < 100; i++) {
			const j = (await (await fetch(`${base}/api/v1/jobs/${id}`)).json()) as Json;
			if (j.status === "done" || j.status === "error") return j;
			await Bun.sleep(50);
		}
		throw new Error("job did not finish");
	}

	test.skipIf(!tinyVideo)(
		"upload, caption, follow progress, fetch cwi.json and the output, delete",
		async () => {
			const srv = startUiServer({ port: 0, home, cli: stubCli() });
			const base = srv.url;
			try {
				const up = await fetch(`${base}/api/v1/videos?name=match.mp4`, {
					method: "POST",
					body: tinyVideo as Uint8Array,
				});
				expect(up.status).toBe(201);
				const video = (await up.json()) as Json;
				expect(video.name).toBe("match.mp4");
				expect(video.has_captions).toBe(false);

				const list = (await (await fetch(`${base}/api/v1/videos`)).json()) as Json;
				expect(list.videos.map((v: { id: string }) => v.id)).toContain(video.id);

				const start = await fetch(`${base}/api/v1/videos/${video.id}/jobs`, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ options: { position: "top" } }),
				});
				expect(start.status).toBe(202);
				const job = (await start.json()) as Json;

				const done = await waitForJob(base, job.id);
				expect(done.status).toBe("done");
				expect(done.percent).toBe(100);
				expect(done.output_url).toBe(`/api/v1/jobs/${job.id}/output`);

				const cwi = await fetch(`${base}/api/v1/videos/${video.id}/cwi`);
				expect(cwi.status).toBe(200);
				expect(((await cwi.json()) as Json).version).toBe("1.0");

				const out = await fetch(`${base}${done.output_url}`);
				expect(await out.text()).toBe("captioned");

				const detail = (await (await fetch(`${base}/api/v1/videos/${video.id}`)).json()) as Json;
				expect(detail.has_captions).toBe(true);
				expect(detail.jobs).toHaveLength(1);
				expect(detail.urls.captioned).toBe(done.output_url);

				const withLog = (await (await fetch(`${base}/api/v1/jobs/${job.id}?log=1`)).json()) as Json;
				expect(withLog.log).toContain("[1/5] Transcribing speech...");

				expect(
					(await fetch(`${base}/api/v1/videos/${video.id}`, { method: "DELETE" })).status,
				).toBe(204);
				expect((await fetch(`${base}/api/v1/videos/${video.id}`)).status).toBe(404);
			} finally {
				srv.stop();
			}
		},
	);

	test("rejects a file that is not a playable video, and leaves nothing behind", async () => {
		const srv = startUiServer({ port: 0, home, cli: stubCli() });
		try {
			const r = await fetch(`${srv.url}/api/v1/videos?name=broken.mp4`, {
				method: "POST",
				body: "x",
			});
			expect(r.status).toBe(400);
			expect(((await r.json()) as Json).error).toContain("not a playable video");
			expect(srv.library.listVideos()).toHaveLength(0);
		} finally {
			srv.stop();
		}
	});

	test("rejects uploads that are not videos", async () => {
		const srv = startUiServer({ port: 0, home, cli: stubCli() });
		try {
			const r = await fetch(`${srv.url}/api/v1/videos?name=notes.txt`, {
				method: "POST",
				body: "x",
			});
			expect(r.status).toBe(400);
		} finally {
			srv.stop();
		}
	});

	test("requests that are not from the page on this computer need the token", async () => {
		const srv = startUiServer({ port: 0, home, cli: stubCli() });
		try {
			// A foreign Origin means "not our page", so the token is required.
			const foreign = { origin: "http://evil.example" };
			expect((await fetch(`${srv.url}/api/v1/videos`, { headers: foreign })).status).toBe(401);
			const ok = await fetch(`${srv.url}/api/v1/videos`, {
				headers: { ...foreign, authorization: `Bearer ${srv.token}` },
			});
			expect(ok.status).toBe(200);
			const wrong = await fetch(`${srv.url}/api/v1/videos`, {
				headers: { ...foreign, authorization: "Bearer nope" },
			});
			expect(wrong.status).toBe(401);
			// Path-based routes and the page itself never accept the token.
			const page = await fetch(`${srv.url}/`, {
				headers: { ...foreign, authorization: `Bearer ${srv.token}` },
			});
			expect(page.status).toBe(403);
			// Registering a local path is for the page on this computer only.
			const reg = await fetch(`${srv.url}/api/v1/videos/register`, {
				method: "POST",
				headers: {
					...foreign,
					authorization: `Bearer ${srv.token}`,
					"content-type": "application/json",
				},
				body: JSON.stringify({ path: "/etc/hosts" }),
			});
			expect(reg.status).toBe(403);
		} finally {
			srv.stop();
		}
	});
});
