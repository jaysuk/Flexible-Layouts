import { flushPromises } from "@vue/test-utils";
import { lastCode, mountInDwc, sentCodes, setConnected, setModel } from "dwc-plugin-test-kit";
import { beforeEach, describe, expect, it } from "vitest";

import { createDefaultWidget } from "../src/model/document";
import type { Widget } from "../src/model/document";
import JogWidget from "../src/widgets/JogWidget.vue";

type Jog = Extract<Widget, { type: "jog" }>;
const pad = (over: Partial<Jog> = {}): Jog => ({ ...(createDefaultWidget("jog") as Jog), layout: "pad", showFeedrate: false, ...over });
const mount = async (widget: Jog, props: Record<string, unknown> = {}) => {
	const w = mountInDwc(JogWidget, { props: { widget, ...props } });
	await flushPromises();
	return w;
};
const byLabel = (w: Awaited<ReturnType<typeof mount>>, label: string) => w.findAll(".jog-pad-btn").find((b) => b.attributes("aria-label") === label)!;

beforeEach(() => setConnected(true));

describe("jog widget: button pad layout", () => {
	it("is opt-in: a widget with no layout (or rings) still draws the rings", async () => {
		const w = await mount({ ...(createDefaultWidget("jog") as Jog) });
		expect(w.find(".jog-pad").exists()).toBe(false);
		expect(w.findAll(".jog-sector").length).toBeGreaterThan(0);
	});

	it("draws an XY cross, a Z column, the home buttons and one step selector - and no rings", async () => {
		const w = await mount(pad());
		expect(w.find(".jog-svg").exists()).toBe(false);
		const arrows = w.findAll(".jog-pad-btn:not(.jog-pad-home)");
		expect(arrows).toHaveLength(6);
		expect(w.findAll(".jog-pad-home")).toHaveLength(5); // XY, Z, ALL, X, Y
		expect(w.findAll(".jog-padstep").map((b) => b.text())).toEqual(["0.1", "1", "10", "25", "50", "100"]);
		expect(w.findAll(".jog-padstep.jog-padstep-on").map((b) => b.text())).toEqual(["1"]);
		expect(w.text()).toContain("plugins.flexibleLayouts.jog.padAll");
	});

	it("the selected distance is what every arrow moves, XY and Z alike", async () => {
		const w = await mount(pad());
		await w.findAll(".jog-padstep")[2].trigger("click"); // 10
		await byLabel(w, "X+10 mm").trigger("click");
		expect(lastCode()).toBe("M120\nG91\nG1 X10 F3000\nM121");
		await byLabel(w, "Y-10 mm").trigger("click");
		expect(lastCode()).toBe("M120\nG91\nG1 Y-10 F3000\nM121");
		await byLabel(w, "Z+10 mm").trigger("click");
		expect(lastCode()).toBe("M120\nG91\nG1 Z10 F600\nM121");
		await byLabel(w, "Z-10 mm").trigger("click");
		expect(lastCode()).toBe("M120\nG91\nG1 Z-10 F600\nM121");
		await w.findAll(".jog-padstep")[0].trigger("click"); // 0.1
		await byLabel(w, "X-0.1 mm").trigger("click");
		expect(lastCode()).toBe("M120\nG91\nG1 X-0.1 F3000\nM121");
	});

	it("an inverted axis swaps its arrows, and the labels say what will happen", async () => {
		const w = await mount(pad({ invertX: true, invertZ: true }));
		const up = w.findAll(".jog-pad-btn").find((b) => b.attributes("aria-label") === "Z-1 mm")!; // the Z-up button now moves -Z
		expect(up.attributes("style")).toContain("grid-row: 1");
		await up.trigger("click");
		expect(lastCode()).toBe("M120\nG91\nG1 Z-1 F600\nM121");
		await byLabel(w, "X-1 mm").trigger("click"); // the right arrow
		expect(lastCode()).toBe("M120\nG91\nG1 X-1 F3000\nM121");
	});

	it("the home buttons: centre of the cross homes X and Y, the Z centre Z, and ALL / X / Y as labelled", async () => {
		const w = await mount(pad());
		const homes = w.findAll(".jog-pad-home");
		const code = async (label: string) => { await homes.find((b) => b.attributes("aria-label") === label)!.trigger("click"); return lastCode(); };
		expect(await code("plugins.flexibleLayouts.jog.home XY")).toBe("G28 X Y");
		expect(await code("plugins.flexibleLayouts.jog.homeZ")).toBe("G28 Z");
		expect(await code("plugins.flexibleLayouts.jog.home X")).toBe("G28 X");
		expect(await code("plugins.flexibleLayouts.jog.home Y")).toBe("G28 Y");
		expect(await code("plugins.flexibleLayouts.jog.homeAll")).toBe("G28");
	});

	it("showHome=false drops the home buttons, showZ=false drops the Z column", async () => {
		const w = await mount(pad({ showHome: false, showZ: false }));
		expect(w.findAll(".jog-pad-home")).toHaveLength(0);
		expect(w.findAll(".jog-pad-btn")).toHaveLength(4);
	});

	it("custom step list, and a disabled pad sends nothing", async () => {
		const w = await mount(pad({ padSteps: [0.5, 5] }), { disabled: true });
		expect(w.findAll(".jog-padstep").map((b) => b.text())).toEqual(["0.5", "5"]);
		for (const b of w.findAll(".jog-pad-btn")) { expect(b.attributes("disabled")).toBeDefined(); }
		await byLabel(w, "X+0.5 mm").trigger("click");
		expect(sentCodes()).toEqual([]);
	});

	it("an unhomed axis the firmware refuses to move is flagged and not sent", async () => {
		setModel({
			move: { noMovesBeforeHoming: true, axes: [{ letter: "X", homed: false }, { letter: "Y", homed: true }, { letter: "Z", homed: true }] },
			state: { status: "idle" },
		});
		const w = await mount(pad());
		const blocked = w.findAll(".jog-pad-blocked");
		expect(blocked.map((b) => b.attributes("aria-label")?.slice(0, 2))).toEqual(["X-", "X+"]);
		await blocked[0].trigger("click");
		expect(sentCodes()).toEqual([]);
	});
});
