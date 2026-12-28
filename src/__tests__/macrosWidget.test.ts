import { flushPromises } from "@vue/test-utils";
import { mountInDwc, sentCodes, setConnected } from "dwc-plugin-test-kit";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createDefaultWidget, type Widget } from "../model/document";
import MacrosWidget from "../widgets/MacrosWidget.vue";

const listings: Record<string, Array<{ name: string; isDirectory: boolean }>> = {
	"0:/macros": [{ name: "Filament", isDirectory: true }, { name: "Bob's preheat", isDirectory: false }],
	"0:/macros/Filament": [{ name: "Load.g", isDirectory: false }],
};

vi.mock("@/stores/machine", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/stores/machine")>();
	return {
		...actual,
		useMachineStore: () => {
			const store = actual.useMachineStore();
			return Object.assign(store, { getFileList: async (dir: string) => listings[dir] ?? [] });
		},
	};
});

type Macros = Extract<Widget, { type: "macros" }>;

async function mount(extra: Partial<Macros> = {}) {
	const widget = { ...(createDefaultWidget("macros") as Macros), ...extra };
	const w = mountInDwc(MacrosWidget, { props: { widget, attach: true } });
	await flushPromises();
	return w;
}

describe("MacrosWidget", () => {
	beforeEach(() => { setConnected(true); });

	it("browses into a sub-folder and back, running from the folder shown", async () => {
		const w = await mount();
		expect(w.find(".mc-up").exists()).toBe(false);

		await w.find(".mc-dir").trigger("click");
		await flushPromises();
		expect(w.findAll(".mc-file").map((b) => b.text())).toEqual(["Load"]);

		await w.find(".mc-file").trigger("click");
		expect(sentCodes()).toContain('M98 P"0:/macros/Filament/Load.g"');

		await w.find(".mc-up").trigger("click");
		await flushPromises();
		expect(w.find(".mc-dir").text()).toBe("Filament");
		expect(w.find(".mc-up").exists()).toBe(false);
	});

	it("doubles an apostrophe in the macro name", async () => {
		const w = await mount();
		await w.find(".mc-file").trigger("click");
		expect(sentCodes()).toContain("M98 P\"0:/macros/Bob''s preheat\"");
	});

	it("sends nothing until the confirm dialog is accepted", async () => {
		const w = await mount({ confirm: true });
		const before = sentCodes().length;

		await w.find(".mc-file").trigger("click");
		await flushPromises();
		expect(sentCodes()).toHaveLength(before);
		expect(w.find(".mc-pending").text()).toBe("0:/macros/Bob's preheat");

		await w.find(".mc-cancel").trigger("click");
		expect(sentCodes()).toHaveLength(before);

		await w.find(".mc-file").trigger("click");
		await flushPromises();
		await w.find(".mc-ok").trigger("click");
		expect(sentCodes()).toHaveLength(before + 1);
	});
});
