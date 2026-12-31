/**
 * Press-and-hold repeat for a button that sends G-code. A tap stays an ordinary click; holding for
 * `HOLD_DELAY_MS` fires, then repeats at `perSecond()`. Each step waits for the one before it to finish, so
 * releasing never leaves a queue of moves behind.
 */
import { onBeforeUnmount, onDeactivated } from "vue";

export const HOLD_DELAY_MS = 500;

export interface HoldRepeatOptions {
	/** Repeats per second; 0 or less turns holding off. */
	perSecond: () => number;
	/** Checked before every step, so a lock or a lost connection ends the run. */
	canFire: () => boolean;
	/** Send one step. Resolve false to stop repeating (the step failed). */
	fire: () => Promise<boolean>;
}

export function useHoldRepeat(options: HoldRepeatOptions) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	// Identifies the current press: a step still waiting for its reply must not schedule more once it ends.
	let press = 0;
	let repeated = false;

	function stop(): void {
		press++;
		if (timer !== undefined) clearTimeout(timer);
		timer = undefined;
		window.removeEventListener("blur", stop);
	}

	async function step(id: number): Promise<void> {
		if (id !== press) return;
		const rate = options.perSecond();
		if (rate <= 0 || !options.canFire()) return stop();
		repeated = true;
		const started = Date.now();
		if (!await options.fire()) return stop();
		if (id !== press) return;
		timer = setTimeout(() => void step(id), Math.max(0, 1000 / rate - (Date.now() - started)));
	}

	function pointerdown(e: PointerEvent): void {
		stop();
		repeated = false;
		if (e.button !== 0 || options.perSecond() <= 0 || !options.canFire()) return;
		const id = press;
		window.addEventListener("blur", stop);
		timer = setTimeout(() => void step(id), HOLD_DELAY_MS);
	}

	// A touch is captured by the element it started on, so sliding off raises no pointerleave
	function pointermove(e: PointerEvent): void {
		if (timer === undefined) return;
		const r = (e.currentTarget as Element).getBoundingClientRect();
		if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) stop();
	}

	/** True when this click is only the release of a hold that already fired, and must be ignored. */
	function swallowClick(e?: Event): boolean {
		// detail 0 is a keyboard or scripted click, which never ends a hold
		if (!repeated || (e as MouseEvent | undefined)?.detail === 0) return false;
		repeated = false;
		return true;
	}

	/** A long press on a touchscreen would otherwise open the context menu. */
	function contextmenu(e: Event): void {
		if (options.perSecond() > 0) e.preventDefault();
	}

	onBeforeUnmount(stop);
	onDeactivated(stop);

	return {
		handlers: { pointerdown, pointermove, pointerup: stop, pointercancel: stop, pointerleave: stop, contextmenu },
		swallowClick,
	};
}
