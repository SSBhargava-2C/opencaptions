import { describe, expect, test } from "bun:test";
import type { CWIDocument } from "@opencaptions/types";
import { applySpeakerEdits, nextSpeakerColor } from "./speakers.js";

const vp = {
	pitch_baseline_hz: 120,
	pitch_p10: 90,
	pitch_p90: 180,
	volume_baseline_db: -20,
	volume_p10: -30,
	volume_p90: -10,
};

function doc(): CWIDocument {
	const w = (text: string, start: number) => ({
		text,
		start,
		end: start + 0.4,
		weight: 400,
		size: 1,
		emphasis: false,
	});
	return {
		$schema: "x",
		version: "1.0",
		metadata: {
			duration: 9,
			language: "en",
			created_at: "t",
			generator: "t",
			extractor_backend: "t",
		},
		cast: [{ id: "S0", name: "Speaker 1", color: "#6B8AFF", voice_profile: vp }],
		captions: [0, 1, 2].map((i) => ({
			id: `c${i}`,
			start: i * 3,
			end: i * 3 + 1,
			speaker_id: "S0",
			words: [w("hi", i * 3)],
		})),
	};
}

describe("applySpeakerEdits", () => {
	test("splits a one-speaker clip into two", () => {
		const r = applySpeakerEdits(doc(), {
			cast: [
				{ id: "S0", name: "Host", color: "#6B8AFF" },
				{ id: "S1", name: "Guest", color: "#FF6B6B" },
			],
			assignments: [
				{ index: 1, speaker: "S1" },
				{ index: 2, speaker: "S0" },
			],
		});
		expect(r.document.cast.map((s) => s.name)).toEqual(["Host", "Guest"]);
		expect(r.document.cast[1].voice_profile).toEqual(vp);
		expect(r.document.captions.map((c) => c.speaker_id)).toEqual(["S0", "S1", "S0"]);
		expect(r.summary).toEqual({ speakers: 2, reassigned: 1, removed: 0 });
	});

	test("does not mutate the input document", () => {
		const d = doc();
		applySpeakerEdits(d, {
			cast: [{ id: "S0", name: "A", color: "#6B8AFF" }],
			assignments: [],
		});
		expect(d.cast[0].name).toBe("Speaker 1");
	});

	test("rejects bad input and applies nothing", () => {
		const base = [{ id: "S0", name: "A", color: "#6B8AFF" }];
		expect(() =>
			applySpeakerEdits(doc(), { cast: base, assignments: [{ index: 9, speaker: "S0" }] }),
		).toThrow("No caption");
		expect(() =>
			applySpeakerEdits(doc(), { cast: base, assignments: [{ index: 0, speaker: "S7" }] }),
		).toThrow("unknown speaker");
		expect(() =>
			applySpeakerEdits(doc(), { cast: [{ id: "S0", name: "A", color: "red" }], assignments: [] }),
		).toThrow("colour");
		expect(() => applySpeakerEdits(doc(), { cast: [...base, ...base], assignments: [] })).toThrow(
			"Duplicate",
		);
		expect(() => applySpeakerEdits(doc(), { cast: [], assignments: [] })).toThrow("At least one");
	});

	test("refuses to drop a speaker that captions still use", () => {
		const d = doc();
		d.cast.push({ id: "S1", name: "B", color: "#FF6B6B", voice_profile: vp });
		d.captions[0].speaker_id = "S1";
		expect(() =>
			applySpeakerEdits(d, { cast: [{ id: "S0", name: "A", color: "#6B8AFF" }], assignments: [] }),
		).toThrow("still used");
	});

	test("removing an unused speaker works", () => {
		const d = doc();
		d.cast.push({ id: "S1", name: "B", color: "#FF6B6B", voice_profile: vp });
		const r = applySpeakerEdits(d, {
			cast: [{ id: "S0", name: "A", color: "#6B8AFF" }],
			assignments: [],
		});
		expect(r.summary.removed).toBe(1);
	});
});

describe("nextSpeakerColor", () => {
	test("skips colours already in use", () => {
		expect(nextSpeakerColor([{ color: "#6b8aff" }])).toBe("#FF6B6B");
	});
});
