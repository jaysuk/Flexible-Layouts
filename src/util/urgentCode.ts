/**
 * Codes the firmware runs AHEAD of a blocked channel (RRF 3.7.1: `RegularGCodeInput::CheckForUrgentCommand` in GCodeInput.cpp):
 * M112 (emergency stop), M108 (cancel a wait for temperatures), M24 (release a feed hold), M25.1 (feed hold) and M25.1 S1 (stop and abort).
 * M122 is urgent too but has no business on a button.
 *
 * Why a button cares: a feed hold that stops a move DWC sent leaves DWC's own (HTTP) channel stuck on that move, and DWC's
 * `uiFrozen` then disables every button, including the one that would release the hold. DWC's own `CodeButton` has an `urgent`
 * prop for this (disabled only when disconnected); a user-made command button needs the same.
 *
 * The scanner only sees a code at the START of a line and only these exact spellings, so this matches the whole code (one line,
 * optionally followed by a `;` comment) and nothing that merely contains one: `M24 P0` is not urgent, `G1 X1 M24` is not.
 */
const URGENT = /^\s*M(?:112|108|24|25\.1(?:\s+S1)?)\s*(?:;.*)?$/i;

export function isUrgentCode(code?: string): boolean {
	return !!code && URGENT.test(code);
}

/** The slice of DWC's UI store this needs. `uiDisconnected` only exists from DWC 3.7.1; before it `uiFrozen` was the only flag. */
export interface FrozenFlags {
	uiFrozen: boolean;
	uiDisconnected?: boolean;
}

/** Is a button for `code` out of reach? An urgent code is disabled only without a connection (where DWC 3.7.1 makes the distinction). */
export function isFrozenFor(code: string | undefined, ui: FrozenFlags): boolean {
	return isUrgentCode(code) && ui.uiDisconnected !== undefined ? ui.uiDisconnected : ui.uiFrozen;
}
