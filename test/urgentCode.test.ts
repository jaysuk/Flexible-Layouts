import { describe, expect, it, vi } from "vitest";
import { mountInDwc } from "dwc-plugin-test-kit";

import { createDefaultWidget } from "../src/model/document";
import type { Widget } from "../src/model/document";
import { isFrozenFor, isUrgentCode } from "../src/util/urgentCode";
import CommandButtonWidget from "../src/widgets/CommandButtonWidget.vue";

// RRF 3.7.1 feed hold: a hold that stops a move DWC sent leaves DWC's own channel stuck, DWC's `uiFrozen` goes true and every button is
// disabled - except DWC's own `urgent` ones (M24, M25.1, M25.1 S1, M112). A user-made command button must stay reachable the same way.

// `uiFrozen` true and `uiDisconnected` false: the state a feed hold on a DWC-sent move produces on DWC 3.7.1.
const ui = vi.hoisted(() => ({ disconnected: false as boolean | undefined }));
vi.mock("@/stores/ui", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/stores/ui")>();
	return {
		...actual,
		useUiStore: () => ({
			...actual.useUiStore(),
			get uiFrozen() { return true; },
			get uiDisconnected() { return ui.disconnected; },
		}),
	};
});

describe("isUrgentCode: the codes RegularGCodeInput::CheckForUrgentCommand handles ahead of a blocked channel", () => {
	it("takes the exact spellings, with a trailing comment or odd spacing and case", () => {
		for (const code of ["M24", "m24", "M25.1", "M25.1 S1", " M25.1   S1 ", "M112", "M108", "M24 ; resume", "M25.1;hold"]) {
			expect(isUrgentCode(code), code).toBe(true);
		}
	});

	it("rejects everything the scanner would not recognise", () => {
		for (const code of ["", undefined, "M25", "M25.2", "M24 P0", "M25.1 S2", "M25.1 S10", "M240", "G1 X1 M24", "M24\nG1 X1", "M25.1 S1 P2", "M1120", "M11", "T0"]) {
			expect(isUrgentCode(code as string | undefined), String(code)).toBe(false);
		}
	});
});

describe("isFrozenFor", () => {
	it("an urgent code is out of reach only without a connection, where DWC makes the distinction", () => {
		expect(isFrozenFor("M24", { uiFrozen: true, uiDisconnected: false })).toBe(false);
		expect(isFrozenFor("M24", { uiFrozen: true, uiDisconnected: true })).toBe(true);
		expect(isFrozenFor("G28", { uiFrozen: true, uiDisconnected: false })).toBe(true);
		expect(isFrozenFor("G28", { uiFrozen: false, uiDisconnected: false })).toBe(false);
	});

	it("on a DWC without uiDisconnected (3.7.0 and earlier) everything follows uiFrozen, as before", () => {
		expect(isFrozenFor("M24", { uiFrozen: true })).toBe(true);
		expect(isFrozenFor("M24", { uiFrozen: false })).toBe(false);
	});
});

function button(code: string): Extract<Widget, { type: "codeButton" }> {
	const w = createDefaultWidget("codeButton") as Extract<Widget, { type: "codeButton" }>;
	w.label = "Go";
	w.code = code;
	return w;
}

describe("CommandButtonWidget while a feed hold has frozen DWC's channel", () => {
	it("M24 and M25.1 stay enabled, an ordinary code is disabled", () => {
		ui.disconnected = false;
		const resume = mountInDwc(CommandButtonWidget, { props: { widget: button("M24") } });
		expect(resume.find("button").attributes("disabled")).toBeUndefined();
		const hold = mountInDwc(CommandButtonWidget, { props: { widget: button("M25.1") } });
		expect(hold.find("button").attributes("disabled")).toBeUndefined();
		const home = mountInDwc(CommandButtonWidget, { props: { widget: button("G28") } });
		expect(home.find("button").attributes("disabled")).toBeDefined();
	});

	it("without a connection even an urgent code is disabled", () => {
		ui.disconnected = true;
		const resume = mountInDwc(CommandButtonWidget, { props: { widget: button("M24") } });
		expect(resume.find("button").attributes("disabled")).toBeDefined();
	});
});
