import { describe, expect, test } from "bun:test";
import type { CWIDocument } from "@opencaptions/types";
import { applyReview, applyTextEdits, renderReview } from "./review.js";
import { LIBASS_FILTER_LINE, buildBurnArgs, parseProbe } from "./video.js";

function word(text: string, start: number, emphasis = false) {
	return { text, start, end: start + 0.4, weight: 400, size: 1, emphasis };
}

function makeDoc(): CWIDocument {
	const intent = {
		pitch_normalized: 0.7,
		volume_normalized: 0.6,
		arousal: 0.5,
		valence: 0.2,
		dominant_emotion: "neutral" as const,
		speech_rate_wpm: 150,
	};
	const vp = {
		pitch_baseline_hz: 120,
		pitch_p10: 90,
		pitch_p90: 180,
		volume_baseline_db: -20,
		volume_p10: -30,
		volume_p90: -10,
	};
	return {
		$schema: "x",
		version: "1.0",
		metadata: {
			duration: 10,
			language: "en",
			created_at: "2026-01-01T00:00:00Z",
			generator: "t",
			extractor_backend: "t",
			trace_id: "trace-1",
		},
		cast: [
			{ id: "S0", name: "Speaker 1", color: "#6B8AFF", voice_profile: vp },
			{ id: "S1", name: "Speaker 2", color: "#FF6B6B", voice_profile: vp },
		],
		captions: [
			{
				id: "a",
				start: 0,
				end: 1.2,
				speaker_id: "S0",
				words: [word("Welcome", 0), word("to", 0.4), word("the", 0.8), word("show", 1.2)],
				intent,
			},
			{
				id: "b",
				start: 3,
				end: 3.8,
				speaker_id: "S0",
				words: [word("Thanks", 3), word("Bob", 3.4)],
			},
		],
	};
}

describe("parseProbe", () => {
	test("landscape stream is returned as-is", () => {
		expect(parseProbe({ streams: [{ width: 1920, height: 1080 }] })).toEqual({
			width: 1920,
			height: 1080,
		});
	});
	test("phone clip stored 1920x1080 with a 90 degree rotation is portrait", () => {
		const json = { streams: [{ width: 1920, height: 1080, side_data_list: [{ rotation: -90 }] }] };
		expect(parseProbe(json)).toEqual({ width: 1080, height: 1920 });
	});
	test("legacy rotate tag is honoured", () => {
		const json = { streams: [{ width: 1920, height: 1080, tags: { rotate: "270" } }] };
		expect(parseProbe(json)).toEqual({ width: 1080, height: 1920 });
	});
	test("no video stream returns null", () => {
		expect(parseProbe({ streams: [] })).toBeNull();
	});
});

describe("buildBurnArgs", () => {
	test("uses a bare ass file name and keeps audio untouched", () => {
		const args = buildBurnArgs({
			video: "/a/in.mp4",
			assFile: "/a/b/in.ass",
			output: "/a/out.mp4",
		});
		expect(args[args.indexOf("-vf") + 1]).toBe("ass=in.ass");
		expect(args[args.indexOf("-c:a") + 1]).toBe("copy");
	});
	test("escapes the fonts dir", () => {
		const args = buildBurnArgs({
			video: "i",
			assFile: "/x/c.ass",
			output: "o",
			fontsDir: "/my:fonts",
		});
		expect(args[args.indexOf("-vf") + 1]).toBe("ass=c.ass:fontsdir=/my\\:fonts");
	});
});

describe("review loop", () => {
	test("an untouched review file changes nothing", () => {
		const doc = makeDoc();
		const r = applyReview(doc, renderReview(doc));
		expect(r.summary).toEqual({
			textEdits: 0,
			speakerChanges: 0,
			emphasisChanges: 0,
			deleted: 0,
			castChanges: 0,
		});
		expect(r.document.captions).toEqual(doc.captions);
	});

	test("fixes a word and keeps its timing", () => {
		const doc = makeDoc();
		const r = applyReview(doc, renderReview(doc).replace("Bob", "Rob"));
		expect(r.summary.textEdits).toBe(1);
		expect(r.document.captions[1].words[1].text).toBe("Rob");
		expect(r.document.captions[1].words[1].start).toBe(3.4);
	});

	test("emphasis edit is recorded as a mapper correction with the intent snapshot", () => {
		const doc = makeDoc();
		const r = applyReview(doc, renderReview(doc).replace("the show", "*the* show"));
		expect(r.document.captions[0].words[2].emphasis).toBe(true);
		expect(r.corrections).toHaveLength(1);
		expect(r.corrections[0].predicted.emphasis).toBe(false);
		expect(r.corrections[0].corrected.emphasis).toBe(true);
		expect(r.corrections[0].trace_id).toBe("trace-1");
		expect(r.corrections[0].intent_snapshot.pitch_normalized).toBe(0.7);
	});

	test("speaker and cast edits apply", () => {
		const doc = makeDoc();
		const text = renderReview(doc)
			.replace("@S1  Speaker 2  #FF6B6B", "@S1  Bob  #00AAFF")
			.replace("002 [S0]", "002 [S1]");
		const r = applyReview(doc, text);
		expect(r.document.captions[1].speaker_id).toBe("S1");
		expect(r.document.cast[1]).toMatchObject({ name: "Bob", color: "#00AAFF" });
	});

	test("empty text deletes a caption", () => {
		const doc = makeDoc();
		const text = renderReview(doc).replace("Thanks Bob", "");
		const r = applyReview(doc, text);
		expect(r.document.captions).toHaveLength(1);
		expect(r.summary.deleted).toBe(1);
	});

	test("changing the word count respaces words inside the original span", () => {
		const doc = makeDoc();
		const r = applyReview(doc, renderReview(doc).replace("Thanks Bob", "Thank you very much Bob"));
		const words = r.document.captions[1].words;
		expect(words).toHaveLength(5);
		expect(words[0].start).toBe(3);
		expect(words[4].end).toBeCloseTo(3.8, 5);
	});

	test("bad lines reject the whole file and apply nothing", () => {
		const doc = makeDoc();
		expect(() => applyReview(doc, "001 [S9] 0:00.0 hi")).toThrow("unknown speaker");
		expect(() => applyReview(doc, "this is not valid")).toThrow("could not read");
	});
});

describe("speaker marking", () => {
	test("a review file can add a speaker and assign captions to it", () => {
		const doc = makeDoc();
		doc.cast = [doc.cast[0]];
		doc.captions[1].speaker_id = "S0";
		const text = renderReview(doc)
			.replace("@S0", "@S1  Rob  #FF6B6B\n@S0")
			.replace("002 [S0]", "002 [S1]");
		const r = applyReview(doc, text);
		expect(r.document.cast.map((s) => s.id)).toEqual(["S0", "S1"]);
		expect(r.document.cast[1]).toMatchObject({ name: "Rob", color: "#FF6B6B" });
		expect(r.document.captions[1].speaker_id).toBe("S1");
	});
});

describe("applyTextEdits", () => {
	test("fixes words in place, keeping timing when the count is unchanged", () => {
		const doc = makeDoc();
		const r = applyTextEdits(doc, [{ index: 0, text: "Welcome to *a* show" }]);
		expect(r.changed).toBe(1);
		expect(r.document.captions[0].words.map((w) => w.text)).toEqual(["Welcome", "to", "a", "show"]);
		expect(r.document.captions[0].words[2].emphasis).toBe(true);
		expect(r.document.captions[0].words[2].start).toBe(doc.captions[0].words[2].start);
		expect(doc.captions[0].words[2].text).toBe("the");
	});

	test("re-spreads timing when the word count changes", () => {
		const r = applyTextEdits(makeDoc(), [{ index: 0, text: "Hi there" }]);
		const w = r.document.captions[0].words;
		expect(w.map((x) => x.text)).toEqual(["Hi", "there"]);
		expect(w[0].start).toBe(0);
		expect(w[1].end).toBeCloseTo(1.6);
	});

	test("a span of stars emphasizes several words", () => {
		const r = applyTextEdits(makeDoc(), [{ index: 0, text: "*Welcome to* the show" }]);
		expect(r.document.captions[0].words.map((w) => w.emphasis)).toEqual([true, true, false, false]);
	});

	test("an unchanged caption counts as no change", () => {
		const doc = makeDoc();
		const text = doc.captions[0].words.map((w) => w.text).join(" ");
		expect(applyTextEdits(doc, [{ index: 0, text }]).changed).toBe(0);
	});

	test("rejects empty text and unknown captions", () => {
		expect(() => applyTextEdits(makeDoc(), [{ index: 0, text: "  " }])).toThrow(/empty/);
		expect(() => applyTextEdits(makeDoc(), [{ index: 99, text: "x" }])).toThrow(/No caption/);
	});
});

describe("burn helpers", () => {
	test("libass check matches the ass filter line in ffmpeg -filters output", () => {
		const line = LIBASS_FILTER_LINE;
		expect(
			line.test(
				" ... ass               V->V       Render ASS subtitles onto input video using the libass library.",
			),
		).toBe(true);
		expect(line.test(" ... assorted          V->V       Not the filter")).toBe(false);
		expect(line.test(" T.C subtitles         V->V       Render text subtitles")).toBe(false);
	});
});
