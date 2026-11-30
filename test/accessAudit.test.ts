import { beforeEach, describe, expect, it } from "vitest";

import {
	accessLockedFor, can, fallbackRequirement, markAdmin, panelNeedsRunOnlySwap, relock, routeAllowed, routeRequirement, setAccess,
	type AccessConfig, type Capability,
} from "../src/model/access";
import { neutraliseTypedValue } from "../src/util/typedValue";
import { BUILTIN_PANELS, FREEFORM_WIDGETS } from "../src/widgets/registry";

// The access-lock AUDIT. Every widget type and stock panel FL can place, every route a user can open: what a restricted level may do with it
// is decided in model/access.ts (WIDGET_REQUIRES, PANEL_REQUIRES, ROUTE_REQUIRES) and pinned here. A widget added to the registry that is
// not classified below fails this test, so "does it write files / send G-code / change the layout?" is asked once, at the time it is added.

const cfg = (patch: Partial<AccessConfig> = {}): AccessConfig => ({
	observerEnabled: false, operatorEnabled: true, adminHash: "h", operatorHash: "", hideEmergencyStop: false, ...patch,
});
const asOperator = (patch: Partial<AccessConfig> = {}): void => { setAccess(cfg(patch)); relock(); };
const asObserver = (): void => { setAccess(cfg({ observerEnabled: true, operatorEnabled: false })); relock(); };
const asAdmin = (): void => { setAccess(cfg()); markAdmin(); };

beforeEach(() => relock());

// What each registered widget type needs beyond `interact`. `null` = nothing beyond it, and WHY is the audit's answer.
const FREEFORM: Readonly<Record<string, Capability | null>> = {
	// -- send fixed, admin-written commands: operating the machine is exactly what Operator is for
	codeButton: null, jog: null, octopusJog: null, slider: null, toggle: null, stepper: null, neopixel: null, extruder: null, fan: null,
	heater: null, spindle: null, wcs: null, wcsTable: null, probe: null, bedMesh: null, bedTram: null, xyzProbe: null, probeRoutines: null,
	surfacing: null, toolSelect: null, toolAlign: null, hotspot: null, http: null,
	// -- a typed value that goes into a template (InputWidget neutralises it unless rawCode), or a global
	input: null, globals: null,
	// -- run-only lists
	macros: null, files: null,
	// -- read-outs
	filamentMonitor: null, machineHealth: null, preflight: null, toolpath: null, console: null, value: null, dro: null, table: null,
	gaugeCluster: null, progress: null, status: null, indicators: null, chart: null, sparkline: null, clock: null, alert: null, messageBox: null,
	note: null, eventLog: null, label: null, webcam: null, thumbnail: null, web: null,
	// -- containers (each child is checked on its own)
	group: null, tabs: null,
	// -- maintenance: logging a service is operating; its set-up and rules are editConfig inside the widget
	maintenanceWidget: null,
	// -- per-device chrome
	themeToggle: null, fullscreen: null, editModeToggle: null, accessChip: null, emergencyStop: null,
	// -- needs more
	consoleInput: "rawCode", codeInput: "rawCode", uploadButton: "manageFiles", firmwareUpdate: "editConfig", profileSwitch: "editLayout",
};

const PANELS: Readonly<Record<string, Capability | null>> = {
	StatusPanel: null, ToolsPanel: null, MovementPanel: null, ExtrudePanel: null, FanPanel: null, FansPanel: null, ATXPanel: null,
	BabystepPanel: null, SpeedFactorPanel: null, ExtrusionFactorsPanel: null, SpindleSpeedPanel: null, CNCAxesPosition: null,
	JobControlPanel: null, JobInfoPanel: null, JobTimesPanel: null, JobProgress: null, JobViewPanel: null, WebcamPanel: null,
	TemperatureChart: null, JobLayerChart: null,
	// swapped for a run-only list, not locked (panelNeedsRunOnlySwap)
	MacroList: null, JobFileList: null,
	// the whole file explorer; the full console (command box on top of the log)
	FileList: "manageFiles", EventList: "rawCode",
};

describe("every widget type and stock panel is classified", () => {
	it("freeform widgets", () => {
		const types = FREEFORM_WIDGETS.map((w) => w.type);
		const missing = types.filter((t) => !(t in FREEFORM));
		expect(missing, `classify these in test/accessAudit.test.ts (and model/access.ts if they need more than interact): ${missing.join(", ")}`).toEqual([]);
		const stale = Object.keys(FREEFORM).filter((t) => !types.includes(t as never));
		expect(stale, `no longer in the registry: ${stale.join(", ")}`).toEqual([]);
	});

	it("built-in panels", () => {
		const comps = BUILTIN_PANELS.map((p) => p.component);
		expect(comps.filter((c) => !(c in PANELS)), "classify new panels here").toEqual([]);
		expect(Object.keys(PANELS).filter((c) => !comps.includes(c)), "stale entries").toEqual([]);
	});
});

describe("Operator (interact + runJobs): locked exactly where the table says", () => {
	it("freeform widgets", () => {
		asOperator();
		for (const [type, needs] of Object.entries(FREEFORM)) {
			const expected = needs !== null && !can(needs);
			expect(accessLockedFor({ type }), type).toBe(expected);
		}
		// spot checks of the interesting ones, by name
		for (const type of ["consoleInput", "codeInput", "uploadButton", "firmwareUpdate", "profileSwitch"]) expect(accessLockedFor({ type }), type).toBe(true);
		for (const type of ["jog", "macros", "files", "codeButton", "input", "emergencyStop", "fullscreen", "accessChip", "editModeToggle"]) expect(accessLockedFor({ type }), type).toBe(false);
	});

	it("built-in panels", () => {
		asOperator();
		for (const [component, needs] of Object.entries(PANELS)) {
			const expected = needs !== null && !can(needs);
			expect(accessLockedFor({ type: "builtinPanel", component }), component).toBe(expected);
		}
		expect(accessLockedFor({ type: "builtinPanel", component: "FileList" })).toBe(true);
		expect(accessLockedFor({ type: "builtinPanel", component: "EventList" })).toBe(true);
	});

	it("MacroList and JobFileList are swapped for run-only lists, not locked", () => {
		asOperator();
		for (const component of ["MacroList", "JobFileList"]) {
			expect(accessLockedFor({ type: "builtinPanel", component }), component).toBe(false);
			expect(panelNeedsRunOnlySwap(component), component).toBe(true);
		}
		expect(panelNeedsRunOnlySwap("StatusPanel")).toBe(false);
		asAdmin();
		expect(panelNeedsRunOnlySwap("MacroList")).toBe(false);
		expect(panelNeedsRunOnlySwap("JobFileList")).toBe(false);
	});

	it("an Operator the Admin allowed to type G-code gets the console and the code box, and nothing else extra", () => {
		asOperator({ operatorCodeEntry: true });
		expect(can("rawCode")).toBe(true);
		for (const type of ["consoleInput", "codeInput"]) expect(accessLockedFor({ type }), type).toBe(false);
		expect(accessLockedFor({ type: "builtinPanel", component: "EventList" })).toBe(false);
		// the flag grants typing, not files, config or layout
		for (const type of ["uploadButton", "firmwareUpdate", "profileSwitch"]) expect(accessLockedFor({ type }), type).toBe(true);
		expect(accessLockedFor({ type: "builtinPanel", component: "FileList" })).toBe(true);
		expect(can("manageFiles")).toBe(false);
	});

	it("the flag does nothing for an Observer", () => {
		setAccess(cfg({ observerEnabled: true, operatorEnabled: true, operatorCodeEntry: true, operatorHash: "o" }));
		relock();
		expect(can("rawCode")).toBe(false);
	});
});

describe("Observer and Admin", () => {
	it("an Observer is locked out of everything except the elevation, e-stop and per-device widgets", () => {
		asObserver();
		for (const type of Object.keys(FREEFORM)) {
			const exempt = ["editModeToggle", "accessChip", "emergencyStop", "fullscreen"].includes(type);
			expect(accessLockedFor({ type }), type).toBe(!exempt);
		}
		for (const component of Object.keys(PANELS)) expect(accessLockedFor({ type: "builtinPanel", component }), component).toBe(true);
	});

	it("an Admin is locked out of nothing", () => {
		asAdmin();
		for (const type of Object.keys(FREEFORM)) expect(accessLockedFor({ type }), type).toBe(false);
		for (const component of Object.keys(PANELS)) expect(accessLockedFor({ type: "builtinPanel", component }), component).toBe(false);
	});
});

describe("routes", () => {
	const CLOSED = [
		"/Explorer", "/Explorer/sys", "/Explorer/edit/0:/sys/config.g", "/explorer/macros",
		"/Files", "/Files/System", "/Files/Macros", "/Files/Filaments",
		"/Jobs", "/Jobs/0:/gcodes",
		"/Settings", "/Settings/general", "/Settings/flexibleLayouts", "/Settings/Plugins", "/Plugins",
	];
	const OPEN = ["/", "/Dashboard", "/Console", "/Macros", "/Temperatures", "/Job/Status", "/Job/Webcam", "/p/my-page", "/Maintenance", "/ExplorerOfThings", "/Jobsite"];

	it("the file browsers, Settings and the plugin manager need Admin - on DWC 3.7 the plugin manager is /Settings/Plugins, not /Plugins", () => {
		asOperator();
		for (const path of CLOSED) {
			expect(routeAllowed(path), path).toBe(false);
			expect(routeRequirement(path), path).not.toBeNull();
		}
		asObserver();
		for (const path of CLOSED) expect(routeAllowed(path), path).toBe(false);
	});

	it("the operating pages stay open to every level", () => {
		for (const level of [asOperator, asObserver, asAdmin]) {
			level();
			for (const path of OPEN) expect(routeAllowed(path), `${path} as ${level.name}`).toBe(true);
		}
	});

	it("an Admin may open every route", () => {
		asAdmin();
		for (const path of CLOSED) expect(routeAllowed(path), path).toBe(true);
	});

	it("only the stock Console fallback needs more than interact", () => {
		expect(fallbackRequirement("/Console")).toBe("rawCode");
		for (const path of ["/Dashboard", "/Macros", "/Temperatures", "/Job/Status", "/Job/Webcam"]) expect(fallbackRequirement(path), path).toBeNull();
	});
});

describe("neutraliseTypedValue", () => {
	it("cannot close a quote or start a second line", () => {
		const evil = "x\"\nM30 \"0:/sys/config.g";
		const out = neutraliseTypedValue(evil);
		expect(out).not.toMatch(/[\r\n]/);
		// every quote is doubled, so the value stays one string literal
		expect(`"${out}"`).toBe("\"x\"\" M30 \"\"0:/sys/config.g\"");
		expect(neutraliseTypedValue("a\r\nb\tc\u0000d")).toBe("a  b c d");
	});

	it("leaves ordinary text alone", () => {
		expect(neutraliseTypedValue("Benchy 0.2 (final)")).toBe("Benchy 0.2 (final)");
	});
});
