import { mountInDwc, sentCodes, setConnected } from "dwc-plugin-test-kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createDefaultWidget, type Widget } from "../model/document";
import CommandButtonWidget from "../widgets/CommandButtonWidget.vue";

type Button = Extract<Widget, { type: "codeButton" }>;

function mount(extra: Partial<Button> = {}, disabled = false) {
	const widget = { ...(createDefaultWidget("codeButton") as Button), code: "M290 Z0.02", repeatPerSec: 2, ...extra };
	const w = mountInDwc(CommandButtonWidget, { props: { widget, disabled } });
	const button = w.find("button");
	// happy-dom has no layout; give the button a box so the slide-off check has something to measure
	button.element.getBoundingClientRect = () => ({ left: 0, right: 100, top: 0, bottom: 40 }) as DOMRect;
	const pointer = (type: string, x = 10) => button.element.dispatchEvent(new PointerEvent(type, { button: 0, clientX: x, clientY: 10, bubbles: true }));
	const release = () => { pointer("pointerup"); button.element.dispatchEvent(new MouseEvent("click", { detail: 1, bubbles: true })); };
	return { w, pointer, release };
}

describe("hold to repeat", () => {
	let start = 0;
	const sent = () => sentCodes().length - start;

	beforeEach(() => { vi.useFakeTimers(); setConnected(true); start = sentCodes().length; });
	afterEach(() => { vi.useRealTimers(); });

	it("sends once for a tap", async () => {
		const { pointer, release } = mount();
		pointer("pointerdown");
		await vi.advanceTimersByTimeAsync(200);
		release();
		await vi.advanceTimersByTimeAsync(2000);
		expect(sent()).toBe(1);
	});

	it("repeats while held, without an extra send on release", async () => {
		const { pointer, release } = mount();
		pointer("pointerdown");
		await vi.advanceTimersByTimeAsync(1600); // fires at 500, 1000 and 1500 ms
		expect(sent()).toBe(3);
		release();
		await vi.advanceTimersByTimeAsync(2000);
		expect(sent()).toBe(3);
	});

	it("stops when the finger slides off", async () => {
		const { pointer } = mount();
		pointer("pointerdown");
		await vi.advanceTimersByTimeAsync(600);
		pointer("pointermove", 200);
		await vi.advanceTimersByTimeAsync(2000);
		expect(sent()).toBe(1);
	});

	it("stops when the button locks or the connection drops", async () => {
		const locked = mount();
		locked.pointer("pointerdown");
		await vi.advanceTimersByTimeAsync(600);
		await locked.w.setProps({ disabled: true });
		await vi.advanceTimersByTimeAsync(2000);
		expect(sent()).toBe(1);

		const offline = mount();
		offline.pointer("pointerdown");
		setConnected(false);
		await vi.advanceTimersByTimeAsync(2000);
		expect(sent()).toBe(1);
	});

	it("never repeats a button that asks for confirmation, or one with repeat off", async () => {
		for (const extra of [{ confirm: true }, { repeatPerSec: undefined }]) {
			const { pointer } = mount(extra);
			pointer("pointerdown");
			await vi.advanceTimersByTimeAsync(2000);
		}
		expect(sent()).toBe(0);
	});
});
