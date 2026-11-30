import { flushPromises } from "@vue/test-utils";
import { mountInDwc } from "dwc-plugin-test-kit";
import { ref } from "vue";
import { describe, expect, it, vi } from "vitest";

import { createDefaultWidget } from "../src/model/document";
import type { Widget } from "../src/model/document";

// The sampler is the app-lifetime background collector; a chart only READS its buffers, so the buffers are supplied directly here.
const samples = vi.hoisted(() => ({ byPath: {} as Record<string, Array<{ t: number; v: number }>> }));
vi.mock("../src/model/chartSampler", () => ({
	chartVersion: ref(0),
	getChartSamples: (path: string) => samples.byPath[path] ?? [],
}));

import ChartWidget from "../src/widgets/ChartWidget.vue";

type Chart = Extract<Widget, { type: "chart" }>;
const chart = (over: Partial<Chart> = {}): Chart => ({ ...(createDefaultWidget("chart") as Chart), windowSeconds: 100, ...over });
const now = Date.now();
const feed = (path: string, values: Array<number>): void => {
	// spread over the last 50 s of a 100 s window
	samples.byPath[path] = values.map((v, i) => ({ t: now - 50_000 + (i / Math.max(1, values.length - 1)) * 50_000, v }));
};
const mount = async (widget: Chart) => {
	const w = mountInDwc(ChartWidget, { props: { widget } });
	await flushPromises();
	return w;
};
const pointsOf = (w: Awaited<ReturnType<typeof mount>>, i: number): Array<[number, number]> =>
	w.findAll("polyline")[i].attributes("points")!.split(" ").map((p) => p.split(",").map(Number) as [number, number]);

describe("chart widget: vertical grid lines", () => {
	it("draws a dotted vertical line at each inner time label, like DWC's own temperature chart", async () => {
		feed("heat.heaters[1].current", [20, 100, 200]);
		const w = await mount(chart());
		const vertical = w.findAll("line.grid-v");
		expect(vertical).toHaveLength(2); // 4 labels: the two ends are the plot's own edges
		expect(vertical.map((l) => Math.round(Number(l.attributes("x1"))))).toEqual([333, 667]);
		expect(w.findAll("line.grid:not(.grid-v)").length).toBe(5); // the horizontal ones are unchanged
	});
});

describe("chart widget: a second Y axis with its own scale", () => {
	const dual = (over: Partial<Chart> = {}) => chart({
		series: [
			{ omPath: "heat.heaters[1].current", label: "Temp", color: "error" },
			{ omPath: "heat.heaters[1].avgPwm", label: "Power", color: "primary", axis: "right" },
		],
		...over,
	});

	it("has no right axis until a series asks for it - an existing chart is unchanged", async () => {
		feed("heat.heaters[1].current", [20, 200]);
		const w = await mount(chart());
		expect(w.find(".y-axis-right").exists()).toBe(false);
		expect(w.find(".x-axis-has-right").exists()).toBe(false);
	});

	it("scales each side from its own data: 0-250 degrees on the left, 0-1 power on the right, both spanning the full height", async () => {
		feed("heat.heaters[1].current", [0, 250]);
		feed("heat.heaters[1].avgPwm", [0, 1]);
		const w = await mount(dual({ min: 0, max: 250, rightMin: 0, rightMax: 1 }));
		expect(w.find(".y-axis-right").exists()).toBe(true);
		expect(w.findAll(".y-axis-values")[0].text()).toContain("250");
		expect(w.find(".y-axis-right").text()).toContain("1.0");
		const temp = pointsOf(w, 0), power = pointsOf(w, 1);
		expect(temp[0][1]).toBe(300);  // 0 degrees at the bottom
		expect(temp[1][1]).toBe(0);    // 250 degrees at the top
		expect(power[0][1]).toBe(300); // 0 % at the bottom
		expect(power[1][1]).toBe(0);   // 100 % at the top, although its number (1) is nowhere near 250
	});

	it("auto-scales each side separately, so a small series is not flattened by a large one", async () => {
		feed("heat.heaters[1].current", [20, 220]);
		feed("heat.heaters[1].avgPwm", [0.2, 0.4]);
		const w = await mount(dual());
		const power = pointsOf(w, 1);
		// auto range is data +/- 10 %: 0.18..0.42, so 0.2 and 0.4 sit well inside the plot instead of on one flat line near the bottom
		expect(power[0][1]).toBeLessThan(300);
		expect(power[1][1]).toBeGreaterThan(0);
		expect(power[0][1] - power[1][1]).toBeGreaterThan(150);
	});

	it("tick labels take the colour of the single series on that side, and the right title shows", async () => {
		feed("heat.heaters[1].current", [20, 200]);
		feed("heat.heaters[1].avgPwm", [0, 1]);
		const w = await mount(dual({ rightLabel: "Power" }));
		expect(w.find(".y-axis-right").attributes("style") ?? "").toContain("color");
		expect(w.find(".y-axis-title-right").text()).toBe("Power");
		expect(w.find(".x-axis-has-right").exists()).toBe(true);
	});

	it("the legend still lists every series with its latest value", async () => {
		feed("heat.heaters[1].current", [20, 200]);
		feed("heat.heaters[1].avgPwm", [0, 0.5]);
		const w = await mount(dual());
		expect(w.text()).toContain("Temp");
		expect(w.text()).toContain("200.0");
		expect(w.text()).toContain("0.5");
	});
});
