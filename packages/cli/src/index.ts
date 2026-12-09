#!/usr/bin/env bun
/**
 * opencaptions CLI — Feel the film. Render the intent.
 *
 * Commands:
 *   ui                  Open the local web UI (pick a file, set layout, preview, burn)
 *   caption <video>     Raw video in, captioned MP4 out (generate + burn-in)
 *   burn <video>        Burn existing CWI captions into the video
 *   review <cwi.json>   Write an editable review file (fix words, speakers, emphasis)
 *   apply <cwi.json> <review.txt>  Apply review edits; records corrections
 *   generate <video>    Generate CWI captions from a video file
 *   validate <cwi.json> Validate a CWI document against the spec
 *   annotate <cwi.json> Correct mapper predictions interactively
 *   preview <cwi.json>  Preview captions in the terminal
 *   export <cwi.json>   Export to WebVTT, AE JSON, or Premiere XML
 *   telemetry           Manage anonymous telemetry
 *   setup               Install Python dependencies
 *   doctor              Verify all components are working
 */

import { spawn } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createV1Backends, onPythonLog, singleSpeakerHint } from "@opencaptions/backend-av";
import { createTribeBackend, neuralMapper } from "@opencaptions/backend-tribe";
import { Pipeline, type PipelineStage } from "@opencaptions/pipeline";
import { rulesMapper } from "@opencaptions/pipeline";
import {
	TerminalRenderer,
	exportASS,
	exportAfterEffectsScript,
	exportPremiereXML,
	exportWebVTT,
} from "@opencaptions/renderer";
import { validate } from "@opencaptions/spec";
import { TracingCollector } from "@opencaptions/tracing";
import type { CWIDocument } from "@opencaptions/types";
import { applyReview, renderReview } from "./review.js";
import { cmdDoctor, cmdSetup } from "./setup.js";
import { startUiServer } from "./ui.js";
import { burnCaptions, hasRobotoFlex, probeDuration, probeVideo } from "./video.js";

// ============================================================================
// CLI Helpers
// ============================================================================

const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";
const DIM = "\x1b[2m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const YELLOW = "\x1b[33m";
const CYAN = "\x1b[36m";

function print(msg: string) {
	console.log(msg);
}

function printError(msg: string) {
	console.error(`${RED}Error:${RESET} ${msg}`);
}

function printSuccess(msg: string) {
	print(`${GREEN}✓${RESET} ${msg}`);
}

function printUsage() {
	print(`
${BOLD}opencaptions${RESET} — Feel the film. Render the intent.

${BOLD}Usage:${RESET}
  opencaptions ui [--port <n>] [--host <addr>] [--no-open]
  opencaptions caption <video> [--output <out.mp4>] [--regen] [--speakers <n>] [layout flags]
  opencaptions review <file.cwi.json> [--output <file.review.txt>]
  opencaptions apply <file.cwi.json> <file.review.txt> [--video <video>] [--output <out.mp4>]
  opencaptions burn <video> [--cwi <file.cwi.json>] [--output <out.mp4>] [layout flags]
  opencaptions generate <video> [--output <file.cwi.json>] [--backend av|tribe] [--speakers <n>]
  opencaptions validate <file.cwi.json>
  opencaptions annotate <file.cwi.json>
  opencaptions preview <file.cwi.json>
  opencaptions export <file.cwi.json> --format <webvtt|ae-json|premiere-xml>
  opencaptions telemetry [show|on|off]
  opencaptions setup
  opencaptions doctor

${BOLD}Layout flags${RESET} (caption, burn, apply, export --format ass):
  --margin-v <px>    distance from the edge; raise it to move captions up
  --position <top|middle|bottom>
  --max-chars <n>    characters per line; raise it for longer lines
  --font-size <px>   --margin-l <px>  --margin-r <px>  --font <name>
  --box              translucent box behind each caption
  --fonts-dir <dir>  folder with Roboto Flex (caption, burn, apply)

${BOLD}Options:${RESET}
  --help, -h     Show this help message
  --version, -v  Show version
`);
}

// ============================================================================
// Commands
// ============================================================================

/**
 * Progress lines look like "[2/5] Detecting speakers...". The web UI reads the
 * "[n/total]" marker to drive its progress bar, so keep the format stable.
 * `caption` sets the total to 5 (four pipeline stages plus the burn).
 */
let stepTotal = 4;
function step(n: number, label: string) {
	print(`${CYAN}[${n}/${stepTotal}]${RESET} ${label}`);
}

const STAGE_STEPS: Record<PipelineStage, { n: number; start: string; done: string } | undefined> = {
	transcript: { n: 1, start: "Transcribing speech...", done: "Transcript" },
	diarization: { n: 2, start: "Detecting speakers...", done: "Speakers" },
	extraction: { n: 3, start: "Reading tone, pitch and emotion...", done: "Intent" },
	mapping: { n: 4, start: "Building captions...", done: "Mapping" },
};

async function cmdGenerate(args: string[]): Promise<string> {
	const videoPath = args[0];
	if (!videoPath) {
		printError("Missing video file path");
		print(
			"Usage: opencaptions generate <video> [--output <file.cwi.json>] [--reference-text <file>]",
		);
		process.exit(2);
	}

	const outputIdx = args.indexOf("--output");
	const outputPath =
		outputIdx !== -1 ? args[outputIdx + 1] : videoPath.replace(/\.[^.]+$/, ".cwi.json");

	const backendIdx = args.indexOf("--backend");
	const backendType = backendIdx !== -1 ? args[backendIdx + 1] : "av";

	const refTextIdx = args.indexOf("--reference-text");
	const refTextFile = refTextIdx !== -1 ? args[refTextIdx + 1] : undefined;
	let referenceText: string | undefined = undefined;
	if (refTextFile) {
		referenceText = readFileSync(resolve(refTextFile), "utf-8");
	}

	const speakersArg = argValue(args, "--speakers");
	if (speakersArg !== undefined) {
		if (!/^[1-9]\d?$/.test(speakersArg)) {
			printError("--speakers must be a whole number from 1 to 99");
			process.exit(2);
		}
		// Read by the diarization script as a hint for the speaker count.
		process.env.OPENCAPTIONS_NUM_SPEAKERS = speakersArg;
	}

	// Regenerating replaces the captions file, including any speaker or text edits made
	// by hand, so keep the previous one.
	if (existsSync(resolve(outputPath))) {
		copyFileSync(resolve(outputPath), resolve(`${outputPath}.bak`));
		print(`${DIM}Existing captions backed up to ${outputPath}.bak${RESET}`);
	}

	const isNeural = backendType === "tribe" || backendType === "neural";

	print(
		`${BOLD}Generating CWI captions${RESET} from ${CYAN}${videoPath}${RESET}` +
			` ${DIM}(${isNeural ? "TRIBE v2 neural" : "audio+vision"} backend)${RESET}\n`,
	);

	const avBackends = createV1Backends();
	const extractor = isNeural ? createTribeBackend() : avBackends.extractor;
	const mapper = isNeural ? neuralMapper : rulesMapper;

	if (singleSpeakerHint()) {
		print(`${DIM}One speaker set: skipping speaker detection.${RESET}`);
	} else {
		print(`${DIM}Speaker detection runs alongside transcription.${RESET}`);
	}
	onPythonLog((line) => print(`${DIM}    ${line}${RESET}`));

	const pipeline = new Pipeline({
		transcript: avBackends.transcript,
		diarization: avBackends.diarization,
		extractor,
		mapper,
		onStage: (stage, event, ms) => {
			const info = STAGE_STEPS[stage];
			if (!info) return;
			if (event === "start") step(info.n, info.start);
			else printSuccess(`${info.done.padEnd(14)} ${((ms ?? 0) / 1000).toFixed(1)}s`);
		},
	});

	const startTime = performance.now();

	try {
		const result = await pipeline.run(
			{ path: resolve(videoPath) },
			{ output_path: outputPath, reference_text: referenceText },
		);

		const elapsed = ((performance.now() - startTime) / 1000).toFixed(1);

		onPythonLog(undefined);
		print("");
		printSuccess(
			`Pipeline complete in ${elapsed}s  (${result.trace.input.speaker_count} speaker${result.trace.input.speaker_count === 1 ? "" : "s"})`,
		);

		// Validate
		const report = validate(result.document);
		printSuccess(
			`Validation     Score: ${report.overall_score}/100  ${report.passed ? "PASSED" : "FAILED"}`,
		);
		print("");
		print(
			`  Attribution:     ${report.pillars.attribution.score}/100 ${report.pillars.attribution.passed ? "✓" : "✗"}`,
		);
		print(
			`  Synchronization: ${report.pillars.synchronization.score}/100 ${report.pillars.synchronization.passed ? "✓" : "✗"}`,
		);
		print(
			`  Intonation:      ${report.pillars.intonation.score}/100 ${report.pillars.intonation.passed ? "✓" : "✗"}`,
		);
		print("");

		// Record the display size so export lays captions out for this frame (portrait or landscape)
		const video = await probeVideo(resolve(videoPath));
		if (video) result.document.metadata.video = video;

		// Write output
		writeFileSync(resolve(outputPath), JSON.stringify(result.document, null, 2));
		printSuccess(`Output: ${outputPath}`);

		// Also generate WebVTT sidecar
		const vttPath = outputPath.replace(/\.cwi\.json$/, ".vtt");
		writeFileSync(resolve(vttPath), exportWebVTT(result.document));
		printSuccess(`WebVTT: ${vttPath}`);

		// Record trace
		const tracing = new TracingCollector();
		if (await tracing.isEnabled()) {
			await tracing.recordTrace(result.trace);
		}
		return outputPath;
	} catch (err) {
		printError(err instanceof Error ? err.message : String(err));
		process.exit(2);
	}
}

async function cmdValidate(args: string[]) {
	const filePath = args[0];
	if (!filePath) {
		printError("Missing CWI file path");
		process.exit(2);
	}

	try {
		const doc: CWIDocument = JSON.parse(readFileSync(resolve(filePath), "utf-8"));
		const report = validate(doc);

		print(`${BOLD}Validation Report${RESET}\n`);
		print(
			`  Overall: ${report.passed ? `${GREEN}PASSED${RESET}` : `${RED}FAILED${RESET}`}  Score: ${report.overall_score}/100\n`,
		);
		print(
			`  Attribution:     ${report.pillars.attribution.score}/100 ${report.pillars.attribution.passed ? `${GREEN}✓${RESET}` : `${RED}✗${RESET}`}`,
		);
		print(
			`  Synchronization: ${report.pillars.synchronization.score}/100 ${report.pillars.synchronization.passed ? `${GREEN}✓${RESET}` : `${RED}✗${RESET}`}`,
		);
		print(
			`  Intonation:      ${report.pillars.intonation.score}/100 ${report.pillars.intonation.passed ? `${GREEN}✓${RESET}` : `${RED}✗${RESET}`}`,
		);

		// Show findings
		const allFindings = [
			...report.pillars.attribution.findings,
			...report.pillars.synchronization.findings,
			...report.pillars.intonation.findings,
		];

		if (allFindings.length > 0) {
			print(`\n  ${BOLD}Findings:${RESET}`);
			for (const f of allFindings) {
				const icon =
					f.severity === "error" ? `${RED}✗` : f.severity === "warning" ? `${YELLOW}!` : `${DIM}i`;
				print(`    ${icon}${RESET} [${f.rule_id}] ${f.message}`);
			}
		}

		process.exit(report.passed ? 0 : 1);
	} catch (err) {
		printError(err instanceof Error ? err.message : String(err));
		process.exit(2);
	}
}

async function cmdPreview(args: string[]) {
	const filePath = args[0];
	if (!filePath) {
		printError("Missing CWI file path");
		process.exit(2);
	}

	try {
		const doc: CWIDocument = JSON.parse(readFileSync(resolve(filePath), "utf-8"));
		const renderer = new TerminalRenderer();
		print(renderer.renderSummary(doc));
	} catch (err) {
		printError(err instanceof Error ? err.message : String(err));
		process.exit(2);
	}
}

/**
 * Caption layout flags shared by export, caption, burn and apply:
 *   --margin-v N   distance from the edge in px (raise it to move captions up)
 *   --position top|middle|bottom
 *   --max-chars N  characters per line (raise it for longer lines)
 *   --font-size N, --margin-l N, --margin-r N, --font NAME, --box
 */
function assOptionsFromArgs(args: string[]) {
	const num = (flag: string) => {
		const v = argValue(args, flag);
		return v ? Number.parseFloat(v) : undefined;
	};
	const position = argValue(args, "--position");
	const alignment = position === "top" ? 8 : position === "middle" ? 5 : undefined;
	return {
		width: num("--width"),
		height: num("--height"),
		fontFamily: argValue(args, "--font"),
		baseFontSize: num("--font-size"),
		marginL: num("--margin-l"),
		marginR: num("--margin-r"),
		marginV: num("--margin-v"),
		maxCharsPerLine: num("--max-chars"),
		alignment,
		backgroundBox: args.includes("--box"),
	};
}

async function cmdExport(args: string[]) {
	const filePath = args[0];
	const formatIdx = args.indexOf("--format");
	const format = formatIdx !== -1 ? args[formatIdx + 1] : "webvtt";

	if (!filePath) {
		printError("Missing CWI file path");
		process.exit(2);
	}

	const outputIdx = args.indexOf("--output");
	const customOutPath = outputIdx !== -1 ? args[outputIdx + 1] : null;

	try {
		const doc: CWIDocument = JSON.parse(readFileSync(resolve(filePath), "utf-8"));

		if (format === "webvtt") {
			const vtt = exportWebVTT(doc);
			const outPath = customOutPath || filePath.replace(/\.cwi\.json$/, ".vtt");
			writeFileSync(resolve(outPath), vtt);
			printSuccess(`Exported WebVTT: ${outPath}`);
		} else if (format === "ae-json") {
			const jsx = exportAfterEffectsScript(doc);
			const outPath = customOutPath || filePath.replace(/\.cwi\.json$/, ".jsx");
			writeFileSync(resolve(outPath), jsx);
			printSuccess(`Exported After Effects script: ${outPath}`);
		} else if (format === "premiere-xml") {
			const xml = exportPremiereXML(doc);
			const outPath = customOutPath || filePath.replace(/\.cwi\.json$/, ".xml");
			writeFileSync(resolve(outPath), xml);
			printSuccess(`Exported Premiere Pro XML: ${outPath}`);
		} else if (format === "ass") {
			const ass = exportASS(doc, assOptionsFromArgs(args));
			const outPath = customOutPath || filePath.replace(/\.cwi\.json$/, ".ass");
			writeFileSync(resolve(outPath), ass);
			printSuccess(`Exported ASS subtitles: ${outPath}`);
		} else {
			printError(`Format "${format}" not supported. Available: webvtt, ae-json, premiere-xml, ass`);
			process.exit(2);
		}
	} catch (err) {
		printError(err instanceof Error ? err.message : String(err));
		process.exit(2);
	}
}

// ============================================================================
// End-to-end spine: caption, burn, review, apply
// ============================================================================

function argValue(args: string[], flag: string): string | undefined {
	const idx = args.indexOf(flag);
	return idx !== -1 ? args[idx + 1] : undefined;
}

/** Export ASS next to the CWI file and burn it into the video. */
async function burnFromDocument(
	videoPath: string,
	cwiPath: string,
	args: string[],
): Promise<string> {
	const doc: CWIDocument = JSON.parse(readFileSync(resolve(cwiPath), "utf-8"));

	// Documents made before size probing: probe now so portrait video still lays out correctly.
	if (!doc.metadata.video) {
		const video = await probeVideo(resolve(videoPath));
		if (video) doc.metadata.video = video;
	}
	const size = doc.metadata.video;
	if (size) {
		const shape = size.height > size.width ? "portrait" : "landscape";
		print(`${DIM}Frame ${size.width}x${size.height} (${shape})${RESET}`);
	} else {
		print(`${YELLOW}Could not read video size (ffprobe missing?). Using 1920x1080.${RESET}`);
	}

	const fontsDir = argValue(args, "--fonts-dir") ?? process.env.OPENCAPTIONS_FONTS_DIR;
	if (!fontsDir && !(await hasRobotoFlex())) {
		print(
			`${YELLOW}Roboto Flex is not installed.${RESET} Captions will use a fallback font and lose the pitch-to-weight effect. Install it, or pass --fonts-dir.`,
		);
	}

	const assPath = resolve(cwiPath.replace(/\.cwi\.json$/, ".ass"));
	writeFileSync(assPath, exportASS(doc, assOptionsFromArgs(args)));

	const output = resolve(
		argValue(args, "--output") ?? videoPath.replace(/\.[^.]+$/, ".captioned.mp4"),
	);
	step(stepTotal, "Burning captions into the video...");
	let lastShown = -10;
	const burnStart = performance.now();
	await burnCaptions({
		video: resolve(videoPath),
		assFile: assPath,
		output,
		fontsDir: fontsDir ? resolve(fontsDir) : undefined,
		duration: await probeDuration(resolve(videoPath)),
		onProgress: (pct) => {
			// every 5% keeps the log short; the UI shows the latest value
			if (pct < 100 && pct - lastShown < 5) return;
			lastShown = pct;
			if (pct < 100) print(`${DIM}    Burning ${pct}%${RESET}`);
		},
	});
	printSuccess(`Burn           ${((performance.now() - burnStart) / 1000).toFixed(1)}s`);
	return output;
}

async function cmdCaption(args: string[]) {
	const videoPath = args[0];
	if (!videoPath) {
		printError("Missing video file path");
		print("Usage: opencaptions caption <video> [--output <out.mp4>] [--box] [--regen]");
		process.exit(2);
	}
	const cwiPath = videoPath.replace(/\.[^.]+$/, ".cwi.json");
	stepTotal = 5;

	try {
		if (existsSync(resolve(cwiPath)) && !args.includes("--regen")) {
			print(`${DIM}Reusing ${cwiPath} (pass --regen to re-run the pipeline)${RESET}\n`);
		} else {
			const passthrough: string[] = [];
			for (const flag of ["--backend", "--reference-text", "--speakers"]) {
				const v = argValue(args, flag);
				if (v) passthrough.push(flag, v);
			}
			await cmdGenerate([videoPath, "--output", cwiPath, ...passthrough]);
		}
		const output = await burnFromDocument(videoPath, cwiPath, args);
		printSuccess(`Captioned video: ${output}`);
		print(
			`\n${DIM}Fix a mistake: opencaptions review ${cwiPath}, edit the text file, then opencaptions apply ${cwiPath} <file> --video ${videoPath}${RESET}`,
		);
	} catch (err) {
		printError(err instanceof Error ? err.message : String(err));
		process.exit(2);
	}
}

async function cmdBurn(args: string[]) {
	const videoPath = args[0];
	if (!videoPath) {
		printError("Missing video file path");
		process.exit(2);
	}
	const cwiPath = argValue(args, "--cwi") ?? videoPath.replace(/\.[^.]+$/, ".cwi.json");
	try {
		const output = await burnFromDocument(videoPath, cwiPath, args);
		printSuccess(`Captioned video: ${output}`);
	} catch (err) {
		printError(err instanceof Error ? err.message : String(err));
		process.exit(2);
	}
}

async function cmdReview(args: string[]) {
	const filePath = args[0];
	if (!filePath) {
		printError("Missing CWI file path");
		process.exit(2);
	}
	try {
		const doc: CWIDocument = JSON.parse(readFileSync(resolve(filePath), "utf-8"));
		const outPath = resolve(
			argValue(args, "--output") ?? filePath.replace(/\.cwi\.json$/, ".review.txt"),
		);
		writeFileSync(outPath, renderReview(doc));
		printSuccess(`Review file: ${outPath}`);
		print(`${DIM}Edit it, then: opencaptions apply ${filePath} ${outPath}${RESET}`);
	} catch (err) {
		printError(err instanceof Error ? err.message : String(err));
		process.exit(2);
	}
}

async function cmdApply(args: string[]) {
	const [filePath, reviewPath] = args;
	if (!filePath || !reviewPath) {
		printError("Usage: opencaptions apply <file.cwi.json> <file.review.txt> [--video <video>]");
		process.exit(2);
	}
	try {
		const doc: CWIDocument = JSON.parse(readFileSync(resolve(filePath), "utf-8"));
		const result = applyReview(doc, readFileSync(resolve(reviewPath), "utf-8"));
		const s = result.summary;
		const changed = s.textEdits + s.speakerChanges + s.emphasisChanges + s.deleted + s.castChanges;

		if (changed === 0) {
			print("No changes found in the review file.");
			return;
		}

		copyFileSync(resolve(filePath), resolve(`${filePath}.bak`));
		writeFileSync(resolve(filePath), JSON.stringify(result.document, null, 2));
		printSuccess(
			`Applied: ${s.textEdits} text, ${s.speakerChanges} speaker, ${s.emphasisChanges} emphasis, ${s.deleted} deleted, ${s.castChanges} cast  ${DIM}(backup: ${filePath}.bak)${RESET}`,
		);

		const report = validate(result.document);
		print(`  Validation: ${report.overall_score}/100 ${report.passed ? "PASSED" : "FAILED"}`);

		const tracing = new TracingCollector();
		if (result.corrections.length > 0) {
			if (await tracing.isEnabled()) {
				for (const c of result.corrections) await tracing.recordCorrection(c);
				printSuccess(`Recorded ${result.corrections.length} mapper correction(s) for training`);
			} else {
				print(
					`${DIM}${result.corrections.length} emphasis correction(s) not recorded. Run "opencaptions telemetry on" to contribute them as training data.${RESET}`,
				);
			}
		}

		const video = argValue(args, "--video");
		if (video) {
			const output = await burnFromDocument(video, filePath, args);
			printSuccess(`Captioned video: ${output}`);
		}
	} catch (err) {
		printError(err instanceof Error ? err.message : String(err));
		process.exit(2);
	}
}

async function cmdUi(args: string[]) {
	const port = Number.parseInt(argValue(args, "--port") ?? "4173", 10);
	const host = argValue(args, "--host") ?? "127.0.0.1";
	try {
		const server = startUiServer({ port: Number.isFinite(port) ? port : 4173, host });
		printSuccess(`OpenCaptions UI running at ${CYAN}${server.url}${RESET}`);
		print(`${DIM}Library: ${server.library.home}/library.db${RESET}`);
		if (server.lanUrls.length) {
			print(`\n${BOLD}API for other devices${RESET} (same network):`);
			for (const u of server.lanUrls) print(`  ${CYAN}${u}/api/v1${RESET}`);
			print(`  Header: ${BOLD}Authorization: Bearer ${server.token}${RESET}`);
			print(`${DIM}  Token saved in ${server.library.home}/api-token. See docs/API.md.${RESET}`);
		} else {
			print(
				`${DIM}Only this computer can connect. Use --host 0.0.0.0 to let phones on your network use the API.${RESET}`,
			);
		}
		print(`${DIM}Press Ctrl+C to stop.${RESET}`);
		if (!args.includes("--no-open")) {
			const opener = process.platform === "darwin" ? "open" : "xdg-open";
			spawn(opener, [server.url], { stdio: "ignore", detached: true })
				.on("error", () => {})
				.unref();
		}
	} catch (err) {
		printError(err instanceof Error ? err.message : String(err));
		process.exit(2);
	}
}

async function cmdTelemetry(args: string[]) {
	const subcommand = args[0] ?? "show";
	const collector = new TracingCollector();

	switch (subcommand) {
		case "on": {
			await collector.setEnabled(true);
			printSuccess("Telemetry enabled. Thank you for helping improve CWI intent recognition.");
			break;
		}
		case "off": {
			await collector.setEnabled(false);
			printSuccess("Telemetry disabled.");
			break;
		}
		case "show": {
			const enabled = await collector.isEnabled();
			print(`Telemetry: ${enabled ? `${GREEN}enabled${RESET}` : `${DIM}disabled${RESET}`}`);
			if (enabled) {
				const pending = await collector.getPending();
				print(`Pending traces:      ${pending.traces.length}`);
				print(`Pending corrections: ${pending.corrections.length}`);
				print(`Pending overrides:   ${pending.overrides.length}`);
			}
			break;
		}
		default:
			printError(`Unknown telemetry command: ${subcommand}`);
			print("Usage: opencaptions telemetry [show|on|off]");
			process.exit(2);
	}
}

// ============================================================================
// Main
// ============================================================================

async function main() {
	const args = process.argv.slice(2);
	const command = args[0];

	if (!command || command === "--help" || command === "-h") {
		printUsage();
		process.exit(0);
	}

	if (command === "--version" || command === "-v") {
		print("opencaptions 0.1.0");
		process.exit(0);
	}

	const commandArgs = args.slice(1);

	switch (command) {
		case "ui":
			await cmdUi(commandArgs);
			break;
		case "caption":
			await cmdCaption(commandArgs);
			break;
		case "burn":
			await cmdBurn(commandArgs);
			break;
		case "review":
			await cmdReview(commandArgs);
			break;
		case "apply":
			await cmdApply(commandArgs);
			break;
		case "generate":
			await cmdGenerate(commandArgs);
			break;
		case "validate":
			await cmdValidate(commandArgs);
			break;
		case "preview":
			await cmdPreview(commandArgs);
			break;
		case "export":
			await cmdExport(commandArgs);
			break;
		case "telemetry":
			await cmdTelemetry(commandArgs);
			break;
		case "annotate":
			print(
				`${YELLOW}annotate${RESET} command coming soon — use the web editor at opencaptions.tools`,
			);
			break;
		case "setup":
			await cmdSetup();
			break;
		case "doctor":
			await cmdDoctor();
			break;
		default:
			printError(`Unknown command: ${command}`);
			printUsage();
			process.exit(2);
	}
}

main().catch((err) => {
	printError(err instanceof Error ? err.message : String(err));
	process.exit(2);
});
