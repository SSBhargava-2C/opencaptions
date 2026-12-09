import { describe, expect, test } from "bun:test";
import { isLocalRequest, layoutFlags, parseUiOptions, resolveVideoPath } from "./ui.js";

describe("parseUiOptions", () => {
	test("blank form values mean defaults", () => {
		const o = parseUiOptions({ position: "", marginV: "", maxChars: "", box: false });
		expect(o.position).toBeUndefined();
		expect(o.marginV).toBeUndefined();
		expect(layoutFlags(o)).toEqual([]);
	});

	test("numbers and position become CLI flags", () => {
		const o = parseUiOptions({ position: "top", marginV: "160", maxChars: 44, box: true });
		expect(layoutFlags(o)).toEqual([
			"--position",
			"top",
			"--margin-v",
			"160",
			"--max-chars",
			"44",
			"--box",
		]);
	});

	test("rejects bad input", () => {
		expect(() => parseUiOptions({ position: "left" })).toThrow("position");
		expect(() => parseUiOptions({ marginV: "abc" })).toThrow("Margin from edge");
		expect(() => parseUiOptions({ maxChars: 5000 })).toThrow("Characters per line");
	});

	test("a path-like value cannot smuggle flags: values stay separate argv entries", () => {
		const o = parseUiOptions({ referenceText: "x; rm -rf /", fontsDir: "--evil" });
		expect(layoutFlags(o)).toContain("--fonts-dir");
		expect(o.referenceText).toBe("x; rm -rf /");
	});
});

describe("resolveVideoPath", () => {
	test("requires an existing file", () => {
		expect(() => resolveVideoPath("")).toThrow("Enter a video");
		expect(() => resolveVideoPath("/definitely/not/here.mp4")).toThrow("File not found");
		expect(() => resolveVideoPath("/tmp")).toThrow("Not a file");
	});
});

describe("isLocalRequest", () => {
	test("accepts localhost hosts with no or matching origin", () => {
		expect(isLocalRequest("127.0.0.1:4173", null)).toBe(true);
		expect(isLocalRequest("localhost:4173", "http://localhost:4173")).toBe(true);
	});
	test("rejects foreign hosts (DNS rebinding) and foreign origins", () => {
		expect(isLocalRequest("evil.example.com", null)).toBe(false);
		expect(isLocalRequest("127.0.0.1:4173", "https://evil.example.com")).toBe(false);
		expect(isLocalRequest(null, null)).toBe(false);
	});
});

describe("speaker count hint", () => {
	test("accepts a count and rejects nonsense", () => {
		expect(parseUiOptions({ speakers: "2" }).speakers).toBe(2);
		expect(parseUiOptions({ speakers: "" }).speakers).toBeUndefined();
		expect(() => parseUiOptions({ speakers: 0 })).toThrow("Number of speakers");
		expect(() => parseUiOptions({ speakers: "x" })).toThrow("Number of speakers");
	});
});
