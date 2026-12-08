/**
 * Global font override (`document.theme.fontFamily` / `monoFontFamily`), applied whether or not the colour theme
 * is on.
 *
 * Vuetify 4 draws every piece of text from two CSS variables, `--v-font-body` and `--v-font-heading`, so setting them
 * on <html> changes DWC and every plugin at once without a single selector of our own. The monospace choice is
 * `--fl-font-mono`, which this plugin's code editor and read-outs use; DWC's Monaco editor is left alone because it
 * measures its own font and mis-places the cursor if CSS changes it underneath.
 *
 * `style.setProperty` (not a <style> block) so a value from an imported layout file can never become a CSS rule.
 */

/** Offered in the pickers; anything else installed on the viewing device can be typed in. */
export const FONT_CHOICES = [
	"system-ui", "sans-serif", "serif", "monospace", "Roboto", "Arial", "Verdana", "Tahoma", "Segoe UI", "Georgia",
	"Atkinson Hyperlegible", "OpenDyslexic",
];
export const MONO_FONT_CHOICES = [
	"monospace", "ui-monospace", "Cascadia Code", "Consolas", "Courier New", "Menlo", "DejaVu Sans Mono", "JetBrains Mono", "Fira Code",
];

/** CSS keywords that stop being keywords if quoted. */
const GENERIC = new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-monospace", "ui-serif", "ui-sans-serif", "ui-rounded"]);

const BODY_FALLBACK = "Roboto, sans-serif";
const MONO_FALLBACK = "ui-monospace, Menlo, Consolas, monospace";

/** The CSS font stack for what the user chose, or null for "no override". A name that is missing on a device falls back. */
export function fontStack(value: string | null | undefined, fallback: string): string | null {
	const text = typeof value === "string" ? value.trim() : "";
	if (text === "" || text.length > 200 || /[;{}<>]/.test(text)) { return null; }
	const names = text.split(",").map((part) => part.trim()).filter(Boolean).map((name) =>
		GENERIC.has(name.toLowerCase()) || /^["'].*["']$/.test(name) ? name : `"${name.replace(/["\\]/g, "")}"`);
	return names.length === 0 ? null : `${names.join(", ")}, ${fallback}`;
}

// Only what this module set is ever removed: a variable set by DWC or another plugin is not ours to clear.
const applied = new Set<string>();

function setVariable(name: string, value: string | null): void {
	const style = document.documentElement.style;
	if (value !== null) {
		style.setProperty(name, value);
		applied.add(name);
	} else if (applied.delete(name)) {
		style.removeProperty(name);
	}
}

export function applyFontOverride(theme: { fontFamily?: string; monoFontFamily?: string }): void {
	const body = fontStack(theme.fontFamily, BODY_FALLBACK);
	setVariable("--v-font-body", body);
	setVariable("--v-font-heading", body);
	setVariable("--fl-font-mono", fontStack(theme.monoFontFamily, MONO_FALLBACK));
}

export function clearFontOverride(): void {
	applyFontOverride({});
}
