import { afterEach, describe, expect, it, vi } from "vitest";

import { applyFontOverride, clearFontOverride, fontStack } from "../model/fontOverride";
import { applyTheme } from "../model/theme";
import { useLayoutStore } from "../model/store";

vi.mock("@/plugins", async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	registerTheme: vi.fn(),
	unregisterTheme: vi.fn(),
}));

const variable = (name: string): string => document.documentElement.style.getPropertyValue(name);

afterEach(() => {
	clearFontOverride();
	document.documentElement.removeAttribute("style");
	const theme = useLayoutStore().document.value.theme;
	delete theme.fontFamily;
	delete theme.monoFontFamily;
});

describe("font override", () => {
	it("quotes a family name, leaves generic keywords bare and keeps a fallback", () => {
		expect(fontStack("Segoe UI", "sans-serif")).toBe("\"Segoe UI\", sans-serif");
		expect(fontStack("system-ui", "sans-serif")).toBe("system-ui, sans-serif");
		expect(fontStack("Inter, 'Fira Sans', serif", "x")).toBe("\"Inter\", 'Fira Sans', serif, x");
	});

	it("is no override for nothing, or for text that is not a font list", () => {
		expect(fontStack(undefined, "x")).toBeNull();
		expect(fontStack("   ", "x")).toBeNull();
		expect(fontStack("a; } body { display: none", "x")).toBeNull();
	});

	it("sets the variables Vuetify draws all text from", () => {
		applyFontOverride({ fontFamily: "Verdana", monoFontFamily: "Consolas" });
		expect(variable("--v-font-body")).toBe("\"Verdana\", Roboto, sans-serif");
		expect(variable("--v-font-heading")).toBe(variable("--v-font-body"));
		expect(variable("--fl-font-mono")).toContain("\"Consolas\"");
	});

	it("removes only what it set", () => {
		document.documentElement.style.setProperty("--v-font-body", "someone-else");
		applyFontOverride({});
		expect(variable("--v-font-body")).toBe("someone-else");
		applyFontOverride({ fontFamily: "Arial" });
		applyFontOverride({});
		expect(variable("--v-font-body")).toBe("");
	});

	it("applies from the layout document even with the custom theme off", () => {
		const theme = useLayoutStore().document.value.theme;
		theme.enabled = false;
		theme.fontFamily = "Georgia";
		applyTheme();
		expect(variable("--v-font-body")).toContain("\"Georgia\"");
	});
});
