<template>
	<div class="jog-root fill-height d-flex flex-column pa-1" :class="{ 'jog-frozen': disabledNow }">
		<div v-if="widget.title" class="jog-title text-center text-truncate flex-shrink-0">{{ widget.title }}</div>
		<UnhomedWarning :axes="unhomedNow" class="flex-shrink-0 mb-1" />

		<!-- Inline, editable feedrates - X, Y and Z independently (a diagonal move still travels each
			 axis at its own rate). Native inputs, self-styled, so the value scales with the panel font
			 and is never clipped by a fixed-height form control. -->
		<div v-if="widget.showFeedrate !== false" class="d-flex ga-2 mb-1 flex-shrink-0">
			<label class="jog-feed">
				<span class="jog-feed-label">{{ $t("plugins.flexibleLayouts.jog.axisFeed", { axis: xAxisLetter }) }}</span>
				<input v-model.number="xFeed" class="jog-feed-input" type="number" min="1" inputmode="numeric" />
			</label>
			<label class="jog-feed">
				<span class="jog-feed-label">{{ $t("plugins.flexibleLayouts.jog.axisFeed", { axis: yAxisLetter }) }}</span>
				<input v-model.number="yFeed" class="jog-feed-input" type="number" min="1" inputmode="numeric" />
			</label>
			<label v-if="widget.showZ !== false" class="jog-feed">
				<span class="jog-feed-label">{{ $t("plugins.flexibleLayouts.jog.axisFeed", { axis: zAxisLetter }) }}</span>
				<input v-model.number="zFeed" class="jog-feed-input" type="number" min="1" inputmode="numeric" />
			</label>
		</div>

		<!-- Button pad layout: an XY cross and a Z column of arrows, the home buttons beside them, one step selector below. -->
		<div v-if="padLayout" class="jog-padwrap d-flex flex-column flex-grow-1 ga-2">
			<div class="jog-pad flex-grow-1">
				<button v-for="b in padArrows" :key="b.id" type="button" class="jog-pad-btn" :class="[b.cls, { 'jog-pad-blocked': b.blocked }]"
						:style="{ gridColumn: b.col, gridRow: b.row }" :disabled="disabledNow"
						:aria-label="b.label" :title="b.label" @click="b.run">
					<v-icon size="small">{{ b.icon }}</v-icon>
				</button>
				<template v-if="widget.showHome !== false">
					<button v-for="h in padHomes" :key="h.id" type="button" class="jog-pad-btn jog-pad-home"
							:class="{ 'jog-home-unhomed': h.unhomed }"
							:style="{ gridColumn: h.col, gridRow: h.row, background: sectorFill, color: homeText }" :disabled="disabledNow"
							:aria-label="h.label" :title="h.label" @click="h.run">
						<v-icon size="small">mdi-home</v-icon><span v-if="h.text" class="jog-pad-home-text">{{ h.text }}</span>
					</button>
				</template>
			</div>
			<div class="jog-padsteps flex-shrink-0" role="group" :aria-label="$t('plugins.flexibleLayouts.jog.padStep')">
				<button v-for="(s, k) in padStepList" :key="'ps' + k" type="button" class="jog-padstep"
						:class="{ 'jog-padstep-on': k === padSelected }" :aria-pressed="k === padSelected"
						:title="stepTitle(s)" @click="padStepIndex = k" @contextmenu.prevent="editPadStep(k)">{{ fmt(s) }}</button>
			</div>
		</div>

		<div v-else class="d-flex flex-grow-1 ga-2 jog-body">
			<!-- XY concentric rings. The hub home-button is drawn INSIDE the SVG so it scales and
				 stays aligned with the click sectors at any aspect ratio. -->
			<div class="jog-xy">
				<svg ref="xySvg" :viewBox="`0 0 ${VB} ${VB}`" preserveAspectRatio="xMidYMid meet" class="jog-svg">
					<g :style="{ color: sectorFill }">
						<!-- One tab stop for the whole pad (arrow keys pick the direction and ring); Enter/Space press it. -->
						<path v-for="s in xySectors" :key="s.id" :d="s.d" :data-sector="s.id"
							  v-svg-button="{ label: sectorLabel(s), disabled: disabledNow || blockedAxes.has(s.axis.toUpperCase()), tabindex: rovingSector === s.id ? 0 : -1 }"
							  class="jog-sector" :class="{ 'jog-sector-blocked': blockedAxes.has(s.axis.toUpperCase()) }"
							  :style="{ fill: 'currentColor', opacity: s.opacity }"
							  @click="jog(s.axis, s.signed, feedFor(s.axis))"
							  @keydown="onSectorKeydown($event, s.id)" @focus="rovingId = s.id"
							  @contextmenu.prevent="editStep('xy', s.ringIndex)">
							<title>{{ sectorLabel(s) }}</title>
						</path>
					</g>
					<!-- ring step values, laid along the upper-right gap like Pronterface -->
					<text v-for="l in stepLabels" :key="l.id" :x="l.x" :y="l.y" class="jog-step-label"
						  text-anchor="middle" dominant-baseline="central">{{ l.text }}</text>
					<!-- direction labels at the tips -->
					<text v-for="d in dirLabels" :key="d.id" :x="d.x" :y="d.y" class="jog-dir-label"
						  text-anchor="middle" dominant-baseline="central">{{ d.text }}</text>
					<!-- centre hub: home-all -->
					<g v-if="widget.showHome !== false" class="jog-hub" :style="{ color: sectorFill }"
					   v-svg-button="{ label: $t('plugins.flexibleLayouts.jog.homeAll'), disabled: disabledNow }"
					   @click="homeAll">
						<title>{{ $t("plugins.flexibleLayouts.jog.homeAll") }}</title>
						<circle :cx="C" :cy="C" :r="RHUB" class="jog-hub-bg" />
						<path d="M10,20V14H14V20H19V12H22L12,3L2,12H5V20H10Z" class="jog-hub-icon"
							  :transform="hubIconTransform" />
					</g>
				</svg>

				<!-- per-axis home buttons, tucked into the corners so they don't overlap the rings -->
				<template v-if="widget.showHome !== false">
					<button type="button" class="jog-axis-home jog-home-x" :class="{ 'jog-home-unhomed': isUnhomed(xAxisLetter) }"
							:style="zBtnStyle" :disabled="disabledNow"
							:title="`${$t('plugins.flexibleLayouts.jog.home')} ${xAxisLetter}`" @click="homeX">
						<v-icon size="x-small">mdi-home</v-icon><span class="jog-axis-letter">{{ xAxisLetter }}</span>
					</button>
					<button type="button" class="jog-axis-home jog-home-y" :class="{ 'jog-home-unhomed': isUnhomed(yAxisLetter) }"
							:style="zBtnStyle" :disabled="disabledNow"
							:title="`${$t('plugins.flexibleLayouts.jog.home')} ${yAxisLetter}`" @click="homeY">
						<v-icon size="x-small">mdi-home</v-icon><span class="jog-axis-letter">{{ yAxisLetter }}</span>
					</button>
				</template>
			</div>

			<!-- Z bar -->
			<div v-if="widget.showZ !== false" class="jog-z d-flex flex-column ga-1">
				<button v-for="(s, k) in zStepList" :key="'zp' + k" type="button" class="jog-zbtn"
						:class="{ 'jog-zbtn-blocked': zBlocked }"
						:style="zBtnStyle" :disabled="disabledNow"
						:title="`${zAxisLetter} +${stepTitle(s)}`"
						@click="jog(zAxisLetter, zSign * s, zFeed)" @contextmenu.prevent="editStep('z', k)">
					<v-icon v-if="k === 0" size="x-small">mdi-chevron-up</v-icon>
					<span class="jog-zval">{{ fmt(s) }}</span>
				</button>
				<button v-if="widget.showHome !== false" type="button" class="jog-zbtn jog-zhome"
						:class="{ 'jog-home-unhomed': isUnhomed(zAxisLetter) }"
						:style="zBtnStyle" :disabled="disabledNow"
						:title="$t('plugins.flexibleLayouts.jog.homeZ')" @click="homeZ">
						<v-icon size="x-small">mdi-home</v-icon><span class="jog-axis-letter">{{ zAxisLetter }}</span>
				</button>
				<button v-for="(z, i) in zStepsDown" :key="'zn' + z.k" type="button" class="jog-zbtn"
						:class="{ 'jog-zbtn-blocked': zBlocked }"
						:style="zBtnStyle" :disabled="disabledNow"
						:title="`${zAxisLetter} -${stepTitle(z.s)}`"
						@click="jog(zAxisLetter, -zSign * z.s, zFeed)" @contextmenu.prevent="editStep('z', z.k)">
					<span class="jog-zval">{{ fmt(z.s) }}</span>
					<v-icon v-if="i === zStepsDown.length - 1" size="x-small">mdi-chevron-down</v-icon>
				</button>
			</div>
		</div>

		<div v-if="widget.showMotorsOff" class="flex-shrink-0 mt-1">
			<v-btn size="small" variant="tonal" block prepend-icon="mdi-power" :color="sectorFill" :disabled="disabledNow"
				   @click="motorsOff">{{ $t("plugins.flexibleLayouts.jog.motorsOff") }}</v-btn>
		</div>
	</div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";

import { getNumericInput } from "@/composables/useInputDialog";
import i18n from "@/i18n";
import { useMachineStore } from "@/stores/machine";
import { LogLevel, useUiStore } from "@/stores/ui";

import type { Widget } from "../model/document";
import { parseRgb, relativeLuminance, resolveColor } from "../util/color";
import { polar, sectorPath as _sectorPath } from "../util/shapes";
import { unhomedAxes } from "../util/homedCheck";
import { ringNavigation, vSvgButton } from "../util/svgButton";
import { resolveOmPath } from "../util/omPath";
import { useLengthUnits } from "../util/units";
import UnhomedWarning from "./UnhomedWarning.vue";

const props = defineProps<{
	widget: Extract<Widget, { type: "jog" }>;
	overrideColor?: string;
	disabled?: boolean;
}>();

const machineStore = useMachineStore();
const uiStore = useUiStore();

const disabledNow = computed(() => props.disabled || uiStore.uiFrozen);

// Advisory only, same as DWC's own MovementPanel: an unhomed axis is a normal, common state to jog
// FROM (it's often how you reach a safe position before homing), so this never blocks a press on
// its own - it only warns. The one case it DOES block is when the firmware itself refuses the move
// (move.noMovesBeforeHoming, set via M564 H1) - DWC's own jog buttons already respect that flag,
// and these should too rather than sending a move RRF is just going to reject anyway.
const unhomedNow = computed(() => unhomedAxes(machineStore.model, [xAxisLetter.value, yAxisLetter.value, zAxisLetter.value]));
const noMovesBeforeHoming = computed(() => resolveOmPath(machineStore.model, "move.noMovesBeforeHoming") === true);
const blockedAxes = computed(() => {
	if (!noMovesBeforeHoming.value) {
		return new Set<string>();
	}
	return new Set(unhomedNow.value);
});
const zBlocked = computed(() => blockedAxes.value.has(zAxisLetter.value.toUpperCase()));

/** Whether `letter` is currently unhomed - independent of blockedAxes/noMovesBeforeHoming, since the
 *  home buttons should visibly flag an unhomed axis (like DWC's own Movement panel does) regardless
 *  of whether the firmware would also refuse a jog on it. Case-insensitive: unhomedAxes() preserves
 *  whatever case the configured axis letter uses, and RRF axis letters are legitimately lower-case
 *  sometimes (see quote() below). */
function isUnhomed(letter: string): boolean {
	return unhomedNow.value.some((a) => a.toUpperCase() === letter.toUpperCase());
}

// --- configuration with fallbacks -------------------------------------------------
const xySteps = computed(() => (props.widget.xySteps?.length ? props.widget.xySteps : [100, 10, 1, 0.1]));
const zStepList = computed(() => (props.widget.zSteps?.length ? props.widget.zSteps : [10, 1, 0.1]));
// Down (−Z) buttons render in reverse so the SMALLEST step sits nearest the home hub (mirrors the +Z
// column above). Carry the original index so right-click step editing still targets the right entry.
const zStepsDown = computed(() => zStepList.value.map((s, k) => ({ s, k })).reverse());
const xAxisLetter = computed(() => props.widget.xAxis || "X");
const yAxisLetter = computed(() => props.widget.yAxis || "Y");
const zAxisLetter = computed(() => props.widget.zAxis || "Z");
const zSign = computed(() => (props.widget.invertZ ? -1 : 1));
const sectorFill = computed(() => resolveColor(props.overrideColor || props.widget.color));
const zBtnStyle = computed(() => ({ color: sectorFill.value }));

const xFeed = computed({
	get: () => props.widget.xFeedrate ?? 3000,
	set: (v: number) => { props.widget.xFeedrate = Number(v) || 0; },
});
const yFeed = computed({
	get: () => props.widget.yFeedrate ?? 3000,
	set: (v: number) => { props.widget.yFeedrate = Number(v) || 0; },
});
const zFeed = computed({
	get: () => props.widget.zFeedrate ?? 600,
	set: (v: number) => { props.widget.zFeedrate = Number(v) || 0; },
});
/** Which feedrate applies to a cardinal sector's axis - X and Y are independently settable. */
function feedFor(axis: string): number {
	return axis.toUpperCase() === xAxisLetter.value.toUpperCase() ? xFeed.value : yFeed.value;
}

// Backfill arrays on older saved widgets so right-click edits have something to mutate.
onMounted(() => {
	if (!props.widget.xySteps) { props.widget.xySteps = [100, 10, 1, 0.1]; }
	if (!props.widget.zSteps) { props.widget.zSteps = [10, 1, 0.1]; }
});

// --- SVG geometry ------------------------------------------------------------------
const VB = 130;     // viewBox size (square); generous margin so tip labels don't clip
const C = 65;       // viewBox centre
const RMAX = 52;    // outer ring radius
const RHUB = 16;    // inner hole / home-hub radius
const HW = 33;      // half-width (deg) of each cardinal wedge -> ~24deg diagonal gaps

// Centre the 24x24 mdi-home glyph inside the hub circle.
const hubIconTransform = computed(() => {
	const s = (RHUB * 1.1) / 24;
	return `translate(${(C - 12 * s).toFixed(2)} ${(C - 12 * s).toFixed(2)}) scale(${s.toFixed(3)})`;
});

// Re-export wrappers so the rest of this component keeps the same polar(r,deg) / sectorPath(a0,a1,rIn,rOut) call shapes.
function polarLocal(r: number, deg: number): [number, number] {
	return polar(C, C, r, deg);
}
function f(n: number): string {
	return n.toFixed(2);
}
function sectorPath(a0: number, a1: number, rIn: number, rOut: number): string {
	return _sectorPath(C, C, a0, a1, rIn, rOut);
}
// Configured steps are millimetres (that is what is sent); the tooltip adds the inch equivalent in imperial mode.
const { stepTitle } = useLengthUnits();
function fmt(v: number): string {
	return Number(Math.abs(v).toFixed(4)).toString();
}

interface Cardinal {
	key: string;
	angle: number;
	axis: () => string;
	positive: boolean;
	invert: () => boolean | undefined;
}
const cardinals = computed<Array<Cardinal>>(() => [
	{ key: "up",    angle: 0,   axis: () => yAxisLetter.value, positive: true,  invert: () => props.widget.invertY },
	{ key: "right", angle: 90,  axis: () => xAxisLetter.value, positive: true,  invert: () => props.widget.invertX },
	{ key: "down",  angle: 180, axis: () => yAxisLetter.value, positive: false, invert: () => props.widget.invertY },
	{ key: "left",  angle: 270, axis: () => xAxisLetter.value, positive: false, invert: () => props.widget.invertX },
]);

const xySectors = computed(() => {
	const steps = xySteps.value;
	const n = steps.length;
	const bw = (RMAX - RHUB) / n;
	const out: Array<{ id: string; d: string; axis: string; signed: number; step: number; ringIndex: number; opacity: number }> = [];
	for (const card of cardinals.value) {
		const baseSign = (card.positive ? 1 : -1) * (card.invert() ? -1 : 1);
		for (let k = 0; k < n; k++) {
			const rOut = RMAX - k * bw;
			const rIn = RMAX - (k + 1) * bw;
			out.push({
				id: `${card.key}-${k}`,
				d: sectorPath(card.angle - HW, card.angle + HW, rIn, rOut),
				axis: card.axis(),
				signed: baseSign * steps[k],
				step: steps[k],
				ringIndex: k,
				// Gentler in light theme; inner rings a touch stronger. Hover lifts to full.
				opacity: 0.16 + 0.4 * (n > 1 ? k / (n - 1) : 0.5),
			});
		}
	}
	return out;
});

const stepLabels = computed(() => {
	const steps = xySteps.value;
	const n = steps.length;
	const bw = (RMAX - RHUB) / n;
	return steps.map((s, k) => {
		const [x, y] = polarLocal(RMAX - (k + 0.5) * bw, 45);
		return { id: `sl-${k}`, x: f(x), y: f(y), text: fmt(s) };
	});
});

const dirLabels = computed(() =>
	cardinals.value.map((card) => {
		const [x, y] = polarLocal(RMAX + 5, card.angle);
		const sign = (card.positive ? 1 : -1) * (card.invert() ? -1 : 1);
		return { id: `dl-${card.key}`, x: f(x), y: f(y), text: `${sign > 0 ? "+" : "-"}${card.axis()}` };
	}),
);

// --- actions -----------------------------------------------------------------------
function quote(letter: string): string {
	return /[a-z]/.test(letter) ? `'${letter}` : letter;
}

// --- button pad layout ---------------------------------------------------------------
const padLayout = computed(() => props.widget.layout === "pad");
const padStepList = computed(() => (props.widget.padSteps?.length ? props.widget.padSteps : [0.1, 1, 10, 25, 50, 100]));
/** The selected distance: an index into the list, so a right-click edit of a step keeps the selection. Starts on 1 mm when the list has it. */
const padStepIndex = ref(-1);
const padSelected = computed(() => {
	const list = padStepList.value;
	return padStepIndex.value >= 0 && padStepIndex.value < list.length ? padStepIndex.value : Math.max(0, list.indexOf(1));
});
const padStep = computed(() => padStepList.value[padSelected.value] ?? 1);
// Text on the home buttons: dark on a light fill, light on a dark one (a theme token cannot be measured, so it keeps the light text).
const homeText = computed(() => {
	const rgb = parseRgb(sectorFill.value);
	return rgb !== null && relativeLuminance(rgb) > 0.4 ? "#1b1b1b" : "#fff";
});

interface PadArrow { id: string; col: number; row: number; icon: string; cls: string; label: string; blocked: boolean; run: () => void }
function padArrow(id: string, col: number, row: number, icon: string, axis: string, positive: boolean, invert: boolean | undefined, feed: () => number): PadArrow {
	const signed = (positive ? 1 : -1) * (invert ? -1 : 1) * padStep.value;
	const blocked = blockedAxes.value.has(axis.toUpperCase());
	const base = `${axis}${signed > 0 ? "+" : "-"}${stepTitle(signed)}`;
	return {
		id, col, row, icon, cls: "", blocked,
		label: blocked ? `${base} — ${i18n.global.t("plugins.flexibleLayouts.jog.blockedUnhomed")}` : base,
		run: () => jog(axis, signed, feed()),
	};
}
/** Columns 1-3 are the XY cross, column 4 the Z column, column 5 the home buttons. */
const padArrows = computed<Array<PadArrow>>(() => {
	const x = xAxisLetter.value, y = yAxisLetter.value, z = zAxisLetter.value;
	const out: Array<PadArrow> = [
		padArrow("yp", 2, 1, "mdi-arrow-up", y, true, props.widget.invertY, () => yFeed.value),
		padArrow("xn", 1, 2, "mdi-arrow-left", x, false, props.widget.invertX, () => xFeed.value),
		padArrow("xp", 3, 2, "mdi-arrow-right", x, true, props.widget.invertX, () => xFeed.value),
		padArrow("yn", 2, 3, "mdi-arrow-down", y, false, props.widget.invertY, () => yFeed.value),
	];
	if (props.widget.showZ !== false) {
		out.push(
			padArrow("zp", 4, 1, "mdi-arrow-up", z, true, props.widget.invertZ, () => zFeed.value),
			padArrow("zn", 4, 3, "mdi-arrow-down", z, false, props.widget.invertZ, () => zFeed.value),
		);
	}
	return out;
});
const padHomes = computed(() => {
	const x = xAxisLetter.value, y = yAxisLetter.value, z = zAxisLetter.value;
	const t = (k: string, vars: Record<string, string> = {}) => i18n.global.t(`plugins.flexibleLayouts.jog.${k}`, vars);
	const out: Array<{ id: string; col: number; row: number; text: string; label: string; unhomed: boolean; run: () => void }> = [
		{ id: "hxy", col: 2, row: 2, text: "", label: `${t("home")} ${x}${y}`, unhomed: isUnhomed(x) || isUnhomed(y), run: homeXY },
		{ id: "hall", col: 5, row: 1, text: t("padAll"), label: t("homeAll"), unhomed: false, run: homeAll },
		{ id: "hx", col: 5, row: 2, text: x, label: `${t("home")} ${x}`, unhomed: isUnhomed(x), run: homeX },
		{ id: "hy", col: 5, row: 3, text: y, label: `${t("home")} ${y}`, unhomed: isUnhomed(y), run: homeY },
	];
	if (props.widget.showZ !== false) {
		out.push({ id: "hz", col: 4, row: 2, text: "", label: t("homeZ"), unhomed: isUnhomed(z), run: homeZ });
	}
	return out;
});
function homeXY(): void {
	if (!disabledNow.value) {
		void machineStore.sendCode(`G28 ${quote(xAxisLetter.value)} ${quote(yAxisLetter.value)}`);
	}
}
async function editPadStep(index: number): Promise<void> {
	const v = await getNumericInput(
		i18n.global.t("plugins.flexibleLayouts.jog.editStepTitle"),
		i18n.global.t("plugins.flexibleLayouts.jog.stepAmount"),
		padStepList.value[index],
		0,
	);
	if (v !== null && !Number.isNaN(v) && v > 0) {
		props.widget.padSteps = padStepList.value.map((s, i) => (i === index ? v : s));
	}
}
// ---- keyboard access to the ring pad --------------------------------------------------------------------
const xySvg = ref<SVGElement | null>(null);
const rovingId = ref<string | null>(null);
/** The sector that is the pad's single tab stop: the last one focused, else the first. */
const rovingSector = computed(() => (xySectors.value.some((s) => s.id === rovingId.value) ? rovingId.value : xySectors.value[0]?.id));
/** Clockwise directions, each listing its rings from the outside in - what ringNavigation walks. */
const sectorDirections = computed(() => cardinals.value.map((card) => xySectors.value.filter((s) => s.id.startsWith(`${card.key}-`)).map((s) => s.id)));
function sectorLabel(s: { axis: string; signed: number }): string {
	const base = `${s.axis}${s.signed > 0 ? "+" : "-"}${stepTitle(s.signed)}`;
	return blockedAxes.value.has(s.axis.toUpperCase()) ? `${base} — ${i18n.global.t("plugins.flexibleLayouts.jog.blockedUnhomed")}` : base;
}
function onSectorKeydown(e: KeyboardEvent, id: string): void {
	const next = ringNavigation(sectorDirections.value, id, e.key);
	if (!next) { return; }
	e.preventDefault();
	rovingId.value = next;
	void nextTick(() => xySvg.value?.querySelector<SVGElement>(`[data-sector="${next}"]`)?.focus());
}

function jog(letter: string, signed: number, feed: number): void {
	if (disabledNow.value || !letter) {
		return;
	}
	if (blockedAxes.value.has(letter.toUpperCase())) {
		uiStore.makeNotification(LogLevel.warning, i18n.global.t("plugins.flexibleLayouts.jog.blockedUnhomed"),
			i18n.global.t("plugins.flexibleLayouts.jog.blockedUnhomedDetail", { axis: letter.toUpperCase() }));
		return;
	}
	const amount = Number(signed.toFixed(4));
	void machineStore.sendCode(`M120\nG91\nG1 ${quote(letter)}${amount} F${feed}\nM121`);
}
function homeAll(): void {
	if (!disabledNow.value) {
		void machineStore.sendCode("G28");
	}
}
function homeZ(): void {
	if (!disabledNow.value) {
		void machineStore.sendCode(`G28 ${quote(zAxisLetter.value)}`);
	}
}
function homeX(): void {
	if (!disabledNow.value) {
		void machineStore.sendCode(`G28 ${quote(xAxisLetter.value)}`);
	}
}
function homeY(): void {
	if (!disabledNow.value) {
		void machineStore.sendCode(`G28 ${quote(yAxisLetter.value)}`);
	}
}
function motorsOff(): void {
	if (!disabledNow.value) {
		void machineStore.sendCode("M18");
	}
}

// --- right-click step editing ------------------------------------------------------
// Uses DWC's shared numeric-input dialog (externalised since 3.7.0-alpha.5) instead of a bespoke
// in-widget dialog, so it matches the look/behaviour of the rest of the UI.
async function editStep(arr: "xy" | "z", index: number): Promise<void> {
	const current = arr === "xy" ? xySteps.value[index] : zStepList.value[index];
	const v = await getNumericInput(
		i18n.global.t("plugins.flexibleLayouts.jog.editStepTitle"),
		i18n.global.t("plugins.flexibleLayouts.jog.stepAmount"),
		current,
		0,
	);
	if (v !== null && !Number.isNaN(v) && v > 0) {
		// Reassign the whole array rather than mutating one index in place: this is what a saved
		// layout's persistence watcher reliably picks up (a plain `arr[index] = v` mutation of an
		// array already sitting on the reactive widget can be missed depending on how deep that
		// watcher tracks changes) - see the regression test pinning this. A right-click edit that
		// silently doesn't survive a reload is worse than the extra array copy.
		if (arr === "xy") {
			props.widget.xySteps = xySteps.value.map((s, i) => (i === index ? v : s));
		} else {
			props.widget.zSteps = zStepList.value.map((s, i) => (i === index ? v : s));
		}
	}
}
</script>

<style scoped>
.jog-root {
	min-height: 0;
}
.jog-title {
	font-size: 0.8em;
	font-weight: 600;
	line-height: 1.4;
	opacity: 0.85;
}
.jog-feed {
	display: flex;
	flex-direction: column;
	flex: 1 1 0;
	min-width: 0;
	gap: 1px;
}
.jog-feed-label {
	font-size: 0.55em;
	line-height: 1.2;
	opacity: 0.7;
	/* Was nowrap+ellipsis: fine at the small default size, but FlexGridItem's per-panel "label size"
	   setting (class ending in -label, see its own stylesheet) can raise this well past what the
	   column below was ever measured for, and the ellipsis silently hid however much no longer fit -
	   indistinguishable from the setting "not working" at a glance. Wrapping instead just grows the
	   row, which .jog-feed's flex-column parent already accommodates. */
	white-space: normal;
	word-break: break-word;
}
.jog-feed-input {
	width: 100%;
	box-sizing: border-box;
	min-width: 0;
	font: inherit;
	font-size: 0.85em;
	line-height: 1.4;
	padding: 2px 6px;
	color: inherit;
	background: rgba(var(--v-theme-on-surface), 0.04);
	border: 1px solid rgba(var(--v-theme-on-surface), 0.3);
	border-radius: 4px;
}
.jog-feed-input:focus {
	outline: none;
	border-color: rgb(var(--v-theme-primary));
}
.jog-frozen {
	opacity: 0.5;
	pointer-events: none;
}
/* Button pad layout */
.jog-padwrap { min-height: 0; }
.jog-pad {
	min-height: 0;
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr)) minmax(0, 1.5fr);
	grid-template-rows: repeat(3, minmax(0, 1fr));
	gap: 6px;
}
.jog-pad-btn {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 0.3em;
	min-width: 0;
	min-height: 2em;
	border: 0;
	border-radius: 6px;
	font: inherit;
	font-weight: 700;
	cursor: pointer;
	color: inherit;
	background: rgba(var(--v-theme-on-surface), 0.12);
}
.jog-pad-btn:hover:not(:disabled) { background: rgba(var(--v-theme-on-surface), 0.2); }
.jog-pad-btn:focus-visible { outline: 2px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.jog-pad-btn:disabled { cursor: not-allowed; opacity: 0.5; }
.jog-pad-home:hover:not(:disabled) { filter: brightness(1.1); }
.jog-pad-home-text { letter-spacing: 0.05em; }
.jog-pad-blocked { background: rgba(var(--v-theme-warning), 0.35); cursor: not-allowed; }
.jog-padsteps {
	display: flex;
	border-radius: 6px;
	overflow: hidden;
	background: rgba(var(--v-theme-on-surface), 0.12);
}
.jog-padstep {
	flex: 1 1 0;
	min-width: 0;
	padding: 0.45em 0.2em;
	border: 0;
	border-left: 1px solid rgba(var(--v-theme-on-surface), 0.15);
	font: inherit;
	font-weight: 700;
	color: inherit;
	background: transparent;
	cursor: pointer;
}
.jog-padstep:first-child { border-left: 0; }
.jog-padstep:hover { background: rgba(var(--v-theme-on-surface), 0.1); }
.jog-padstep:focus-visible { outline: 2px solid rgb(var(--v-theme-primary)); outline-offset: -2px; }
.jog-padstep-on { background: rgba(var(--v-theme-on-surface), 0.28); }
.jog-body {
	min-height: 0;
}
.jog-xy {
	position: relative;
	flex: 1 1 auto;
	min-width: 0;
	display: flex;
	align-items: center;
	justify-content: center;
}
.jog-svg {
	width: 100%;
	height: 100%;
	max-height: 100%;
	display: block;
}
.jog-sector {
	cursor: pointer;
	stroke: rgb(var(--v-theme-surface));
	stroke-width: 0.8;
	transition: opacity 0.1s;
}
.jog-sector:hover {
	opacity: 1 !important;
}
.jog-sector-blocked {
	cursor: not-allowed;
	fill: rgb(var(--v-theme-warning)) !important;
}
.jog-step-label {
	/* em, not a fixed px: this text lives inside the SVG's own 130-unit viewBox, so its rendered size
	   is always relative to BOTH the inherited font-size AND however big the widget itself currently
	   is on screen - there's no way to pin it to an exact HTML CSS pixel size that matches the labels
	   outside the SVG. A fixed px value ignored the panel's font-size setting entirely (the actual
	   reported bug); em at least tracks it in the right direction. */
	font-size: 0.45em;
	fill: rgb(var(--v-theme-on-surface));
	pointer-events: none;
	font-weight: 600;
}
.jog-dir-label {
	font-size: 0.48em;
	fill: rgb(var(--v-theme-on-surface));
	pointer-events: none;
	opacity: 0.7;
}
.jog-hub {
	cursor: pointer;
}
.jog-hub-bg {
	fill: rgb(var(--v-theme-surface));
	stroke: currentColor;
	stroke-width: 1;
}
.jog-hub:hover .jog-hub-bg {
	fill: rgba(var(--v-theme-on-surface), 0.08);
}
.jog-hub-icon {
	fill: currentColor;
}
.jog-axis-home {
	position: absolute;
	top: 2px;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 2px;
	padding: 4px 7px;
	/* A larger hit target than the label alone needs - was 1px/4px padding at 0.6em, reported too
	   small to hit reliably. min-width/min-height set an actual floor rather than only relying on
	   padding, which shrinks along with the panel's font-size setting. */
	min-width: 24px;
	min-height: 24px;
	font-size: 0.7em;
	line-height: 1;
	border-radius: 4px;
	color: currentColor;
	background: rgba(var(--v-theme-on-surface), 0.04);
	border: 1px solid currentColor;
	cursor: pointer;
}
.jog-axis-home:hover {
	background: currentColor;
}
.jog-axis-home:hover :deep(.v-icon),
.jog-axis-home:hover .jog-axis-letter {
	color: rgb(var(--v-theme-surface));
}
.jog-home-x { left: 2px; }
.jog-home-y { right: 2px; }
.jog-axis-letter {
	font-weight: 600;
}
/* Matches DWC's own Movement panel convention: an unhomed axis's home button turns the warning
   colour rather than staying in the widget's configured accent, so "this axis needs homing" reads at
   a glance instead of needing to check a separate banner. */
.jog-home-unhomed {
	color: rgb(var(--v-theme-warning)) !important;
	border-color: rgb(var(--v-theme-warning)) !important;
}
.jog-z {
	flex: 0 0 auto;
	width: clamp(38px, 22%, 64px);
	min-height: 0;
}
.jog-zbtn {
	flex: 1 1 0;
	min-height: 20px;
	min-width: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 1px;
	font-size: 0.65em;
	line-height: 1;
	border-radius: 4px;
	color: currentColor;
	background: rgba(var(--v-theme-on-surface), 0.04);
	border: 1px solid currentColor;
	cursor: pointer;
	overflow: hidden;
}
.jog-zval {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.jog-zbtn:hover {
	background: currentColor;
}
.jog-zbtn:hover span,
.jog-zbtn:hover :deep(.v-icon) {
	color: rgb(var(--v-theme-surface));
}
.jog-zhome {
	flex: 0 0 auto;
	padding: 4px 0;
}
.jog-zbtn-blocked {
	cursor: not-allowed;
	border-color: rgb(var(--v-theme-warning)) !important;
	color: rgb(var(--v-theme-warning)) !important;
}
</style>
