/**
 * What is wrong, or worth a second look, about a surfacing run - shown on the Surfacing widget so a disabled Run button always says WHY, and a
 * heavy or odd setup is called out before the machine starts cutting.
 *
 * `error` blocks the run (the program cannot be generated, or would not cut what was asked for); `warning` is allowed but needs a look;
 * `info` is a reminder of what the program assumes. Pure: the widget passes in the numbers and a small slice of the object model.
 */
import { DEFAULT_SPINDLE_DWELL_SECONDS, passCount, rowCount, type SurfacingParams } from "./surfacing";

export type SurfacingSeverity = "error" | "warning" | "info";

export interface SurfacingCheck {
	/** i18n key under `plugins.flexibleLayouts.surfacing.check.`. */
	key: string;
	severity: SurfacingSeverity;
	vars?: Record<string, string | number>;
}

export interface SurfacingContext {
	/** `state.status`. */
	status?: string;
	/** `state.machineMode`. */
	machineMode?: string;
	/** `true` when some spindle is turning (`spindles[].state` forward/reverse). */
	spindleRunning?: boolean;
	/** Travel (max - min, mm) of the X, Y and Z axes, when the object model gives it. */
	travel?: { x?: number; y?: number; z?: number };
	/** Axes (letters) that are not homed. */
	unhomed?: ReadonlyArray<string>;
}

/** The machine statuses in which a program must not be started (the same set the widget's own busy guard uses). */
export const SURFACING_BUSY_STATUSES: ReadonlySet<string> = new Set([
	"starting", "updating", "processing", "simulating", "pausing", "paused", "held", "resuming", "cancelling", "busy", "changingTool", "halted",
]);

/** A program above this many lines is slow to upload and to open in the file list. */
const BIG_PROGRAM_LINES = 20000;

const NUMERIC = ["width", "height", "toolDiameter", "stepoverPercent", "depthPerPass", "totalDepth", "clearance", "feed"] as const;

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function checkSurfacing(p: SurfacingParams, ctx: SurfacingContext = {}): Array<SurfacingCheck> {
	const out: Array<SurfacingCheck> = [];
	const add = (key: string, severity: SurfacingSeverity, vars?: Record<string, string | number>) => out.push({ key, severity, vars });

	// 1. why the Run button is disabled, most basic first
	if (ctx.status !== undefined && SURFACING_BUSY_STATUSES.has(ctx.status)) {
		add("machineBusy", "error", { status: ctx.status });
	}
	if (ctx.machineMode !== undefined && ctx.machineMode !== "" && ctx.machineMode.toUpperCase() !== "CNC") {
		add("notCnc", "warning", { mode: ctx.machineMode });
	}
	const blank = NUMERIC.filter((k) => !num(p[k]));
	if (blank.length > 0) {
		add("fieldsMissing", "error", { fields: blank.join(", ") });
		return out; // nothing below can be judged on a missing number
	}

	// 2. values that cannot make a program
	const nonPositive = (["width", "height", "toolDiameter", "depthPerPass", "totalDepth", "feed"] as const).filter((k) => p[k] <= 0);
	if (nonPositive.length > 0) add("notPositive", "error", { fields: nonPositive.join(", ") });
	if (p.stepoverPercent <= 0 || p.stepoverPercent > 100) add("stepoverRange", "error", { value: p.stepoverPercent });
	if (p.clearance < 0) add("clearanceNegative", "error", { value: p.clearance });
	if (nonPositive.length > 0 || p.stepoverPercent <= 0 || p.stepoverPercent > 100) return out;

	// 3. fits the machine?
	const t = ctx.travel;
	if (t?.x !== undefined && t.x > 0 && p.width + p.toolDiameter > t.x) {
		add("exceedsTravel", "error", { axis: "X", need: round(p.width + p.toolDiameter), travel: round(t.x) });
	}
	if (t?.y !== undefined && t.y > 0 && p.height + p.toolDiameter > t.y) {
		add("exceedsTravel", "error", { axis: "Y", need: round(p.height + p.toolDiameter), travel: round(t.y) });
	}
	if (t?.z !== undefined && t.z > 0 && p.totalDepth + p.clearance > t.z) {
		add("exceedsTravel", "warning", { axis: "Z", need: round(p.totalDepth + p.clearance), travel: round(t.z) });
	}

	// 4. a cut that is likely to go wrong
	if (p.depthPerPass > p.totalDepth) add("passDeeperThanTotal", "info", { depth: p.totalDepth });
	if (p.depthPerPass > p.toolDiameter) {
		add("heavyPass", "warning", { depth: p.depthPerPass, tool: p.toolDiameter });
	} else if (p.depthPerPass > p.toolDiameter / 2) {
		add("deepPass", "info", { depth: p.depthPerPass, tool: p.toolDiameter });
	}
	if (p.stepoverPercent > 70) add("wideStepover", "warning", { value: p.stepoverPercent });
	else if (p.stepoverPercent < 10) add("narrowStepover", "info", { value: p.stepoverPercent });
	if (p.clearance < 1) add("lowClearance", "warning", { value: p.clearance });
	if (p.toolDiameter > Math.min(p.width, p.height)) add("toolWiderThanArea", "info", { tool: p.toolDiameter });

	const lines = passCount(p) * rowCount(p) * 2;
	if (lines > BIG_PROGRAM_LINES) add("bigProgram", "warning", { lines });

	// 5. the spindle
	if (p.spindleRpm && p.spindleRpm > 0) {
		add("spindleStarts", "info", { rpm: Math.round(p.spindleRpm), dwell: p.spindleDwellSeconds ?? DEFAULT_SPINDLE_DWELL_SECONDS });
	} else if (ctx.spindleRunning !== true) {
		add("spindleOff", "warning");
	}

	// 6. what the program assumes about where it is
	const unhomed = ctx.unhomed ?? [];
	if (unhomed.length > 0) add("unhomed", "warning", { axes: unhomed.join(", ") });
	add("originAssumed", "info", { width: p.width, height: p.height });
	return out;
}

/** Whether any check stops the run. */
export function blocksRun(checks: ReadonlyArray<SurfacingCheck>): boolean {
	return checks.some((c) => c.severity === "error");
}

function round(n: number): number {
	return Number(n.toFixed(1));
}
