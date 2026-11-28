<template>
	<div class="fuw-root fill-height d-flex flex-column px-2 py-1">
		<span v-if="widget.label" class="fuw-label text-truncate flex-shrink-0">{{ widget.label }}</span>

		<div v-if="!main" class="text-caption text-medium-emphasis pa-2">
			{{ $t("plugins.flexibleLayouts.firmwareUpdate.noBoard") }}
		</div>
		<template v-else>
			<div class="fuw-board text-caption flex-shrink-0">
				<div><strong>{{ main.shortName || main.name }}</strong> — {{ $t("plugins.flexibleLayouts.firmwareUpdate.running", { version: main.firmwareVersion || "—" }) }}</div>
				<div class="text-medium-emphasis">{{ $t("plugins.flexibleLayouts.firmwareUpdate.flashesFrom", { file: main.firmwareFileName || "—" }) }}</div>
			</div>

			<div v-if="machineBusy" class="fuw-warn text-caption flex-shrink-0 mt-1">
				{{ $t("plugins.flexibleLayouts.firmwareUpdate.busyNotice", { status: machineStatus }) }}
			</div>

			<template v-else>
				<v-alert v-if="availableUpdate" type="info" density="compact" variant="tonal" closable
						 class="mt-1 flex-shrink-0" @click:close="dismissAvailableUpdate">
					{{ $t("plugins.flexibleLayouts.firmwareUpdate.updateAvailable", { version: availableUpdate.tag, running: main.firmwareVersion }) }}
					<template #append>
						<v-btn size="x-small" variant="tonal" :color="overrideColor || widget.color" @click="viewAvailableUpdate">
							{{ $t("plugins.flexibleLayouts.firmwareUpdate.viewUpdate") }}
						</v-btn>
					</template>
				</v-alert>

				<div class="d-flex ga-1 align-center flex-shrink-0 mt-1 flex-wrap">
					<v-select v-model="sourceId" :items="sourceItems" density="compact" variant="outlined" hide-details
							  class="fuw-source" :label="$t('plugins.flexibleLayouts.firmwareUpdate.source')" @update:model-value="onSourceChanged" />
					<v-btn v-if="sourceId !== 'duet3d' || !blockSbcDuetFlow" size="small" :color="overrideColor || widget.color" :loading="listing" @click="loadReleases">
						{{ releases.length ? $t("plugins.flexibleLayouts.firmwareUpdate.refresh") : $t("plugins.flexibleLayouts.firmwareUpdate.list") }}
					</v-btn>
					<v-checkbox v-model="includePrereleases" density="compact" hide-details
								:label="$t('plugins.flexibleLayouts.firmwareUpdate.includeBetas')" @update:model-value="onChannelChanged" />
				</div>

				<!-- Genuine Duet mainboard, running via an attached SBC: the wiki explicitly warns the
					 usual upload+M997 S0 flow "may leave your board in an unresponsive state" here - RRF
					 3.5+'s own recommended path is M997 S2 instead (DSF/apt-managed update, no file
					 involved at all). Scoped to the duet3d source specifically - gloomyandy boards and
					 DWC-only updates are unaffected and still use the normal flow below. -->
				<div v-if="sourceId === 'duet3d' && blockSbcDuetFlow" class="fuw-warn text-caption flex-shrink-0 mt-1">
					{{ $t("plugins.flexibleLayouts.firmwareUpdate.sbcDuetNotice") }}
					<div class="d-flex ga-1 align-center mt-1 flex-wrap">
						<v-text-field v-model="dsfFeed" density="compact" variant="outlined" hide-details persistent-placeholder
									  style="max-width: 140px;" :label="$t('plugins.flexibleLayouts.firmwareUpdate.dsfFeedLabel')" placeholder="stable" />
						<v-btn size="small" color="warning" :loading="dsfUpdating" @click="updateDsf">
							{{ $t("plugins.flexibleLayouts.firmwareUpdate.updateDsf") }}
						</v-btn>
					</div>
				</div>
				<template v-else>
					<div v-if="listError" class="fuw-error text-caption mt-1 flex-shrink-0">{{ listError }}</div>

					<div v-if="otherSourceBoardNames.length" class="fuw-hint text-caption flex-shrink-0 mt-1">
						{{ $t("plugins.flexibleLayouts.firmwareUpdate.otherSourceHint", { boards: otherSourceBoardNames.join(", ") }) }}
					</div>

					<div class="fuw-releases flex-grow-1 mt-1">
						<div v-for="r in offeredReleases" :key="r.tag" class="fuw-release-row"
							 :class="{ 'fuw-release-selected': selectedRelease?.tag === r.tag }">
							<div class="fuw-release-main">
								<strong>{{ r.tag }}</strong>
								<span v-if="r.prerelease" class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.firmwareUpdate.prerelease") }}</span>
								<a v-if="r.htmlUrl" :href="r.htmlUrl" target="_blank" rel="noreferrer" class="text-caption">{{ $t("plugins.flexibleLayouts.firmwareUpdate.notes") }}</a>
							</div>
							<v-btn size="x-small" variant="tonal" :loading="selectedRelease?.tag === r.tag && findingFiles" @click="selectRelease(r)">
								{{ $t("plugins.flexibleLayouts.firmwareUpdate.select") }}
							</v-btn>
						</div>
						<div v-if="!offeredReleases.length && !listing" class="text-caption text-medium-emphasis">
							{{ $t("plugins.flexibleLayouts.firmwareUpdate.noneListed") }}
						</div>
					</div>

					<!-- Pre-flight: which of the user's own files use something that changes in the selected release. Says nothing
						 about a release it cannot read, and never claims the files are safe: only known changes are checked. -->
					<div v-if="selectedRelease && preflight" class="fuw-preflight text-caption flex-shrink-0 mt-1" role="status" data-test="preflight">
						<template v-if="preflight.state === 'checking'">
							{{ $t("plugins.flexibleLayouts.firmwareChanges.preflight.checking", { tag: selectedRelease.tag }) }}
						</template>
						<template v-else-if="preflight.state === 'cannot'">
							{{ $t("plugins.flexibleLayouts.firmwareChanges.preflight.cannotCheck", { tag: selectedRelease.tag }) }}
						</template>
						<template v-else-if="preflight.state === 'unavailable'">
							{{ $t("plugins.flexibleLayouts.firmwareChanges.preflight.unavailable") }}
						</template>
						<template v-else>
							<div :class="preflightSummary.lines > 0 ? 'fuw-warn' : 'text-medium-emphasis'">
								{{ preflightSummary.lines > 0
									? $t("plugins.flexibleLayouts.firmwareChanges.preflight.found", {
										lines: preflightSummary.lines, files: preflightSummary.files,
										from: preflight.report.from, tag: selectedRelease.tag,
									})
									: $t("plugins.flexibleLayouts.firmwareChanges.preflight.none", { from: preflight.report.from, tag: selectedRelease.tag }) }}
							</div>
							<div class="text-medium-emphasis">
								{{ $t("plugins.flexibleLayouts.firmwareChanges.preflight.coverage", {
									checked: preflight.report.totals.eventsCheckable, more: preflight.report.totals.eventsUndetectable,
								}) }}
							</div>
							<v-btn v-if="preflightSummary.lines > 0" size="x-small" variant="tonal" class="mt-1"
								   @click="preflightOpen = true">
								{{ $t("plugins.flexibleLayouts.firmwareChanges.preflight.review") }}
							</v-btn>
						</template>
					</div>

					<!-- Direct source (gloomyandy): matching files fetched automatically, ready to send. -->
					<template v-if="selectedRelease && activeSource?.id === 'gloomyandy'">
						<div v-if="findError" class="fuw-error text-caption mt-1 flex-shrink-0">{{ findError }}</div>
						<div v-else-if="matchedFiles.length" class="fuw-match text-caption mt-1 flex-shrink-0">
							{{ $t("plugins.flexibleLayouts.firmwareUpdate.foundFiles", { files: matchedFiles.map((f) => f.name).join(", ") }) }}
						</div>
						<v-btn v-if="matchedFiles.length" block class="mt-1 flex-shrink-0" color="warning" :loading="uploading"
							   @click="openConfirmFetch">
							{{ $t("plugins.flexibleLayouts.firmwareUpdate.fetchAndPrepare") }}
						</v-btn>
					</template>

					<!-- Duet3D: release assets aren't directly downloadable by browser JS (CORS) - every
						 matched board file gets its own download link, then hand the downloaded file(s) back
						 in together (DWC's own controller sorts out which board each belongs to). -->
					<template v-else-if="selectedRelease && activeSource?.id === 'duet3d'">
						<div v-if="findError" class="fuw-error text-caption mt-1 flex-shrink-0">{{ findError }}</div>
						<template v-else-if="matchedFiles.length">
							<v-btn v-for="f in matchedFiles" :key="f.name" block variant="tonal" class="mt-1 flex-shrink-0"
								   :href="f.url" target="_blank" rel="noreferrer" prepend-icon="mdi-download">
								{{ $t("plugins.flexibleLayouts.firmwareUpdate.downloadAsset", { name: f.name }) }}
							</v-btn>
							<div class="text-caption text-medium-emphasis mt-1">{{ $t("plugins.flexibleLayouts.firmwareUpdate.manualStepHelp") }}</div>
							<v-file-input v-model="pickedFiles" density="compact" variant="outlined" hide-details multiple
										  class="mt-1" :label="$t('plugins.flexibleLayouts.firmwareUpdate.pickFiles')" />
							<v-btn v-if="pickedFilesArray.length" block class="mt-1 flex-shrink-0" color="warning" :loading="uploading"
								   @click="openConfirmUpload">
								{{ $t("plugins.flexibleLayouts.firmwareUpdate.prepare") }}
							</v-btn>
						</template>
					</template>

					<!-- DWC self-update: exactly one asset, no per-board matching involved. -->
					<template v-else-if="selectedRelease && activeSource?.id === 'dwc'">
						<div v-if="findError" class="fuw-error text-caption mt-1 flex-shrink-0">{{ findError }}</div>
						<template v-else-if="suggestedAsset">
							<v-btn block variant="tonal" class="mt-1 flex-shrink-0" :href="suggestedAsset.url" target="_blank" rel="noreferrer"
								   prepend-icon="mdi-download">
								{{ $t("plugins.flexibleLayouts.firmwareUpdate.downloadAsset", { name: suggestedAsset.name }) }}
							</v-btn>
							<div class="text-caption text-medium-emphasis mt-1">{{ $t("plugins.flexibleLayouts.firmwareUpdate.manualStepHelp") }}</div>
							<v-file-input v-model="pickedFiles" density="compact" variant="outlined" hide-details multiple
										  class="mt-1" :label="$t('plugins.flexibleLayouts.firmwareUpdate.pickFiles')" />
							<v-btn v-if="pickedFilesArray.length" block class="mt-1 flex-shrink-0" color="warning" :loading="uploading"
								   @click="openConfirmUpload">
								{{ $t("plugins.flexibleLayouts.firmwareUpdate.prepare") }}
							</v-btn>
						</template>
					</template>
				</template>
			</template>
		</template>

		<!-- Lets the operator untick any file they don't want touched before it's actually fetched/sent -
			 neither DWC's own FirmwareUpdateDialog (an all-or-nothing yes/no) nor the raw matched-file
			 list above offers that, and a mixed rig can easily match more boards than intended. -->
		<FirmwareConfirmFilesDialog v-model="confirmFilesOpen" :files="pendingFiles" :notice="preflightNotice" @confirm="confirmFilesProceed" />
		<FirmwareChangesDialog v-model="preflightOpen" preflight :report="preflight?.state === 'done' ? preflight.report : null" />

		<!-- DWC's own firmware dialogs (from DuetWebControl/components, DWC's externalised public
			 component palette - see the script section's doc comment). -->
		<FirmwareUpdateDialog v-model:shown="controller.firmwareDialog.shown" :plan="controller.firmwareDialog.plan"
							   @confirmed="controller.onFirmwareUpdateConfirmed" @cancelled="controller.onFirmwareUpdateCancelled" />
		<ConfigUpdatedDialog v-model:shown="controller.configUpdatedDialog.shown" />
	</div>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref } from "vue";

import type { ImpactReport } from "dwc-gcode-core";

import i18n from "@/i18n";
import { useMachineStore } from "@/stores/machine";
import { LogLevel, useUiStore } from "@/stores/ui";

import type { Widget } from "../model/document";
import FirmwareChangesDialog from "../firmwareChanges/FirmwareChangesDialog.vue";
import { runFirmwareScan } from "../model/firmware/changeCheck";
import { planFor, summaryOf } from "../model/firmware/changePlan";
import { mainBoardFirmwareVersion, normaliseFirmwareVersion } from "../model/firmware/changeState";
import { setPreflightTarget } from "../model/firmware/impactRange";
import { duet3dSource } from "../model/firmware/duet3dSource";
import { dwcSource, selectDwcAsset } from "../model/firmware/dwcSource";
import { gloomyandySource } from "../model/firmware/gloomyandySource";
import {
	boardsNeedingOtherSource, looksLikeGloomyandyFirmware, matchAllBoardFiles,
	type FirmwareCandidateFile, type FirmwareRelease, type FirmwareSource,
} from "../model/firmware/sources";
import { evaluateFirmwareUpdate } from "../model/firmware/updateNotify";
import { resolveOmPath } from "../util/omPath";
import { WIDGET_PATCH_KEY } from "../util/widgetPatch";
import FirmwareConfirmFilesDialog from "./FirmwareConfirmFilesDialog.vue";

// Static imports, deliberately NOT dynamic import(): Rollup's `external` marking (build-plugin.js's
// PLUGIN_GLOBALS/the @/composables regex) only rewrites STATIC import bindings to `window.DWC.*`
// references - a dynamic `import("@/composables/...")` call is left in the output bundle verbatim as
// a real, unrewritten specifier string, which the browser then tries to resolve natively and fails
// ("Failed to resolve module specifier") - confirmed by inspecting the actual built bundle, not just
// theorised. Static imports of both these paths ARE correctly externalised at build time, and
// dwc-plugin-test-kit's stub map covers both for `npm test` (as of v0.2.5/v0.2.6), so there's no
// remaining reason to defer either import.
import { ConfigUpdatedDialog, FirmwareUpdateDialog } from "DuetWebControl/components";
import { useFirmwareInstallController } from "@/composables/useFirmwareInstallController";

type SourceId = "duet3d" | "gloomyandy36" | "gloomyandy37" | "dwc";

const props = defineProps<{ widget: Extract<Widget, { type: "firmwareUpdate" }>; overrideColor?: string }>();
const machineStore = useMachineStore();
const uiStore = useUiStore();
const patch = inject(WIDGET_PATCH_KEY, null);

// Safe to create eagerly: the controller only sets up reactive dialog state here - it never touches
// the board until runFirmwareUpload() is actually called from a real operator action below.
const controller = useFirmwareInstallController();

// Firmware must never be touched while the machine is doing anything else - conservative on
// purpose (better to refuse a legitimate update than let one race a running job).
const FIRMWARE_BUSY_STATUSES = new Set([
	"starting", "updating", "processing", "simulating", "pausing", "paused", "held",
	"resuming", "cancelling", "busy", "changingTool", "halted",
]);

interface RawBoard {
	canAddress?: number | null; shortName?: string; name?: string; firmwareVersion?: string;
	firmwareFileName?: string; iapFileNameSD?: string | null; iapFileNameSBC?: string | null;
	wifiFirmwareFileName?: string | null; firmwareName?: string;
}

const boards = computed<Array<RawBoard>>(() => {
	const arr = resolveOmPath(machineStore.model, "boards");
	return Array.isArray(arr) ? (arr as Array<RawBoard | null>).filter((b): b is RawBoard => !!b) : [];
});
const main = computed<RawBoard | null>(() => boards.value.find((b) => b.canAddress === 0) ?? boards.value[0] ?? null);
const isSbc = computed(() => resolveOmPath(machineStore.model, "sbc") !== null);
// Same heuristic DWC's own useFirmwareInstall.ts uses internally (mainboardIsGenuineDuet: name
// includes "Duet") - deliberately DIFFERENT from detectedSourceId()'s stm32-in-firmwareName test
// below, which answers "which release tree has this board's binary" (a source-selection question);
// this one answers "is flashing this board's own firmware file via M997 S0 actually safe right now"
// (a safety question), and the two need not agree on every edge case.
const mainboardIsGenuineDuet = computed(() => (main.value?.name ?? "").includes("Duet"));
// The wiki explicitly documents uploading a firmware file and running M997 S0 as unsafe for a genuine
// Duet mainboard while running via an attached SBC ("may leave your board in an unresponsive state") -
// RRF 3.5+'s own recommended path is M997 S2 (DSF/apt update) instead. This does NOT apply to a
// gloomyandy-firmware board in SBC mode (it has its own SBC-specific IAP binaries, matched via
// iapFileNameSBC below) or to a DWC-only update (never M997 at all - see dwcSource.ts).
const blockSbcDuetFlow = computed(() => isSbc.value && mainboardIsGenuineDuet.value);
const machineStatus = computed<string>(() => {
	const s = resolveOmPath(machineStore.model, "state.status");
	return typeof s === "string" ? s : "";
});
const machineBusy = computed(() => FIRMWARE_BUSY_STATUSES.has(machineStatus.value));

// Auto-detect the source from the board's own reported firmware name (established this session:
// gloomyandy's STM32 port reports "STM32" in firmwareName, unlike a genuine Duet3 board) and, for an
// STM32 board, its running version's major.minor (a 3.7.x report picks the 3.7-dev branch, anything
// else defaults to 3.6-dev) - getting the branch right matters more now that the auto-check below
// drives an unattended notification, not just a manual-browse default. A manual override is always
// available - a genuine board owner testing a fork build, or vice versa, should never be blocked
// from picking the other source themselves.
function detectedSourceId(): SourceId {
	const name = main.value?.firmwareName ?? "";
	if (!looksLikeGloomyandyFirmware(name)) { return "duet3d"; }
	const m = (main.value?.firmwareVersion ?? "").match(/^(\d+)\.(\d+)/);
	return (m && Number(m[1]) === 3 && Number(m[2]) >= 7) ? "gloomyandy37" : "gloomyandy36";
}
function sourceForId(id: SourceId): FirmwareSource {
	if (id === "gloomyandy36") { return gloomyandySource("v3.6-dev"); }
	if (id === "gloomyandy37") { return gloomyandySource("v3.7-dev"); }
	if (id === "dwc") { return dwcSource; }
	return duet3dSource;
}
const sourceId = ref<SourceId>(props.widget.sourceId ?? detectedSourceId());
const sourceItems = [
	{ title: "Duet3D (official)", value: "duet3d" },
	{ title: "gloomyandy fork (RRF 3.6)", value: "gloomyandy36" },
	{ title: "gloomyandy fork (RRF 3.7)", value: "gloomyandy37" },
	{ title: "DuetWebControl (official)", value: "dwc" },
];
const activeSource = computed<FirmwareSource>(() => sourceForId(sourceId.value));

// Hint for the hybrid case DWC's own single-source-per-machine model doesn't otherwise surface: a
// genuine Duet mainboard with a gloomyandy-firmware CAN toolboard attached (or vice versa) needs
// files from BOTH release trees, but only one is ever browsed at a time - name the boards the
// currently active source's tree will never contain a file for, rather than silently skipping them.
const otherSourceBoardNames = computed(() => {
	if (activeSource.value.id === "dwc") { return []; } // not a board-firmware source at all
	return boardsNeedingOtherSource(boards.value, activeSource.value.id === "gloomyandy");
});

const releases = ref<Array<FirmwareRelease>>([]);
const listing = ref(false);
const listError = ref("");
const includePrereleases = ref(props.widget.includePrereleases ?? false);
const offeredReleases = computed(() => releases.value.filter((r) => includePrereleases.value || !r.prerelease).slice(0, 15));

function onSourceChanged(): void {
	patch?.({ sourceId: sourceId.value });
	releases.value = [];
	selectedRelease.value = null;
	preflightToken++;
	preflight.value = null;
	setPreflightTarget(null);
	matchedFiles.value = [];
	suggestedAsset.value = null;
	// Previously only the "Include betas" checkbox happened to call loadReleases() (via
	// onChannelChanged) - switching source cleared the list but never refetched it, so the table
	// looked empty until the operator toggled that checkbox for an unrelated reason.
	void loadReleases();
}

function onChannelChanged(): void {
	patch?.({ includePrereleases: includePrereleases.value });
	void loadReleases();
}

async function loadReleases(): Promise<void> {
	listing.value = true;
	listError.value = "";
	try {
		releases.value = await activeSource.value.listReleases();
	} catch (e) {
		listError.value = (e as Error)?.message ?? String(e);
	} finally {
		listing.value = false;
	}
}

const selectedRelease = ref<FirmwareRelease | null>(null);
const findingFiles = ref(false);
const findError = ref("");
const matchedFiles = ref<Array<FirmwareCandidateFile>>([]);
const suggestedAsset = ref<FirmwareCandidateFile | null>(null);

// --- Pre-flight: which of the user's own files use something that changes in the selected release ----------------------------
// Uses the same scan as the firmware-change report (model/firmware/changeScan.ts, cached by size + modified time) but never
// touches the baseline: nothing has changed yet, so there is nothing to mark as reviewed. It also points the editor's
// "changed since" squiggles at the same range (setPreflightTarget) while a release is selected.
type Preflight =
	| { state: "checking" }
	| { state: "cannot" }
	| { state: "unavailable" }
	| { state: "done"; report: ImpactReport };
const preflight = ref<Preflight | null>(null);
/** What the scan says needs changing for the selected release (the dialog's own list, not every line that touches a changed command). */
const preflightSummary = computed(() => (preflight.value?.state === "done" ? summaryOf(planFor(preflight.value.report)) : { lines: 0, files: 0, events: 0 }));
const preflightOpen = ref(false);
let preflightToken = 0;

async function runPreflight(release: FirmwareRelease): Promise<void> {
	const token = ++preflightToken;
	// Only for board firmware: a DuetWebControl release is a different version line that says nothing about G-code.
	const target = activeSource.value.id === "dwc" ? null : normaliseFirmwareVersion(release.tag);
	const running = mainBoardFirmwareVersion(machineStore.model);
	setPreflightTarget(null);
	if (activeSource.value.id === "dwc") { preflight.value = null; return; }
	if (target === null || running === null) { preflight.value = { state: "cannot" }; return; }
	preflight.value = { state: "checking" };
	setPreflightTarget(target);
	try {
		const report = await runFirmwareScan(running, target, { requireIdle: true, quiet: true });
		if (token !== preflightToken) { return; } // a newer selection superseded this one
		preflight.value = report === null ? { state: "unavailable" } : { state: "done", report };
	} catch {
		if (token === preflightToken) { preflight.value = { state: "unavailable" }; }
	}
}
onBeforeUnmount(() => { preflightToken++; setPreflightTarget(null); });

/** The warning shown in the confirm step: only when the scan found something, never a reassurance. */
const preflightNotice = computed(() => {
	const p = preflight.value;
	if (p?.state !== "done" || preflightSummary.value.lines === 0) { return ""; }
	return i18n.global.t("plugins.flexibleLayouts.firmwareChanges.preflight.found", {
		lines: preflightSummary.value.lines, files: preflightSummary.value.files, from: p.report.from, tag: p.report.to,
	});
});

async function selectRelease(release: FirmwareRelease): Promise<void> {
	selectedRelease.value = release;
	matchedFiles.value = [];
	suggestedAsset.value = null;
	findError.value = "";
	void runPreflight(release);

	// DWC updates aren't matched against any board's firmwareFileName at all - the release just has
	// one asset per connection mode (see dwcSource.ts).
	if (activeSource.value.id === "dwc") {
		findingFiles.value = true;
		try {
			const files = await activeSource.value.listFiles(release);
			suggestedAsset.value = selectDwcAsset(files, isSbc.value);
			if (!suggestedAsset.value) {
				findError.value = uiT("notFound", { release: release.tag });
			}
		} catch (e) {
			findError.value = (e as Error)?.message ?? String(e);
		} finally {
			findingFiles.value = false;
		}
		return;
	}

	const board = main.value;
	if (!board?.firmwareFileName) {
		findError.value = uiT("noFirmwareFileName");
		return;
	}
	findingFiles.value = true;
	try {
		const files = await activeSource.value.listFiles(release);

		// Every configured board (main AND every CAN-connected expansion/toolboard) gets its own file
		// matched, not just the main one - both duet3d and gloomyandy ship one loose asset per board
		// (confirmed live against a real Duet3D/RepRapFirmware release: Duet3Firmware_MB6HC.bin,
		// _EXP3HC.bin, _TOOL1LC.bin etc. as separate assets, not bundled). This is what makes a mixed
		// rig actually work - e.g. a gloomyandy-firmware mainboard with a genuine Duet3D CAN expansion
		// board (or the reverse): switching source to the board's OWN family now finds and offers ITS
		// file even though the main board doesn't match anything in that release at all. Previously
		// this only ever looked at the main board, silently never offering the other board's update.
		// In SBC mode this matches iapFileNameSBC instead of iapFileNameSD; WiFi module firmware is
		// only matched outside SBC mode, per the wiki's "standalone only" note on M997 S1.
		let matched = matchAllBoardFiles(boards.value, files, { isSbc: isSbc.value, includeWifi: !isSbc.value });
		if (!matched.length && activeSource.value.id === "duet3d") {
			// Defensive fallback for a release format Duet3D isn't currently using (no loose per-board
			// assets, only a combined bundle) - DWC's own planFiles() sorts out what's actually inside
			// it once the file comes back in, the same as it would for a drag-and-drop.
			const bundle = files.find((f) => /firmware/i.test(f.name) && /\.zip$/i.test(f.name) && !/duetwebcontrol/i.test(f.name));
			if (bundle) { matched = [bundle]; }
		}
		if (!matched.length) {
			findError.value = uiT("notFound", { release: release.tag });
			return;
		}
		matchedFiles.value = matched;
	} catch (e) {
		findError.value = (e as Error)?.message ?? String(e);
	} finally {
		findingFiles.value = false;
	}
}

function uiT(key: string, args?: Record<string, unknown>): string {
	return i18n.global.t(`plugins.flexibleLayouts.firmwareUpdate.${key}`, args ?? {});
}

// --- Background "is a newer release available" notification ---------------------------------------
// Throttled (~24h) per source, so switching source doesn't inherit a stale "already checked" flag
// from a different one, and never crosses branches (a gloomyandy36-detected board is only ever
// compared against v3.6-dev releases, never offered a v3.7-dev tag as a routine "update") - that's a
// branch migration, not a patch update, and stays a manual-browse-only discovery.
const FIRMWARE_UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const LS_PREFIX = "flexibleLayouts.firmwareUpdateCheck.";
const availableUpdate = ref<{ sourceId: SourceId; tag: string; htmlUrl?: string } | null>(null);

function ls(): Storage | null {
	try { return window.localStorage; } catch { return null; }
}

// Guards the whole read, not just the property access - Safari private browsing (and, incidentally,
// this project's own test environment) can expose a `localStorage` object that THROWS on actual use
// (getItem/setItem) rather than on the property access itself, which ls()'s own try/catch doesn't
// cover on its own.
function lsGet(store: Storage | null, key: string): string | null {
	try { return store?.getItem(key) ?? null; } catch { return null; }
}
function lsSet(store: Storage | null, key: string, value: string): void {
	try { store?.setItem(key, value); } catch { /* best-effort only */ }
}

async function checkForFirmwareUpdate(): Promise<void> {
	// Always targets detectedSourceId(), never whatever the manual browse dropdown currently has
	// selected - a manual override for interactive browsing must not silently drive the automatic
	// banner against a mismatched source.
	const detected = detectedSourceId();
	const version = main.value?.firmwareVersion;
	if (!version || isSbc.value || machineBusy.value) {
		return;
	}
	const store = ls();
	const lastCheckKey = `${LS_PREFIX}lastCheck.${detected}`;
	const last = Number(lsGet(store, lastCheckKey) || 0);
	if (Date.now() - last < FIRMWARE_UPDATE_CHECK_INTERVAL_MS) {
		return;
	}
	try {
		const offered = (await sourceForId(detected).listReleases())
			.filter((r) => includePrereleases.value || !r.prerelease);
		lsSet(store, lastCheckKey, String(Date.now()));
		const latest = offered[0] ?? null;
		const result = evaluateFirmwareUpdate({ runningFirmwareVersion: version, latestTag: latest?.tag ?? null });
		if (result.updateAvailable && latest) {
			const dismissed = lsGet(store, `${LS_PREFIX}dismissed.${detected}`);
			if (dismissed !== latest.tag) {
				availableUpdate.value = { sourceId: detected, tag: latest.tag, htmlUrl: latest.htmlUrl };
			}
		}
	} catch {
		// A background check failing (offline, rate-limited) must never surface as an error toast.
	}
}

function dismissAvailableUpdate(): void {
	if (availableUpdate.value) {
		lsSet(ls(), `${LS_PREFIX}dismissed.${availableUpdate.value.sourceId}`, availableUpdate.value.tag);
	}
	availableUpdate.value = null;
}

async function viewAvailableUpdate(): Promise<void> {
	const found = availableUpdate.value;
	if (!found) { return; }
	sourceId.value = found.sourceId;
	patch?.({ sourceId: found.sourceId });
	availableUpdate.value = null;
	await loadReleases();
	const release = releases.value.find((r) => r.tag === found.tag);
	if (release) {
		await selectRelease(release);
	}
}

onMounted(() => { void checkForFirmwareUpdate(); });

// --- Confirm-before-send, with per-file deselection --------------------------------------------
// Neither DWC's own FirmwareUpdateDialog (a plain yes/no over a pre-built plan) nor the raw
// matched-file list lets the operator drop a file they don't actually want touched - genuinely
// useful now that a mixed rig can match more than one board's file at once. FirmwareConfirmFilesDialog
// is a lightweight name-based checklist shown BEFORE the real fetch/upload call, not a replacement
// for DWC's dialog (which still runs afterwards once files are actually handed to the controller).
const confirmFilesOpen = ref(false);
const confirmFilesKind = ref<"fetch" | "upload">("fetch");
const pendingFiles = ref<Array<string>>([]);

function openConfirmFetch(): void {
	confirmFilesKind.value = "fetch";
	pendingFiles.value = matchedFiles.value.map((f) => f.name);
	confirmFilesOpen.value = true;
}
function openConfirmUpload(): void {
	confirmFilesKind.value = "upload";
	pendingFiles.value = pickedFilesArray.value.map((f) => f.name);
	confirmFilesOpen.value = true;
}
function confirmFilesProceed(keptNames: Array<string>): void {
	const keep = new Set(keptNames);
	if (confirmFilesKind.value === "fetch") {
		void downloadAndUpload(matchedFiles.value.filter((f) => keep.has(f.name)));
	} else {
		void uploadPicked(pickedFilesArray.value.filter((f) => keep.has(f.name)));
	}
}

const uploading = ref(false);
async function downloadAndUpload(files: Array<FirmwareCandidateFile>): Promise<void> {
	uploading.value = true;
	try {
		const fetched = await Promise.all(files.map(async (f) => {
			const res = await fetch(f.url);
			if (!res.ok) { throw new Error(`Download of ${f.name} failed (${res.status})`); }
			const blob = await res.blob();
			return new File([blob], f.name, { type: "application/octet-stream" });
		}));
		await controller.runFirmwareUpload(fetched);
	} catch (e) {
		uiStore.makeNotification(LogLevel.error, "Firmware", (e as Error)?.message ?? String(e));
	} finally {
		uploading.value = false;
	}
}

const pickedFiles = ref<Array<File> | File | null>(null);
// Vuetify's v-file-input model type is `File[] | File | null` regardless of the `multiple` prop.
const pickedFilesArray = computed<Array<File>>(() => {
	const v = pickedFiles.value;
	return v ? (Array.isArray(v) ? v : [v]) : [];
});
async function uploadPicked(files: Array<File>): Promise<void> {
	if (!files.length) { return; }
	uploading.value = true;
	try {
		await controller.runFirmwareUpload(files);
	} catch (e) {
		uiStore.makeNotification(LogLevel.error, "Firmware", (e as Error)?.message ?? String(e));
	} finally {
		uploading.value = false;
	}
}

// --- SBC-mode DSF/RRF package update (genuine Duet mainboard only) ---------------------------------
// RRF 3.5+'s own recommended path when running via an attached SBC: M997 S2, optionally with F"<feed>"
// to pick an update channel (e.g. "stable", "unstable") - see the wiki's SBC_setup.md. No file
// matching/upload involved at all, unlike every other action on this widget.
const dsfFeed = ref("");
const dsfUpdating = ref(false);
async function updateDsf(): Promise<void> {
	dsfUpdating.value = true;
	try {
		const feed = dsfFeed.value.trim();
		await machineStore.sendCode(feed ? `M997 S2 F"${feed}"` : "M997 S2");
	} catch (e) {
		uiStore.makeNotification(LogLevel.error, "Firmware", (e as Error)?.message ?? String(e));
	} finally {
		dsfUpdating.value = false;
	}
}
</script>

<style scoped>
.fuw-root { min-height: 0; }
.fuw-label { font-size: 0.8em; font-weight: 600; opacity: 0.85; }
.fuw-board { line-height: 1.4; }
.fuw-warn { color: rgb(var(--v-theme-warning)); }
.fuw-error { color: rgb(var(--v-theme-error)); }
.fuw-source { max-width: 220px; }
.fuw-releases { min-height: 0; overflow-y: auto; }
.fuw-release-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 3px 4px; border-radius: 4px; }
.fuw-release-selected { background: rgba(var(--v-theme-primary), 0.08); }
.fuw-release-main { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.fuw-match { color: rgb(var(--v-theme-success)); }
.fuw-hint { color: rgb(var(--v-theme-info)); }
</style>
