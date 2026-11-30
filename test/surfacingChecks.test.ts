import { flushPromises } from "@vue/test-utils";
import { mountInDwc, setConnected, setModel } from "dwc-plugin-test-kit";
import { beforeEach, describe, expect, it } from "vitest";

import { createDefaultWidget } from "../src/model/document";
import type { Widget } from "../src/model/document";
import type { SurfacingParams } from "../src/util/surfacing";
import { blocksRun, checkSurfacing, type SurfacingContext } from "../src/util/surfacingChecks";
import SurfacingWidget from "../src/widgets/SurfacingWidget.vue";

const params = (over: Partial<SurfacingParams> = {}): SurfacingParams => ({
	width: 100, height: 50, toolDiameter: 6, stepoverPercent: 40, depthPerPass: 0.5, totalDepth: 1, clearance: 5, feed: 1000, direction: "x", spindleRpm: 10000,
	...over,
});
const keys = (p: SurfacingParams, ctx: SurfacingContext = {}) => checkSurfacing(p, ctx).map((c) => c.key);
const sev = (p: SurfacingParams, key: string, ctx: SurfacingContext = {}) => checkSurfacing(p, ctx).find((c) => c.key === key)?.severity;

describe("checkSurfacing", () => {
	it("a sensible run has no errors or warnings, only the reminders of what it assumes", () => {
		const out = checkSurfacing(params(), { status: "idle", machineMode: "CNC", unhomed: [] });
		expect(out.filter((c) => c.severity !== "info")).toEqual([]);
		expect(out.map((c) => c.key)).toEqual(["spindleStarts", "originAssumed"]);
		expect(blocksRun(out)).toBe(false);
	});

	it("a busy machine blocks the run and names the status", () => {
		const c = checkSurfacing(params(), { status: "processing" }).find((x) => x.key === "machineBusy")!;
		expect(c).toMatchObject({ severity: "error", vars: { status: "processing" } });
		expect(keys(params(), { status: "idle" })).not.toContain("machineBusy");
		expect(sev(params(), "machineBusy", { status: "held" })).toBe("error");
	});

	it("a blank or unusable number blocks and says which", () => {
		const blank = checkSurfacing(params({ width: NaN, feed: Number.NaN }));
		expect(blank.find((c) => c.key === "fieldsMissing")).toMatchObject({ severity: "error", vars: { fields: "width, feed" } });
		expect(blank.map((c) => c.key)).toEqual(["fieldsMissing"]); // nothing else can be judged
		expect(checkSurfacing(params({ height: 0, depthPerPass: -1 })).find((c) => c.key === "notPositive")?.vars).toEqual({ fields: "height, depthPerPass" });
		expect(sev(params({ stepoverPercent: 0 }), "stepoverRange")).toBe("error");
		expect(sev(params({ stepoverPercent: 120 }), "stepoverRange")).toBe("error");
		expect(sev(params({ clearance: -2 }), "clearanceNegative")).toBe("error");
	});

	it("an area (plus the tool) larger than the axis travel blocks; a deep Z only warns", () => {
		const ctx: SurfacingContext = { travel: { x: 300, y: 200, z: 60 } };
		expect(keys(params({ width: 290 }), ctx)).not.toContain("exceedsTravel"); // 290 + 6 = 296 fits 300
		const tooWide = checkSurfacing(params({ width: 298 }), ctx).find((c) => c.key === "exceedsTravel")!;
		expect(tooWide).toMatchObject({ severity: "error", vars: { axis: "X", need: 304, travel: 300 } });
		expect(checkSurfacing(params({ height: 195 }), ctx).find((c) => c.key === "exceedsTravel")).toMatchObject({ vars: { axis: "Y" } });
		expect(sev(params({ totalDepth: 58 }), "exceedsTravel", ctx)).toBe("warning");
		expect(keys(params(), { travel: {} })).not.toContain("exceedsTravel"); // unknown travel is not a problem
	});

	it("heavy cuts and odd stepovers are called out", () => {
		expect(sev(params({ depthPerPass: 8 }), "heavyPass")).toBe("warning");
		expect(sev(params({ depthPerPass: 4 }), "deepPass")).toBe("info");
		expect(keys(params({ depthPerPass: 2 }))).not.toContain("deepPass");
		expect(sev(params({ stepoverPercent: 80 }), "wideStepover")).toBe("warning");
		expect(sev(params({ stepoverPercent: 5 }), "narrowStepover")).toBe("info");
		expect(sev(params({ clearance: 0.5 }), "lowClearance")).toBe("warning");
		expect(sev(params({ depthPerPass: 3, totalDepth: 1 }), "passDeeperThanTotal")).toBe("info");
		expect(sev(params({ width: 4, height: 4 }), "toolWiderThanArea")).toBe("info");
	});

	it("a huge program is flagged", () => {
		expect(keys(params({ width: 2000, height: 2000, toolDiameter: 1, stepoverPercent: 10, totalDepth: 20, depthPerPass: 0.1 }))).toContain("bigProgram");
		expect(keys(params())).not.toContain("bigProgram");
	});

	it("cutting with no spindle is a warning unless one is running or the program starts it", () => {
		expect(sev(params({ spindleRpm: 0 }), "spindleOff", { spindleRunning: false })).toBe("warning");
		expect(sev(params({ spindleRpm: undefined }), "spindleOff", {})).toBe("warning");
		expect(keys(params({ spindleRpm: 0 }), { spindleRunning: true })).not.toContain("spindleOff");
		expect(keys(params({ spindleRpm: 8000 }))).toContain("spindleStarts");
		expect(keys(params({ spindleRpm: 8000 }))).not.toContain("spindleOff");
	});

	it("unhomed axes and a non-CNC machine are warnings", () => {
		expect(checkSurfacing(params(), { unhomed: ["X", "Z"] }).find((c) => c.key === "unhomed")).toMatchObject({ severity: "warning", vars: { axes: "X, Z" } });
		expect(sev(params(), "notCnc", { machineMode: "FFF" })).toBe("warning");
		expect(keys(params(), { machineMode: "CNC" })).not.toContain("notCnc");
		expect(keys(params(), { machineMode: "cnc" })).not.toContain("notCnc");
	});
});

describe("SurfacingWidget shows why Run is disabled", () => {
	beforeEach(() => setConnected(true));
	const widget = (over: Partial<Extract<Widget, { type: "surfacing" }>> = {}) => ({ ...(createDefaultWidget("surfacing") as Extract<Widget, { type: "surfacing" }>), ...over });
	const model = (state: Record<string, unknown>, axes: Array<Record<string, unknown>> = []) => setModel({ state: { status: "idle", machineMode: "CNC", ...state }, move: { axes }, spindles: [] });

	it("lists a warning for the default (spindle off) setup and keeps Run enabled", async () => {
		model({}, [{ letter: "X", homed: true, min: 0, max: 400 }, { letter: "Y", homed: true, min: 0, max: 400 }, { letter: "Z", homed: true, min: 0, max: 100 }]);
		const w = mountInDwc(SurfacingWidget, { props: { widget: widget() } });
		await flushPromises();
		expect(w.find(".srf-checks").text()).toContain("plugins.flexibleLayouts.surfacing.check.spindleOff");
		expect(w.find("button.v-btn.v-btn--block").attributes("disabled")).toBeUndefined();
	});

	it("a busy machine disables Run and says so", async () => {
		model({ status: "processing" });
		const w = mountInDwc(SurfacingWidget, { props: { widget: widget({ spindleRpm: 8000 }) } });
		await flushPromises();
		expect(w.find(".srf-checks").text()).toContain("plugins.flexibleLayouts.surfacing.check.machineBusy");
		expect(w.find("button.v-btn.v-btn--block").attributes("disabled")).toBeDefined();
	});

	it("an area bigger than the machine blocks Run", async () => {
		model({}, [{ letter: "X", homed: true, min: 0, max: 100 }, { letter: "Y", homed: true, min: 0, max: 100 }]);
		const w = mountInDwc(SurfacingWidget, { props: { widget: widget({ width: 500, spindleRpm: 8000 }) } });
		await flushPromises();
		expect(w.find(".srf-checks").text()).toContain("plugins.flexibleLayouts.surfacing.check.exceedsTravel");
		expect(w.find("button.v-btn.v-btn--block").attributes("disabled")).toBeDefined();
	});
});
