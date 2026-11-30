import { describe, expect, it } from "vitest";

import { MAINTENANCE_MACROS, seedMaintenanceState } from "../src/model/maintenance/macros";
import { generateCustomFlushMacro, generateCustomMacro, type RulesMacroInput } from "../src/model/maintenance/rulesMacro";
import { TLS_ENABLE_INTERFACE_MACRO } from "../src/model/tlsSetup/interfaceMacro";
import { generateUnattendedScript } from "../src/model/configBackup/unattendedScript";
import { generateSurfacingGCode } from "../src/util/surfacing";
import { spaceIndent } from "../src/util/macroText";
import { XYZ_PROBE_MACROS } from "../src/util/xyzProbe";

// Every macro and G-code file this plugin writes to the machine is indented with SPACES. RRF reads either, but a tab is invisible in most
// editors, gets mangled by copy/paste into the console, and mixing the two in one file is what produces "wrong indentation" errors when a user
// edits a generated macro by hand. The source files themselves are tab-indented, so a template literal that is indented to match the code around
// it carries tabs into the output; `spaceIndent` (util/macroText.ts) is what every generator runs its text through.

const noTabs = (what: string, text: string): void => {
	const at = text.split("\n").findIndex((l) => l.includes("\t"));
	expect(at, `${what}: line ${at + 1} contains a tab: ${JSON.stringify(text.split("\n")[at] ?? "")}`).toBe(-1);
};

describe("spaceIndent", () => {
	it("turns each leading tab into two spaces and leaves the rest of a line alone", () => {
		expect(spaceIndent("if a\n\tset x = 1\n\t\tM99\n")).toBe("if a\n  set x = 1\n    M99\n");
		expect(spaceIndent("echo \"a\tb\"\n \tx")).toBe("echo \"a\tb\"\n   x");
	});
	it("keeps CRLF line endings", () => {
		expect(spaceIndent("a\r\n\tb\r\n")).toBe("a\r\n  b\r\n");
	});
});

describe("generated machine files use spaces, not tabs", () => {
	it("the maintenance macros (daemon, flush)", () => {
		for (const [name, text] of Object.entries(MAINTENANCE_MACROS)) noTabs(name, text);
	});

	it("the seeded maintenance state file", async () => {
		const uploaded: Array<string> = [];
		const io = {
			upload: async (_path: string, blob: Blob) => { uploaded.push(await blob.text()); },
			sendCode: async () => "",
		};
		await seedMaintenanceState(io as never, 0, 10, { axisMm: [1, 2], fanSec: [3], heaterSec: [4], heaterFullSec: [5] }, true, { axes: true, fans: true, heaters: true });
		expect(uploaded.length).toBeGreaterThan(0);
		for (const text of uploaded) noTabs("maintenance-state", text);
	});

	it("the rule and custom-counter macros", () => {
		const input: RulesMacroInput = {
			customCounters: [{ id: "c1", title: "Rinses", conditions: ["state.status == \"processing\"", "state.currentTool == 1"] }],
			rules: [{
				rule: { id: "a1", label: "Grease", counter: "spindleSeconds", intervalValue: 100, enabled: true, action: 'M291 P"Grease" S1' } as never,
				baseline: 5,
			}],
		};
		noTabs("custom", generateCustomMacro(input));
		noTabs("custom-flush", generateCustomFlushMacro(input));
	});

	it("the TLS interface macro", () => noTabs("tls", TLS_ENABLE_INTERFACE_MACRO));

	it("the XYZ probe macros", () => {
		for (const [name, text] of Object.entries(XYZ_PROBE_MACROS)) noTabs(name, text);
	});

	it("the unattended backup script", () => {
		for (const flavour of ["standalone", "sbc"] as const) noTabs(`backup script (${flavour})`, generateUnattendedScript({ host: "duet3.local", flavour }));
	});

	it("a surfacing program", () => {
		const out = generateSurfacingGCode({
			width: 40, height: 30, toolDiameter: 6, stepoverPercent: 40, totalDepth: 0.4, depthPerPass: 0.2, clearance: 5, feed: 800,
			direction: "x", spindleRpm: 10000, spindleDwellSeconds: 2,
		});
		noTabs("surfacing", out.gcode);
	});
});
