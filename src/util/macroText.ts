/**
 * Indentation of the macro and G-code files this plugin writes to the machine: spaces, never tabs.
 *
 * RRF accepts either, and only the amount of leading whitespace matters to its meta-commands, but a tab is invisible in most editors, gets
 * eaten or widened by copy/paste into the console, and a hand edit that mixes the two in one file is how "wrong indentation" errors happen.
 * The plugin's own source is tab-indented, so a template literal indented to line up with the code around it would otherwise write that
 * indentation into the file. Every generator runs its text through this.
 *
 * Only LEADING whitespace is touched (a tab inside a quoted string or after a command stays as written); each leading tab becomes two spaces,
 * so nesting depth is preserved and the file stays consistent.
 */
export function spaceIndent(text: string): string {
	return text.replace(/^[ \t]+/gm, (lead) => lead.replace(/\t/g, "  "));
}
