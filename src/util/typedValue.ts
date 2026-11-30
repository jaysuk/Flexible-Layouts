/**
 * Make text a person typed safe to drop into a command as a VALUE, for a level that may not type G-code (`can("rawCode")` is false).
 *
 * The input widget substitutes what is typed into an admin-written template (`M117 "{value}"`, `set global.x="..."`). Left alone, a value
 * like `x"` + a newline + `M30 "0:/sys/config.g"` closes the quote and starts a second command, which makes the box a free-form console.
 * So: control characters (the newline above, a tab, NUL) become spaces, and a double quote is doubled - RRF's own way of writing a quote
 * inside a quoted string - so it can never end the string it sits in. The text is otherwise left exactly as typed.
 */
export function neutraliseTypedValue(text: string): string {
	// eslint-disable-next-line no-control-regex
	return text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/"/g, "\"\"");
}
