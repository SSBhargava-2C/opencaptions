/**
 * Turn the CLI's log lines into a progress snapshot. The CLI prints
 * "[n/total] Label..." as each stage starts and "Burning NN%" while encoding
 * (see `step()` in index.ts). Each stage gets a share of the bar roughly matching
 * how long it usually takes, so the percentage moves steadily.
 */

export type Progress = {
	step: number;
	total: number;
	label: string;
	percent: number;
};

/** Share of the bar per step of a 5-step `caption` run: [from, to] percent. */
const SPANS: Record<number, [number, number]> = {
	1: [0, 40],
	2: [40, 62],
	3: [62, 70],
	4: [70, 72],
	5: [72, 100],
};

const STEP_LINE = /^\[(\d+)\/(\d+)\]\s*(.*)$/;
const BURN_LINE = /Burning (\d+)%/;

export function parseProgress(lines: string[]): Progress {
	let step = 0;
	let total = 5;
	let label = "Starting";
	let burn = 0;
	let reused = false;
	for (const line of lines) {
		if (line.startsWith("Reusing ")) reused = true;
		const m = line.match(STEP_LINE);
		if (m) {
			step = Number(m[1]);
			total = Number(m[2]);
			label = m[3].replace(/\.\.\.$/, "");
			burn = 0;
			continue;
		}
		const b = line.match(BURN_LINE);
		if (b) burn = Number(b[1]);
	}
	if (step === 0) return { step, total, label, percent: 1 };

	let [from, to] = SPANS[step] ?? [0, 100];
	// Captions already existed: the burn is the whole job.
	if (reused && step === total) [from, to] = [0, 100];
	const isBurn = step === total && total === 5;
	const within = isBurn ? burn / 100 : 0.15;
	const percent = Math.max(1, Math.min(99, from + (to - from) * within));
	return {
		step,
		total,
		label: isBurn && burn ? `${label} ${burn}%` : label,
		percent: Math.round(percent * 10) / 10,
	};
}

/** The last "Error: ..." line, which is the CLI's human-readable failure reason. */
export function lastError(lines: string[]): string | null {
	for (let i = lines.length - 1; i >= 0; i--) {
		const m = lines[i].match(/^Error:\s*(.+)$/);
		if (m) return m[1];
	}
	return null;
}
