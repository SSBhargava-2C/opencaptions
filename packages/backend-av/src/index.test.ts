import { afterEach, describe, expect, test } from "bun:test";
import { PyAnnoteDiarizationBackend, singleSpeakerHint } from "./index";

const transcript = {
	words: [
		{ text: "one", start: 0, end: 0.4, confidence: 1 },
		{ text: "two", start: 0.5, end: 0.9, confidence: 1 },
	],
	language: "en",
	duration: 1,
	source_backend: "test",
};

describe("single-speaker shortcut", () => {
	const saved = process.env.OPENCAPTIONS_NUM_SPEAKERS;
	afterEach(() => {
		if (saved === undefined) Reflect.deleteProperty(process.env, "OPENCAPTIONS_NUM_SPEAKERS");
		else process.env.OPENCAPTIONS_NUM_SPEAKERS = saved;
	});

	test("only an explicit 1 counts as single-speaker", () => {
		process.env.OPENCAPTIONS_NUM_SPEAKERS = "1";
		expect(singleSpeakerHint()).toBe(true);
		process.env.OPENCAPTIONS_NUM_SPEAKERS = "2";
		expect(singleSpeakerHint()).toBe(false);
		Reflect.deleteProperty(process.env, "OPENCAPTIONS_NUM_SPEAKERS");
		expect(singleSpeakerHint()).toBe(false);
	});

	test("with one speaker set, diarize skips detection and labels every word S0", async () => {
		process.env.OPENCAPTIONS_NUM_SPEAKERS = "1";
		const backend = new PyAnnoteDiarizationBackend();
		// a path that does not exist: would fail if the Python script were started
		backend.prefetch({ path: "/nonexistent/video.mp4" });
		const out = await backend.diarize(transcript, { path: "/nonexistent/video.mp4" });
		expect(out.speaker_count).toBe(1);
		expect(out.source_backend).toBe("fallback-single-speaker");
		expect(out.words.every((w) => w.speaker_id === "S0")).toBe(true);
	});
});
