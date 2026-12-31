<template>
	<div class="exp-root fill-height d-flex flex-column">
		<!-- One grid for both panes: row 1 the tab strips, row 2 the content, columns the two panes and the divider.
			 Every tab's content is a direct child of it (below), placed in a column by an inline style, so a tab that
			 changes pane only changes `grid-column` - it is never re-parented, and its editor is never unmounted.
			 (Vue cannot move a component between two parents: nesting each pane's tabs in that pane's own element
			 would remount the editor on every drag, split and collapse, losing the edits, undo history and scroll.) -->
		<div ref="panesEl" class="exp-panes flex-grow-1" :style="{ gridTemplateColumns }">
			<!-- A tab strip per pane (shown once there's more than one tab): a tab per open file/browser + new-tab "+". -->
			<div v-for="group in session.groups" :key="`strip-${group.id}`" class="exp-strip"
				 :style="{ gridColumn: columnOf(group.id) }" @dragover.prevent @drop="onTabDrop($event, group.id)">
				<v-toolbar v-if="tabs.length > 1" density="compact" color="surface" class="flex-shrink-0">
					<v-tabs :model-value="group.activeTabId" align-tabs="start" show-arrows density="compact" class="flex-grow-1"
							@update:model-value="onTabsInput">
						<v-tab v-for="tab in tabsIn(group.id)" :key="tab.id" :value="tab.id" class="text-none"
							   :color="tab.dirty ? 'warning' : undefined" :title="tabPath(tab)" draggable="true"
							   @dragstart="onTabDragStart($event, tab.id)" @dragend="onTabDragEnd"
							   @dragover="onTabDragOver($event, tab)" @drop="onDropOnTab($event, tab)"
							   @mousedown.middle.prevent="closeTab(tab.id)" @click="focusTab(tab.id)">
							<v-icon size="small" class="mr-2">{{ tab.kind === 'editor' ? 'mdi-file-document-edit' : 'mdi-folder' }}</v-icon>
							<span class="exp-tab-label text-truncate">{{ tabLabel(tab) }}{{ tab.dirty ? " *" : "" }}</span>
							<v-chip v-if="parentPill(tab)" size="x-small" variant="tonal" class="ml-2" :title="tabPath(tab)">
								{{ parentPill(tab) }}
							</v-chip>
							<v-btn variant="text" size="small" density="comfortable" icon class="ml-2"
								   :disabled="isLastDirectoryTab(tab)"
								   :title="$t('list.explorer.closeTab')" @click.stop="closeTab(tab.id)">
								<v-icon size="20">mdi-close</v-icon>
							</v-btn>
						</v-tab>
					</v-tabs>
					<v-btn variant="text" icon :title="$t('list.explorer.newTab')" @click="addBrowserTab">
						<v-icon>mdi-plus</v-icon>
					</v-btn>
					<v-btn v-if="!split && canSplitPanes" variant="text" icon data-explorer-split
						   :title="$t('plugins.flexibleLayouts.files.splitRight')" @click="onSplit">
						<v-icon>mdi-dock-right</v-icon>
					</v-btn>
					<v-btn v-if="group.id === 2" variant="text" icon data-explorer-close-split
						   :title="$t('plugins.flexibleLayouts.files.closeSplit')" @click="onCloseSplit">
						<v-icon>mdi-dock-left</v-icon>
					</v-btn>
				</v-toolbar>
			</div>

			<!-- An empty drop target under each pane, so a pane whose tab is a file list still takes a dragged tab. -->
			<div v-for="group in session.groups" :key="`body-${group.id}`" class="exp-body"
				 :style="{ gridColumn: columnOf(group.id) }" @dragover.prevent @drop="onTabDrop($event, group.id)" />

			<!-- Every tab, flat and in a fixed (id) order. No `eager`: an editor is mounted on demand (below), so N open
				 files don't mean N live Monaco instances (~3.8 MB of chunk plus per-instance model/DOM). -->
			<div v-for="tab in slotTabs" :key="tab.id" v-show="isShowing(tab)" class="exp-slot"
				 :data-tab-id="tab.id" :style="{ gridColumn: columnOf(paneOf(tab)) }"
				 @dragover.prevent @drop="onTabDrop($event, paneOf(tab))" @focusin="focusTab(tab.id)">
				<div class="exp-slot-fill">
					<template v-if="booted.has(tab.id)">
						<!-- Editor tab: whichever editor loads/saves the file itself. -->
						<div v-if="tab.kind === 'editor' && tab.filename" class="exp-editor-col d-flex flex-column fill-height">
							<!-- A 12864 menu file can be checked as you go: a preview of the display it configures.
								 In the new editor it follows the unsaved buffer (`live-text`); DWC's Monaco exposes no
								 text, so a menu file that still opens there shows what is on the SD card and is re-read
								 whenever the file is saved. -->
							<div v-if="isMenuFile(tab.filename)" class="exp-menu-bar flex-shrink-0 d-flex align-center px-2">
								<v-btn size="small" variant="text" :color="tab.preview ? 'primary' : undefined" prepend-icon="mdi-monitor"
									   :title="$t('plugins.flexibleLayouts.display12864.toggleHelp')" @click="tab.preview = !tab.preview">
									{{ $t("plugins.flexibleLayouts.display12864.toggle") }}
								</v-btn>
							</div>
							<div class="exp-editor-row d-flex flex-grow-1">
								<div class="exp-editor-main flex-grow-1">
									<!-- Only a SHOWING editor stays mounted (one per pane, so two when split), so N open
										 files no longer mean N live editors. A tab with unsaved edits is deliberately kept
										 mounted even when hidden - unmounting it would throw those edits away. -->
									<GcodeCmEditor v-if="(isShowing(tab) || tab.dirty) && usesNewEditor(tab)"
												   :ref="(el: unknown) => bindEditorRef(tab.id, el)"
												   :filename="tab.filename" :draft="tab.draft"
												   @dirty="onEditorDirty(tab, $event)" @stash="tab.draft = $event"
												   													   @live-text="tab.liveText = $event" @saved="onEditorSaved(tab)"
													   @open-directory="openBrowserTab" @loaded="focusEditor(tab.id)" />
									<component :is="monacoEditor" v-else-if="isShowing(tab) || tab.dirty"
											   :ref="(el: unknown) => bindEditorRef(tab.id, el)"
											   											   :filename="tab.filename" @dirty="onEditorDirty(tab, $event)"
											   @saved="onEditorSaved(tab)" @open-directory="openBrowserTab" />
								</div>
								<aside v-if="tab.preview && isMenuFile(tab.filename) && isShowing(tab)" class="exp-menu-preview pa-2">
									<Display12864Emulator :menu="basename(tab.filename)" :reload-key="tab.saves ?? 0" :overrides="menuOverrides" />
								</aside>
							</div>
						</div>
						<!-- Browser tab: file-click opens the file in a new editor tab (not the page). -->
						<component :is="fileList" v-else v-model:directory="tab.directory" :options="optionsFor(tab)"
								   :root-directory="rootOf(tab)" :root-label="volumeCaption(volumeOf(tab))"
								   no-items-text="list.baseFileList.noFiles" no-view-mode
								   :firmware-aware="isFirmwareContext(tab.directory)"
								   @file-click="onFileClick" @file-edit="open" @file-run-macro="askRunMacro"
								   @file-simulate="simulate">
							<template #progress>
								<v-progress-linear v-if="thumbnails.busy.value" height="2" indeterminate />
							</template>
							<template #nameIcon="slotProps">
								<component :is="thumbnailCell" :item="slotProps.item" :tile="slotProps.tile === true" />
							</template>
							<template v-if="availableVolumes.length > 1" #upload-prepend>
								<v-menu>
									<template #activator="{ props: activatorProps }">
										<v-btn v-bind="activatorProps" variant="text" icon="mdi-sd" :title="$t('list.explorer.volume')" />
									</template>
									<v-list density="compact">
										<v-list-item v-for="vol in availableVolumes" :key="vol" :active="volumeOf(tab) === vol"
													 :title="volumeCaption(vol)" @click="tab.directory = Path.volumeRoot(vol)" />
									</v-list>
								</v-menu>
							</template>
							<template v-if="tabs.length === 1" #actions>
								<v-btn variant="text" icon :title="$t('list.explorer.newTab')" @click="addBrowserTab">
									<v-icon>mdi-plus</v-icon>
								</v-btn>
							</template>
						</component>
					</template>
				</div>
			</div>

			<div v-if="split" class="exp-divider" :class="{ 'exp-divider--dragging': dragging }"
				 @pointerdown="onDividerPointerDown" @pointermove="onDividerPointerMove"
				 @pointerup="onDividerPointerUp" @pointercancel="onDividerPointerUp" />
		</div>
	</div>

	<component :is="confirmDialog" v-model:shown="prompt.shown" :title="prompt.title" :prompt="prompt.text" icon="mdi-play"
			   @confirmed="confirmPrompt">
		<template #extra-actions>
			<v-btn variant="text" type="button" data-explorer-prompt-edit @click="editFromPrompt">
				<v-icon class="mr-1">mdi-file-document-edit</v-icon>
				{{ $t("list.fileList.edit") }}
			</v-btn>
		</template>
	</component>
	<component :is="configUpdatedDialog" v-model:shown="resetPromptShown" />

	<!-- Closing a dirty tab asks first, rather than silently discarding edits. -->
	<v-dialog :model-value="pendingCloseTab !== null" max-width="420" :attach="attach"
			  @update:model-value="onCloseDialogToggle">
		<v-card v-if="pendingCloseTab">
			<v-card-title class="d-flex align-center">
				<v-icon color="warning" class="me-2">mdi-content-save-alert</v-icon>
				{{ $t("plugins.flexibleLayouts.files.closeUnsaved.title") }}
			</v-card-title>
			<v-card-text>
				{{ $t("plugins.flexibleLayouts.files.closeUnsaved.body", { name: tabLabel(pendingCloseTab) }) }}
			</v-card-text>
			<v-card-actions>
				<v-spacer />
				<v-btn variant="text" @click="cancelClose">{{ $t("generic.cancel") }}</v-btn>
				<v-btn variant="text" color="error" @click="discardClose">
					{{ $t("plugins.flexibleLayouts.files.closeUnsaved.discard") }}
				</v-btn>
				<v-btn variant="flat" color="primary" :loading="closingSaving" @click="saveAndClose">
					{{ $t("plugins.flexibleLayouts.files.closeUnsaved.save") }}
				</v-btn>
			</v-card-actions>
		</v-card>
	</v-dialog>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, reactive, ref, resolveComponent, toRef, watch } from "vue";

import type { GroupId } from "dwc-gcode-editor";

import { SETTINGS_SCOPE_KEY } from "@/composables/useComponentSettings";

import i18n from "@/i18n";
import { useMachineStore } from "@/stores/machine";
import { useSettingsStore } from "@/stores/settings";
import { LogLevel, useUiStore } from "@/stores/ui";
import Path from "@/utils/path";

import Display12864Emulator from "./Display12864Emulator.vue";
import GcodeCmEditor from "./GcodeCmEditor.vue";
import { isMenuFile, shouldUseNewGcodeEditor } from "../model/editorPreference";
import type { ExplorerTarget } from "../model/explorerRoute";
import { followExplorerFileEvents } from "../model/explorerFileEvents";
import { useExplorerThumbnails } from "../model/explorerThumbnails";
import {
	activateTab, addTab, canSplit, closeSplitPanes, isShowing as paneIsShowing, isSplit, moveTabToPane, paneOf,
	removeTab as removeFromSession, setPaneRatio, splitPanes,
} from "../model/explorerPanes";
import {
	clearReveal, EXPLORER_PAGE_SESSION, explorerSession, pendingRevealFor, releaseExplorerSession, revealRequest, type ExplorerTab as Tab,
} from "../model/explorerSession";
import { PRINTING_STATUSES } from "../util/printLock";

interface FileItem { name: string; isDirectory?: boolean }
// The subset of GcodeCmEditor.vue's/DWC core's MonacoEditor.vue's exposed surface this panel needs -
// both mirror the same `save(): Promise<boolean>` contract (see GcodeCmEditor.vue's own doc comment).
interface EditorHandle { save: () => Promise<boolean>; focus?: () => void; revealLine?: (line: number) => void }

// `attach` is passed straight through to the close-confirmation `v-dialog`, purely for testability
// (Vuetify teleports dialog content to `<body>` by default, invisible to a `VueWrapper`'s own `find`)
// - see this repo's CLAUDE.md "Testing" section.
const props = defineProps<{
	attach?: boolean | string;
	/**
	 * Something to show right away and whenever it changes: a directory to browse or a file to open.
	 * Used by the replacement Explorer page to honour DWC's `/Explorer/...` deep links; ignored when
	 * omitted (the panel as a plain widget).
	 */
	target?: ExplorerTarget;
	/**
	 * Which remembered session to use (see `model/explorerSession.ts`). Left out, a panel placed on a page
	 * takes its grid item's id, so it keeps its tabs across a trip to another page; a panel that is neither
	 * keyed nor inside a grid item starts empty every time.
	 */
	sessionKey?: string;
}>();
const emit = defineEmits<{
	/** True while a tab has unsaved edits that would be LOST by leaving (a Monaco tab: only the new editor hands its text back). */
	"dirty-change": [dirty: boolean];
	/** What the active tab is showing, for a host that mirrors it in the URL. Fired on mount and on every change. */
	location: [target: ExplorerTarget];
}>();

const fileList = resolveComponent("FileList");
const monacoEditor = resolveComponent("MonacoEditor");
const confirmDialog = resolveComponent("ConfirmDialog");
const configUpdatedDialog = resolveComponent("ConfigUpdatedDialog");
const thumbnailCell = resolveComponent("JobThumbnailCell");

// Narrow casts: only what is read here, and nothing that an older DWC or the test kit may leave out is assumed.
const machineStore = useMachineStore() as unknown as {
	isConnected: boolean;
	model: {
		directories: { gCodes: string; macros: string; system: string; firmware: string };
		volumes?: Array<{ mounted?: boolean; name?: string | null } | null>;
		boards?: Array<{ name?: string } | null>;
		state: { status: string };
	};
	sendCode: (code: string) => Promise<unknown>;
	move: (from: string, to: string) => Promise<unknown>;
};
const uiStore = useUiStore() as unknown as {
	makeNotification: (type: string, title: string, message?: string | null) => unknown;
	modifiedEditorCount?: number;
};
const settingsStore = useSettingsStore() as unknown as { editor?: { configResetPrompt?: "onTabClose" | "onSave" | "disabled" } };
const thumbnails = useExplorerThumbnails(machineStore as never);
followExplorerFileEvents();

// The tabs live in a session that outlives this component (see model/explorerSession.ts): leaving the page
// unmounts the panel, and coming back finds the same tabs, the same active one, the same folders.
const settingsScope = SETTINGS_SCOPE_KEY ? inject(SETTINGS_SCOPE_KEY, null) : null;
const session = explorerSession(props.sessionKey ?? (settingsScope ? `panel:${settingsScope.segments.join("/")}` : null));
onBeforeUnmount(() => releaseExplorerSession(session));
const returning = session.returning;
const tabs = toRef(session, "tabs");
// The nav drawer's Explorer badge, which DWC's own page keeps: only the page's session counts towards it.
if (props.sessionKey === EXPLORER_PAGE_SESSION) {
	watch(() => session.tabs.filter((t) => t.kind === "editor" && t.dirty).length,
		(count) => { uiStore.modifiedEditorCount = count; }, { immediate: true });
}
// The FOCUSED pane's showing tab: what the URL mirrors and where a deep link lands. Write it only through
// `activateTab` (model/explorerPanes.ts), which keeps the per-pane state in step.
const activeTab = toRef(session, "activeTab");

// --- Split view: two tab strips side by side. -------------------------------------------------------------
const split = computed(() => isSplit(session));
const canSplitPanes = computed(() => canSplit(session));
const panesEl = ref<HTMLElement | null>(null);
const dragging = ref(false);

function tabsIn(groupId: GroupId): Array<Tab> { return tabs.value.filter((t) => paneOf(t) === groupId); }
function isShowing(tab: Tab): boolean { return paneIsShowing(session, tab); }
/** The grid column a pane's strip, drop zone and content sit in: 1 alone; 1 and 3 (2 is the divider) when split. */
function columnOf(groupId: GroupId): number { return split.value && groupId === 2 ? 3 : 1; }
const gridTemplateColumns = computed(() => split.value
	? `minmax(0, ${session.splitRatio}fr) 7px minmax(0, ${1 - session.splitRatio}fr)`
	: "minmax(0, 1fr)");
/** Every tab in a fixed order (by id). Moving a tab reorders `tabs`, and a keyed `v-for` follows the order it is
 *  given by moving DOM nodes, which resets an element's scroll position; sorting keeps each editor's element put. */
const slotTabs = computed(() => [...tabs.value].sort((a, b) => a.id - b.id));
// A tab's content is mounted the first time it is shown and then kept (a folder tab keeps its place), like a
// `v-window-item` without `eager` did.
const booted = reactive(new Set<number>());
watch(() => session.groups.map((g) => g.activeTabId), (ids) => {
	for (const id of ids) if (id !== null) booted.add(id);
}, { immediate: true });

function onTabsInput(id: unknown): void {
	if (typeof id === "number") activateTab(session, id);
}
/** Clicking a pane (its tab, or into its editor) focuses it: `v-tabs` says nothing when the tab is already the
 *  selected one, but this pane still has to become the one the URL and a new tab follow. */
function focusTab(id: number): void {
	const tab = tabs.value.find((t) => t.id === id);
	if (tab !== undefined && (session.focusedGroup !== paneOf(tab) || session.activeTab !== id)) activateTab(session, id);
}

const SPLIT_RATIO_KEY = "flexibleLayouts.explorerSplitRatio";
function onSplit(): void {
	splitPanes(session);
	try {
		const stored = Number(localStorage.getItem(SPLIT_RATIO_KEY));
		if (Number.isFinite(stored) && stored > 0) setPaneRatio(session, stored);
	} catch { /* storage unavailable: keep the default */ }
}
function onCloseSplit(): void { closeSplitPanes(session); }

let draggedTabId: number | null = null;
function onTabDragStart(event: DragEvent, id: number): void {
	draggedTabId = id;
	event.dataTransfer?.setData("text/plain", String(id));
}
function onTabDrop(event: DragEvent, groupId: GroupId): void {
	event.preventDefault();
	const raw = event.dataTransfer?.getData("text/plain");
	const fromTransfer = raw ? Number(raw) : NaN;
	const id = Number.isFinite(fromTransfer) ? fromTransfer : draggedTabId;
	draggedTabId = null;
	const tab = tabs.value.find((t) => t.id === id);
	// Dropping on the pane a tab is already in, or on a second pane that does not exist, does nothing.
	if (tab !== undefined && paneOf(tab) !== groupId && (split.value || groupId === 1)) moveTabToPane(session, tab.id, groupId);
}
function onDividerPointerDown(event: PointerEvent): void {
	dragging.value = true;
	(event.target as HTMLElement).setPointerCapture?.(event.pointerId);
}
function onDividerPointerMove(event: PointerEvent): void {
	if (!dragging.value || panesEl.value === null) return;
	const rect = panesEl.value.getBoundingClientRect();
	if (rect.width > 0) setPaneRatio(session, (event.clientX - rect.left) / rect.width);
}
function onDividerPointerUp(): void {
	if (!dragging.value) return;
	dragging.value = false;
	try { localStorage.setItem(SPLIT_RATIO_KEY, String(session.splitRatio)); } catch { /* storage unavailable */ }
}
// Nothing is mounted yet, so what a tab says about its editor is only as true as its stashed text: a tab is
// dirty exactly when it has a draft to bring back. (A Monaco tab has none - its edits went with its editor.)
for (const tab of tabs.value) tab.dirty = tab.draft !== undefined;

function onEditorDirty(tab: Tab, dirty: boolean): void {
	tab.dirty = dirty;
	if (!dirty) tab.draft = undefined; // saved or reverted: nothing left to restore
}

// Keyed by tab id rather than a single "current editor" ref, since a dirty background tab stays
// mounted too (see the template's own comment) and Save-on-close must be able to reach it even when
// it isn't the active tab.
const editorRefs = new Map<number, EditorHandle>();
function bindEditorRef(id: number, el: unknown): void {
	if (el !== null && typeof (el as Partial<EditorHandle>).save === "function") {
		editorRefs.set(id, el as EditorHandle);
		tryReveal();
	} else {
		editorRefs.delete(id);
	}
}

// "Open at line N" from outside (model/explorerSession.ts's `revealRequest`): claimed by whichever editor for that file is mounted
// - now, or when it mounts a moment after the navigation. Monaco has no such method, so its request is simply dropped.
function tryReveal(): void {
	const req = revealRequest.value;
	if (req === null) return;
	const tab = tabs.value.find((t) => t.kind === "editor" && t.filename === req.path);
	const editor = tab ? editorRefs.get(tab.id) : undefined;
	if (!editor || pendingRevealFor(req.path) === null) return;
	clearReveal();
	editor.revealLine?.(req.line);
}
watch(revealRequest, () => tryReveal(), { flush: "post" });

function basename(p: string): string { return p.replace(/\/+$/, "").split("/").pop() || p; }

/** The object model's directories, with RRF's own until it has arrived. */
function directories(): { gCodes: string; macros: string; system: string; firmware: string } {
	return machineStore.model.directories
		?? { gCodes: "0:/gcodes", macros: "0:/macros", system: "0:/sys", firmware: "0:/firmware" };
}

// --- Volumes: each file list is rooted at its own volume, so "up" and the breadcrumbs stop in the right place. -----
const availableVolumes = computed<Array<number>>(() => {
	const volumes = machineStore.model.volumes ?? [];
	const mounted = volumes.map((vol, index) => (vol?.mounted ? index : -1)).filter((index) => index >= 0);
	return volumes.length === 0 ? [0] : mounted;
});
function volumeOf(tab: Tab): number { return Path.getVolume(tab.directory || "0:/"); }
function rootOf(tab: Tab): string { return Path.volumeRoot(volumeOf(tab)); }
function volumeCaption(index: number): string { return machineStore.model.volumes?.[index]?.name || Path.volumeRoot(index); }

/** A file by its name; a folder by its own name, or the volume's at the root. */
function tabLabel(tab: Tab): string {
	if (tab.kind === "editor" && tab.filename) return basename(tab.filename);
	const inside = (tab.directory || "0:/").replace(/^\d+:\//, "").replace(/\/+$/, "");
	return inside === "" ? volumeCaption(volumeOf(tab)) : basename(inside);
}
function tabPath(tab: Tab): string { return (tab.kind === "editor" ? tab.filename : tab.directory) || "0:/"; }
/** Two open files with one name (two `config.g`) get their folder as a pill. */
function parentPill(tab: Tab): string {
	if (tab.kind !== "editor" || !tab.filename) return "";
	const name = basename(tab.filename);
	if (tabs.value.filter((t) => t.kind === "editor" && t.filename && basename(t.filename) === name).length < 2) return "";
	const inside = Path.extractDirectory(tab.filename).replace(/^\d+:\/?/, "").replace(/\/+$/, "");
	return inside === "" ? volumeCaption(Path.getVolume(tab.filename)) : basename(inside);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function optionsFor(tab: Tab): any {
	return { initialDirectory: tab.directory || "0:/", initialFiles: [], decorate: thumbnails.decorate };
}
/** Where firmware files land, so an upload there goes through DWC's install steps, as on the stock page. */
function isFirmwareContext(directory: string | undefined): boolean {
	if (!directory) return false;
	const dirs = directories();
	return Path.equals(directory, "0:/") || Path.isSystemPath(directory, dirs.system) || Path.startsWith(directory, dirs.firmware);
}
onBeforeUnmount(() => thumbnails.cancel());

/** By the file's name, unless the tab was renamed with unsaved edits (see `model/explorerFileEvents.ts`). */
function usesNewEditor(tab: Tab): boolean {
	return tab.newEditor ?? shouldUseNewGcodeEditor(tab.filename!);
}

// --- Macros and print files ask before they run, like DWC's page; "Edit" in that prompt opens them instead. --------
const prompt = reactive({ shown: false, title: "", text: "", path: "", action: "macro" as "macro" | "job" });
function ask(action: "macro" | "job", name: string, path: string): void {
	const key = action === "macro" ? "dialog.runMacro" : "dialog.startJob";
	Object.assign(prompt, {
		shown: true, action, path,
		title: i18n.global.t(`${key}.title`, [name]), text: i18n.global.t(`${key}.prompt`, [name]),
	});
}
function fullPath(item: FileItem, directory: string): string { return `${directory.replace(/\/+$/, "")}/${item.name}`; }
function askRunMacro(item: FileItem, directory: string): void { ask("macro", item.name, fullPath(item, directory)); }
function onFileClick(item: FileItem, directory: string): void {
	const dirs = directories();
	if (item.isDirectory) return;
	if (Path.startsWith(directory, dirs.macros)) askRunMacro(item, directory);
	else if (Path.startsWith(directory, dirs.gCodes) && Path.isGCodePath(item.name, dirs.gCodes)) ask("job", item.name, fullPath(item, directory));
	else open(item, directory);
}
async function send(code: string): Promise<void> {
	try {
		await machineStore.sendCode(code);
	} catch (e) {
		console.warn(e);
	}
}
function confirmPrompt(): void {
	const file = Path.escapeFilename(prompt.path);
	void send(prompt.action === "macro" ? `M98 P"${file}"` : `M32 "${file}"`);
}
function editFromPrompt(): void {
	prompt.shown = false;
	openFile(prompt.path);
}
function simulate(item: FileItem, directory: string): void {
	void send(`M37 P"${Path.escapeFilename(fullPath(item, directory))}"`);
}

// --- After saving config.g (or a non-Duet board.txt): offer the reset, on save or on close as DWC is set. ----------
const resetPromptShown = ref(false);
function warrantsReset(filename: string): boolean {
	if (Path.isConfigFile(filename, directories().system)) return true;
	if (!Path.equals(filename, Path.boardFile)) return false;
	const mainboard = machineStore.model.boards?.[0];
	return !!mainboard && !mainboard.name?.includes("Duet");
}
function showResetPrompt(): void {
	if (!PRINTING_STATUSES.has(machineStore.model.state.status as never)) resetPromptShown.value = true;
}
function onEditorSaved(tab: Tab): void {
	if (!tab.filename || !warrantsReset(tab.filename)) return;
	const when = settingsStore.editor?.configResetPrompt ?? "onTabClose";
	if (when === "onSave") showResetPrompt();
	else if (when === "onTabClose") tab.resetPromptDue = true;
}

function open(item: FileItem, directory: string): void {
	if (item.isDirectory) return; // directories navigate inside the FileList
	openFile(fullPath(item, directory));
}
function openFile(full: string): void {
	const existing = tabs.value.find((t) => t.kind === "editor" && t.filename === full);
	if (existing) {
		activateTab(session, existing.id); // already open (in either pane) - focus it and its pane
		return;
	}
	addTab(session, { kind: "editor", filename: full });
}

// Follow a deep link: open the file in an editor tab, or point a file-browser tab at the directory
// (the active one if it is a browser, else the first browser, so an open editor isn't disturbed).
function applyTarget(target: ExplorerTarget): void {
	if (target.kind === "editor") {
		const slash = target.path.lastIndexOf("/");
		open({ name: target.path.slice(slash + 1) }, target.path.slice(0, slash));
		return;
	}
	const active = tabs.value.find((t) => t.id === activeTab.value && t.kind === "directory");
	const browser = active ?? tabs.value.find((t) => t.kind === "directory");
	if (browser) {
		browser.directory = target.path;
		activateTab(session, browser.id);
	}
}
let firstTarget = true;
watch(() => (props.target ? `${props.target.kind}|${props.target.path}` : ""), () => {
	const first = firstTarget;
	firstTarget = false;
	if (!props.target) return;
	// A bare `/Explorer` (the nav drawer's link) on a return visit means "back to Explorer", not "back to the
	// root of the card": keep what was open, and let `location` below put the URL right.
	if (first && returning && props.target.kind === "directory" && props.target.path === "0:/") return;
	applyTarget(props.target);
}, { immediate: true });

const location = computed<ExplorerTarget | null>(() => {
	const tab = tabs.value.find((t) => t.id === activeTab.value);
	if (!tab) return null;
	return tab.kind === "editor" && tab.filename
		? { kind: "editor", path: tab.filename }
		: { kind: "directory", path: tab.directory || "0:/" };
});
watch(location, (now) => {
	if (now) emit("location", now);
}, { immediate: true });

// The unsaved text of every menu file being edited in an editor that reports it, by file name, for the
// preview to lay over what is on the card - so `main` linking to `listFiles` shows both files' edits.
const menuOverrides = computed<Record<string, string>>(() => {
	const out: Record<string, string> = {};
	for (const tab of tabs.value) {
		if (tab.kind === "editor" && tab.filename && tab.liveText !== undefined && isMenuFile(tab.filename)) {
			out[basename(tab.filename).toLowerCase()] = tab.liveText;
		}
	}
	return out;
});

// Saving a menu file re-reads its preview: dirty -> clean means the editor just wrote it to the card.
// Matched by tab id, not position: closing a tab shifts the ones after it, and that must not read as a save.
watch(() => tabs.value.map((t): [number, boolean] => [t.id, !!t.dirty]), (now, before) => {
	const wasDirty = new Map(before);
	for (const [id, dirty] of now) {
		const tab = tabs.value.find((t) => t.id === id);
		if (wasDirty.get(id) && !dirty && tab) tab.saves = (tab.saves ?? 0) + 1;
	}
});

// Lets a host (the replacement Explorer page) guard navigation away while edits would be lost. An edit in
// the new editor is not one: it is stashed on the tab when the editor unmounts and comes back with it.
watch(() => tabs.value.some((t) => t.dirty && t.filename !== undefined && !usesNewEditor(t)),
	(lossy) => emit("dirty-change", lossy));

function addBrowserTab(): void {
	addTab(session, { kind: "directory", directory: Path.volumeRoot(availableVolumes.value[0] ?? 0) });
}
/** A folder clicked in an editor's path: the tab already showing it, or a new one. */
function openBrowserTab(directory: string): void {
	const existing = tabs.value.find((t) => t.kind === "directory" && t.directory && Path.equals(t.directory, directory));
	if (existing) activateTab(session, existing.id);
	else addTab(session, { kind: "directory", directory });
}

function focusEditor(id: number): void {
	// Only the Explorer page takes the keyboard by itself; a panel on a dashboard must not steal it.
	if (props.sessionKey === EXPLORER_PAGE_SESSION && id === activeTab.value) editorRefs.get(id)?.focus?.();
}
watch(activeTab, (id) => focusEditor(id), { flush: "post" });

// --- Dragging onto a tab: a tab reorders the strip; files from a list move into that folder. ------------------------
function onTabDragEnd(): void { draggedTabId = null; }
function carriesFiles(event: DragEvent): boolean {
	return Array.from(event.dataTransfer?.types ?? []).includes("application/json");
}
function onTabDragOver(event: DragEvent, tab: Tab): void {
	if (draggedTabId !== null || (tab.kind === "directory" && carriesFiles(event))) event.preventDefault();
}
async function onDropOnTab(event: DragEvent, target: Tab): Promise<void> {
	if (draggedTabId !== null) {
		event.preventDefault();
		event.stopPropagation();
		const source = tabs.value.find((t) => t.id === draggedTabId);
		draggedTabId = null;
		if (!source || source.id === target.id) return;
		const strip = tabsIn(paneOf(target));
		const from = strip.findIndex((t) => t.id === source.id);
		const to = strip.findIndex((t) => t.id === target.id);
		// Dragged rightwards it lands after the tab it was dropped on, leftwards before it.
		const before = from >= 0 && from < to ? strip[to + 1]?.id ?? null : target.id;
		moveTabToPane(session, source.id, paneOf(target), before);
		return;
	}
	if (target.kind !== "directory" || !target.directory) return;
	let payload: { type?: string; directory?: string; names?: Array<string> };
	try {
		payload = JSON.parse(event.dataTransfer?.getData("application/json") ?? "");
	} catch {
		return;
	}
	const { directory, names } = payload;
	if (payload.type !== "dwcFiles" || !directory || !names?.length || Path.equals(directory, target.directory)) return;
	event.preventDefault();
	event.stopPropagation();
	const label = basename(target.directory);
	let moved = 0;
	for (const name of names) {
		try {
			await machineStore.move(Path.combine(directory, name), Path.combine(target.directory, name));
			moved++;
		} catch (e) {
			uiStore.makeNotification(LogLevel.error, i18n.global.t("list.fileList.moveError", [name, label]), (e as Error)?.message);
			break;
		}
	}
	if (moved === 0) return;
	uiStore.makeNotification(LogLevel.success, moved === 1
		? i18n.global.t("list.fileList.movedOne", [names[0], label])
		: i18n.global.t("list.fileList.movedMany", [moved, label]));
	activateTab(session, target.id);
}

// The "+" new-tab button lives in a browser/directory tab (its FileList actions when there's one
// tab) or the multi-tab toolbar. Closing the last directory tab while an editor tab remains would
// leave a lone editor tab with no "+", stranding the user - so the last directory tab can't close.
const directoryTabCount = computed(() => tabs.value.filter((t) => t.kind === "directory").length);
function isLastDirectoryTab(tab: Tab): boolean {
	return tab.kind === "directory" && directoryTabCount.value === 1;
}

function removeTab(id: number): void {
	const tab = tabs.value.find((t) => t.id === id);
	if (!tab) return;
	const due = tab.resetPromptDue;
	removeFromSession(session, id); // its pane collapses if that was the pane's last tab
	editorRefs.delete(id);
	booted.delete(id);
	if (due) showResetPrompt();
}

// A dirty tab asks first (Save/Discard/Cancel) rather than silently discarding edits - a clean tab
// (or a browser tab, which has nothing to lose) closes immediately, same as before.
const pendingCloseTabId = ref<number | null>(null);
const pendingCloseTab = computed(() => tabs.value.find((t) => t.id === pendingCloseTabId.value) ?? null);
const closingSaving = ref(false);

function closeTab(id: number): void {
	const idx = tabs.value.findIndex((t) => t.id === id);
	if (idx < 0 || tabs.value.length <= 1 || isLastDirectoryTab(tabs.value[idx])) {
		return;
	}
	if (tabs.value[idx].dirty) {
		pendingCloseTabId.value = id;
		return;
	}
	removeTab(id);
}

function cancelClose(): void {
	pendingCloseTabId.value = null;
}
function onCloseDialogToggle(open: boolean): void {
	if (!open) cancelClose();
}
function discardClose(): void {
	if (pendingCloseTabId.value === null) return;
	const id = pendingCloseTabId.value;
	pendingCloseTabId.value = null;
	removeTab(id);
}
async function saveAndClose(): Promise<void> {
	const id = pendingCloseTabId.value;
	if (id === null) return;
	const editor = editorRefs.get(id);
	if (!editor) return; // a dirty tab always stays mounted (see template), so this shouldn't happen
	closingSaving.value = true;
	try {
		// save() never throws and already raises its own error notification on failure (see
		// GcodeCmEditor.vue's own doc comment) - leave the dialog open on failure so the user can
		// retry, or fall back to Discard/Cancel, instead of silently losing the edits either way.
		if (await editor.save()) {
			pendingCloseTabId.value = null;
			removeTab(id);
		}
	} finally {
		closingSaving.value = false;
	}
}
</script>

<style scoped>
.exp-root { min-height: 0; }
.exp-editor-col, .exp-editor-row, .exp-editor-main { min-height: 0; }
.exp-editor-main { min-width: 0; }
.exp-menu-bar { border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity)); }
.exp-menu-preview { flex: 0 0 380px; max-width: 45%; overflow: auto; border-left: 1px solid rgba(var(--v-border-color), var(--v-border-opacity)); }
.exp-tab-label { max-width: 12rem; }
/* Row 1: the tab strips. Row 2: the content. Columns: pane, 7px divider, pane (or one column when not split). */
.exp-panes { display: grid; grid-template-rows: auto minmax(0, 1fr); min-height: 0; }
.exp-strip { grid-row: 1; min-width: 0; }
.exp-body { grid-row: 2; min-width: 0; min-height: 0; }
.exp-slot { grid-row: 2; position: relative; min-width: 0; min-height: 0; }
.exp-slot-fill { position: absolute; inset: 0; overflow: auto; }
.exp-divider { grid-row: 1 / span 2; grid-column: 2; margin: 0 -3px; cursor: ew-resize; touch-action: none; z-index: 1; }
.exp-divider:hover, .exp-divider--dragging { background: rgba(var(--v-theme-on-surface), 0.12); }
</style>
