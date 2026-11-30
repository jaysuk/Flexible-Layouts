<template>
	<div class="flex-page" :class="{ 'flex-page--full': pageFullPage }" :style="backgroundStyle"
		 @pointerdown.capture="claimActiveEditor(editorId)">
		<!-- Edit toolbar. Shown only while editing; editing is always entered from the shell's top-bar
			 Edit button (the single entry point), so no standalone edit button floats over the page. -->
		<div v-if="editMode" class="flex-page-toolbar">
			<v-btn :color="editMode ? 'primary' : undefined" :variant="editMode ? 'flat' : 'tonal'"
				   size="small" :prepend-icon="editMode ? 'mdi-check' : 'mdi-pencil-ruler'"
				   @click="attemptToggleEdit">
				{{ editMode
					? $t("plugins.flexibleLayouts.shell.done")
					: $t("plugins.flexibleLayouts.editor.editLayout") }}
			</v-btn>
			<v-btn v-if="editMode" color="primary" variant="flat" size="small" prepend-icon="mdi-plus"
				   :title="$t('plugins.flexibleLayouts.editor.addWidgetHelp')" @click="paletteOpen = true">
				{{ $t("plugins.flexibleLayouts.editor.addWidget") }}
			</v-btn>
			<v-btn v-if="editMode" variant="tonal" size="small" prepend-icon="mdi-cog"
				   :title="$t('plugins.flexibleLayouts.pageSettings.buttonHelp')" @click="bgDialogOpen = true">
				{{ $t("plugins.flexibleLayouts.pageSettings.button") }}
			</v-btn>
			<v-btn v-if="editMode" icon="mdi-content-paste" size="small" variant="text" :disabled="!clipboardMemory"
				   :title="$t('plugins.flexibleLayouts.editor.clipboard.paste')" :aria-label="$t('plugins.flexibleLayouts.editor.clipboard.paste')" @click="pasteFromMemory" />
			<v-btn v-if="editMode" icon="mdi-clipboard-text-outline" size="small" variant="text"
				   :title="$t('plugins.flexibleLayouts.editor.clipboard.pasteText')" :aria-label="$t('plugins.flexibleLayouts.editor.clipboard.pasteText')" @click="openPasteDialog" />
			<v-btn v-if="editMode" icon="mdi-undo" size="small" variant="text" :disabled="!canUndo"
				   :title="$t('plugins.flexibleLayouts.editor.undo')" @click="undo" />
			<v-btn v-if="editMode" icon="mdi-redo" size="small" variant="text" :disabled="!canRedo"
				   :title="$t('plugins.flexibleLayouts.editor.redo')" @click="redo" />
			<v-btn v-if="editMode" icon="mdi-view-compact-outline" size="small" variant="text"
				   :disabled="layout.length < 2"
				   :title="$t('plugins.flexibleLayouts.editor.rearrange')" @click="rearrangeAll" />
			<v-btn v-if="editMode" icon="mdi-view-dashboard-variant" size="small" variant="text"
				   :disabled="layout.length < 2"
				   :title="$t('plugins.flexibleLayouts.editor.pack')" @click="packAll" />
			<v-spacer />
			<v-btn-toggle v-if="editMode" v-model="editingBp" mandatory density="compact" variant="outlined"
						  divided class="me-2">
				<v-btn v-for="bp in bpOptions" :key="bp.value" :value="bp.value" :icon="bp.icon" size="small"
					   :title="bp.title" />
			</v-btn-toggle>
			<v-chip v-if="editMode && inheritsLarger" size="small" variant="tonal" color="info" class="me-2">
				{{ $t("plugins.flexibleLayouts.responsive.inherits") }}
			</v-chip>
			<v-btn v-if="editMode && activeBp !== 'lg' && !inheritsLarger" size="small" variant="text"
				   color="warning" prepend-icon="mdi-backup-restore" class="me-2" @click="resetBreakpoint">
				{{ $t("plugins.flexibleLayouts.responsive.resetInherit") }}
			</v-btn>
			<v-chip v-if="editMode" size="small" variant="tonal">
				{{ $t("plugins.flexibleLayouts.editor.itemCount", { count: layout.length }) }}
			</v-chip>
		</div>

		<!-- Contextual align/distribute bar — appears once one or more panels are selected (via the
			 checkbox on each panel's edit header). Align needs ≥2 selected, distribute ≥3. -->
		<div v-if="editMode && selectedCount > 0" class="flex-page-toolbar flex-align-toolbar">
			<v-chip size="small" variant="flat" color="primary" class="me-1">
				{{ $t("plugins.flexibleLayouts.editor.align.selected", { count: selectedCount }) }}
			</v-chip>
			<v-btn icon="mdi-select-all" size="small" variant="text"
				   :title="$t('plugins.flexibleLayouts.editor.align.selectAll')" :aria-label="$t('plugins.flexibleLayouts.editor.align.selectAll')" @click="selectAll" />
			<v-btn icon="mdi-content-copy" size="small" variant="text"
				   :title="$t('plugins.flexibleLayouts.editor.clipboard.copy')" :aria-label="$t('plugins.flexibleLayouts.editor.clipboard.copy')" @click="copySelected" />
			<v-btn icon="mdi-content-cut" size="small" variant="text"
				   :title="$t('plugins.flexibleLayouts.editor.clipboard.cut')" :aria-label="$t('plugins.flexibleLayouts.editor.clipboard.cut')" @click="cutSelected" />
			<v-btn icon="mdi-content-duplicate" size="small" variant="text"
				   :title="$t('plugins.flexibleLayouts.editor.clipboard.duplicate')" :aria-label="$t('plugins.flexibleLayouts.editor.clipboard.duplicate')" @click="duplicateSelected" />
			<v-btn icon="mdi-close" size="small" variant="text"
				   :title="$t('plugins.flexibleLayouts.editor.align.clear')" @click="clearSelection" />
			<v-divider vertical class="mx-1" />
			<template v-for="b in alignButtons" :key="b.action">
				<v-btn :icon="b.icon" size="small" variant="text" :disabled="selectedCount < 2"
					   :title="b.title" @click="b.run()" />
			</template>
			<v-divider vertical class="mx-1" />
			<v-btn icon="mdi-arrow-split-vertical" size="small" variant="text" :disabled="selectedCount < 3"
				   :title="$t('plugins.flexibleLayouts.editor.align.distributeH')" @click="distributeH" />
			<v-btn icon="mdi-arrow-split-horizontal" size="small" variant="text" :disabled="selectedCount < 3"
				   :title="$t('plugins.flexibleLayouts.editor.align.distributeV')" @click="distributeV" />
			<v-divider vertical class="mx-1" />
			<v-btn icon="mdi-arrow-expand-horizontal" size="small" variant="text" :disabled="selectedCount < 2"
				   :title="$t('plugins.flexibleLayouts.editor.align.sameWidth')" @click="sameWidth" />
			<v-btn icon="mdi-arrow-expand-vertical" size="small" variant="text" :disabled="selectedCount < 2"
				   :title="$t('plugins.flexibleLayouts.editor.align.sameHeight')" @click="sameHeight" />
			<v-divider vertical class="mx-1" />
			<!-- Z-order controls -->
			<v-btn icon="mdi-arrange-bring-to-front" size="small" variant="text" :disabled="selectedCount < 1"
				   :title="$t('plugins.flexibleLayouts.editor.align.bringToFront')" @click="bringToFront" />
			<v-btn icon="mdi-arrange-send-to-back" size="small" variant="text" :disabled="selectedCount < 1"
				   :title="$t('plugins.flexibleLayouts.editor.align.sendToBack')" @click="sendToBack" />
			<!-- Auto-arrange -->
			<v-btn size="small" variant="tonal" color="primary" prepend-icon="mdi-auto-fix" :disabled="selectedCount < 2"
				   :title="$t('plugins.flexibleLayouts.editor.align.arrange')" @click="arrangeDialogOpen = true">
				{{ $t("plugins.flexibleLayouts.editor.align.arrangeBtn") }}
			</v-btn>
		</div>

		<!-- Auto-arrange dialog -->
		<v-dialog v-model="arrangeDialogOpen" max-width="420">
			<v-card>
				<v-card-title>{{ $t("plugins.flexibleLayouts.arrange.title") }}</v-card-title>
				<v-card-text>
					<v-btn-toggle v-model="arrangeMode" mandatory density="compact" variant="outlined" class="mb-3">
						<v-btn value="ring" :title="$t('plugins.flexibleLayouts.arrange.ringMode')">
							<v-icon>mdi-circle-double</v-icon> {{ $t("plugins.flexibleLayouts.arrange.ringMode") }}
						</v-btn>
						<v-btn value="hex" :title="$t('plugins.flexibleLayouts.arrange.hexMode')">
							<v-icon>mdi-hexagon-multiple</v-icon> {{ $t("plugins.flexibleLayouts.arrange.hexMode") }}
						</v-btn>
					</v-btn-toggle>

					<template v-if="arrangeMode === 'ring'">
						<v-row dense>
							<v-col cols="6"><v-text-field v-model.number="ringOpts.cx" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.arrange.cx')" /></v-col>
							<v-col cols="6"><v-text-field v-model.number="ringOpts.cy" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.arrange.cy')" /></v-col>
							<v-col cols="6"><v-text-field v-model.number="ringOpts.radius" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.arrange.radius')" /></v-col>
							<v-col cols="6"><v-text-field v-model.number="ringOpts.startAngle" type="number" density="compact" variant="outlined" hide-details suffix="°" :label="$t('plugins.flexibleLayouts.arrange.startAngle')" /></v-col>
						</v-row>
						<v-switch v-model="ringOpts.faceOutward" color="primary" density="compact" hide-details class="mt-2"
								  :label="$t('plugins.flexibleLayouts.arrange.faceOutward')" />
					</template>

					<template v-else>
						<v-row dense>
							<v-col cols="6"><v-text-field v-model.number="hexOpts.cols" type="number" :min="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.arrange.cols')" /></v-col>
							<v-col cols="6"><v-text-field v-model.number="hexOpts.spacing" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.arrange.spacing')" /></v-col>
							<v-col cols="6"><v-text-field v-model.number="hexOpts.originX" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.arrange.originX')" /></v-col>
							<v-col cols="6"><v-text-field v-model.number="hexOpts.originY" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.arrange.originY')" /></v-col>
						</v-row>
						<v-select v-model="hexOpts.orientation" :items="hexOrientOptions" density="compact" variant="outlined" hide-details class="mt-2" :label="$t('plugins.flexibleLayouts.arrange.orientation')" />
					</template>
				</v-card-text>
				<v-card-actions>
					<v-spacer />
					<v-btn variant="text" @click="arrangeDialogOpen = false">{{ $t("generic.cancel") }}</v-btn>
					<v-btn color="primary" @click="applyArrange">{{ $t("plugins.flexibleLayouts.arrange.apply") }}</v-btn>
				</v-card-actions>
			</v-card>
		</v-dialog>

		<!-- Spoken feedback for moving/resizing a panel from the keyboard (see onKeyboardNudge). -->
		<div v-if="editMode" class="fl-sr-only" role="status" aria-live="polite" aria-atomic="true">{{ liveMessage }}</div>

		<!-- Live grid -->
		<FlexGrid v-if="layout.length > 0" v-model:layout="layout"
				  :cols="grid.cols" :row-height="grid.rowHeight" :gap="grid.gap ?? 8" :edit-mode="editMode"
				  :selected-ids="selectedIds" :page-lock="pageLockWhilePrinting"
				  @changed="onLayoutUpdated" @remove="removeItem" @edit="openProperties"
				  @edit-contents="openGroupEditor" @export-item="exportPanelById"
				  @duplicate="duplicateItem" @toggle-lock="toggleLock" @toggle-select="toggleSelect"
				  @auto-height="onAutoHeight" @patch-widget="patchWidget"
				  @grab="onKeyboardGrab" @nudge="onKeyboardNudge" @nudge-end="onKeyboardNudgeEnd"
				  @item-move="onGroupDragMove" @item-moved="onGroupDragEnd" />

		<!-- Empty page: render the built-in fallback when not editing, else prompt to add. -->
		<template v-else>
			<!-- The fallback is one opaque stock DWC panel set, not individual FL widgets, so it can only
				 be gated all-or-nothing - exactly like a single print-locked/access-locked panel. This is
				 what renders on every un-customized page (the default state until an admin edits it), so
				 it needs the same interaction-block treatment as a real widget, not just `disabled`. -->
			<FlexGrid v-if="!editMode && restrictedSeed" :layout="restrictedSeedLayout"
					  :cols="grid.cols" :row-height="grid.rowHeight" :gap="grid.gap ?? 8" :edit-mode="false" :page-lock="pageLockWhilePrinting" />

			<div v-else-if="!editMode && fallback" class="flex-fallback-wrap">
				<component :is="fallback" />
				<div v-if="fallbackLocked" class="flex-interaction-lock"
					 :title="accessLocked ? $t('plugins.flexibleLayouts.access.interactionLocked') : $t('plugins.flexibleLayouts.printLock.locked')">
					<v-icon size="x-small">mdi-lock</v-icon>
				</div>
			</div>

			<!-- First-edit choice on a page that has stock content: start blank or adopt it. -->
			<v-container v-else-if="editMode && seed && !seedDismissed" class="text-center py-12">
				<v-icon size="64" color="medium-emphasis" class="mb-4">mdi-view-dashboard-edit</v-icon>
				<div class="text-title-medium mb-2">{{ $t("plugins.flexibleLayouts.editor.seedTitle") }}</div>
				<div class="text-body-2 text-medium-emphasis mb-4">{{ $t("plugins.flexibleLayouts.editor.seedHelp") }}</div>
				<div class="d-flex justify-center ga-3">
					<v-btn color="primary" prepend-icon="mdi-import" @click="applySeed">
						{{ $t("plugins.flexibleLayouts.editor.seedUseCurrent") }}
					</v-btn>
					<v-btn variant="tonal" prepend-icon="mdi-file-outline" @click="seedDismissed = true">
						{{ $t("plugins.flexibleLayouts.editor.seedStartBlank") }}
					</v-btn>
				</div>
			</v-container>

			<v-container v-else class="text-center py-12">
				<v-icon size="64" color="medium-emphasis" class="mb-4">mdi-view-dashboard-outline</v-icon>
				<div class="text-title-medium mb-2">
					{{ editMode
						? $t("plugins.flexibleLayouts.editor.emptyEditing")
						: $t("plugins.flexibleLayouts.editor.emptyView") }}
				</div>
				<v-btn v-if="editMode" color="primary" prepend-icon="mdi-plus" @click="paletteOpen = true">
					{{ $t("plugins.flexibleLayouts.editor.addFirstWidget") }}
				</v-btn>
			</v-container>
		</template>

		<WidgetPalette v-if="paletteMounted" v-model="paletteOpen" @add="addWidget" @add-item="addItem" />
		<PropertiesDialog v-if="propertiesMounted" v-model="propertiesOpen" :item="editingItem" :taken-hotkeys="takenHotkeys" @save="saveProperties" />
		<GroupEditor v-if="groupEditorMounted" v-model="groupEditorOpen" :group="editingGroup" @save="saveGroup" />
		<TabsEditor v-if="tabsEditorMounted" v-model="tabsEditorOpen" :widget="editingTabs" @save="saveTabs" />

		<!-- Paste from text: the fallback where the keyboard/clipboard events are unavailable (touch, no Ctrl+V) -->
		<v-dialog v-model="pasteDialogOpen" max-width="520">
			<v-card>
				<v-card-title>{{ $t('plugins.flexibleLayouts.editor.clipboard.pasteDialogTitle') }}</v-card-title>
				<v-card-text>
					<div class="text-body-2 text-medium-emphasis mb-2">{{ $t('plugins.flexibleLayouts.editor.clipboard.pasteDialogHint') }}</div>
					<v-textarea v-model="pasteText" rows="6" auto-grow density="compact" variant="outlined" hide-details
								:aria-label="$t('plugins.flexibleLayouts.editor.clipboard.pasteText')" :error="pasteTextInvalid" spellcheck="false" />
					<div v-if="pasteTextInvalid" class="text-caption text-error mt-1">{{ $t('plugins.flexibleLayouts.editor.clipboard.invalid') }}</div>
				</v-card-text>
				<v-card-actions>
					<v-spacer />
					<v-btn variant="text" @click="pasteDialogOpen = false">{{ $t("generic.cancel") }}</v-btn>
					<v-btn color="primary" :disabled="!pasteText.trim()" @click="confirmPasteText">{{ $t('plugins.flexibleLayouts.editor.clipboard.paste') }}</v-btn>
				</v-card-actions>
			</v-card>
		</v-dialog>

		<!-- Reset-to-default: choose which breakpoint(s) to clear -->
		<v-dialog v-model="resetDialogOpen" max-width="440">
			<v-card>
				<v-card-title>{{ $t("plugins.flexibleLayouts.pageSettings.resetTitle") }}</v-card-title>
				<v-card-text>
					<div class="text-body-2 text-medium-emphasis mb-2">
						{{ $t("plugins.flexibleLayouts.pageSettings.resetHelp") }}
					</div>
					<v-radio-group v-model="resetTarget" hide-details>
						<v-radio v-for="o in resetOptions" :key="o.value" :value="o.value" :label="o.label" />
					</v-radio-group>
				</v-card-text>
				<v-card-actions>
					<v-spacer />
					<v-btn variant="text" @click="resetDialogOpen = false">{{ $t("generic.cancel") }}</v-btn>
					<v-btn color="error" prepend-icon="mdi-backup-restore" @click="confirmReset">
						{{ $t("plugins.flexibleLayouts.pageSettings.reset") }}
					</v-btn>
				</v-card-actions>
			</v-card>
		</v-dialog>

		<!-- Page settings (grid + background) -->
		<v-dialog v-model="bgDialogOpen" max-width="440">
			<v-card>
				<v-card-title>{{ $t("plugins.flexibleLayouts.pageSettings.title") }}</v-card-title>
				<v-card-text>
					<div class="text-title-small mb-2">{{ $t("plugins.flexibleLayouts.pageSettings.grid") }}</div>
					<v-row dense class="mb-3">
						<v-col cols="6">
							<v-text-field :model-value="grid.cols" type="number" density="compact" variant="outlined"
										  hide-details :label="$t('plugins.flexibleLayouts.pageSettings.columns')"
										  @update:model-value="setGridCols">
								<template #append-inner><HelpTip :text="$t('plugins.flexibleLayouts.pageSettings.columnsHelp')" /></template>
							</v-text-field>
						</v-col>
						<v-col cols="6">
							<v-text-field :model-value="grid.rowHeight" type="number" density="compact" variant="outlined"
										  hide-details :label="$t('plugins.flexibleLayouts.pageSettings.rowHeight')" suffix="px"
										  @update:model-value="setGridRowHeight">
								<template #append-inner><HelpTip :text="$t('plugins.flexibleLayouts.pageSettings.rowHeightHelp')" /></template>
							</v-text-field>
						</v-col>
						<v-col cols="6">
							<v-text-field :model-value="grid.gap ?? 8" type="number" :min="0" density="compact" variant="outlined"
										  hide-details :label="$t('plugins.flexibleLayouts.pageSettings.gap')" suffix="px"
										  @update:model-value="setGridGap">
								<template #append-inner><HelpTip :text="$t('plugins.flexibleLayouts.pageSettings.gapHelp')" /></template>
							</v-text-field>
						</v-col>
					</v-row>
					<div class="text-title-small mb-2">{{ $t("plugins.flexibleLayouts.background.title") }}</div>
					<ColorSelect :model-value="bgColor" :label="$t('plugins.flexibleLayouts.background.color')"
								 class="mb-3" @update:model-value="setBgColor" />

					<v-btn-toggle :model-value="bgImageSource" density="compact" variant="outlined" divided
								  mandatory class="mb-2 d-flex" @update:model-value="setBgImageSource">
						<v-btn value="url" size="small" class="flex-grow-1" prepend-icon="mdi-web">
							{{ $t("plugins.flexibleLayouts.background.sourceUrl") }}
						</v-btn>
						<v-btn value="sd" size="small" class="flex-grow-1" prepend-icon="mdi-sd">
							{{ $t("plugins.flexibleLayouts.background.sourceSd") }}
						</v-btn>
					</v-btn-toggle>
					<v-text-field v-if="bgImageSource === 'url'" :model-value="bgImage" density="compact"
								  variant="outlined" hide-details clearable class="mb-2"
								  :label="$t('plugins.flexibleLayouts.background.image')" placeholder="https://…"
								  @update:model-value="setBgImage" />
					<div v-else class="d-flex align-center ga-2 mb-2">
						<v-text-field :model-value="bgImage" density="compact" variant="outlined" hide-details readonly
									  class="flex-grow-1" :label="$t('plugins.flexibleLayouts.background.imageSd')"
									  :placeholder="$t('plugins.flexibleLayouts.sdImage.none')" />
						<v-btn size="small" variant="tonal" prepend-icon="mdi-folder-image" @click="sdPickerOpen = true">
							{{ $t("plugins.flexibleLayouts.sdImage.choose") }}
						</v-btn>
						<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.clear')" v-if="bgImage" icon="mdi-close" size="x-small" variant="text" @click="setBgImage(null)" />
					</div>
					<v-select v-if="bgImage" :model-value="bgSize" :items="bgSizeOptions" density="compact"
							  variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.background.size')"
							  @update:model-value="setBgSize" />
					<SdImagePicker v-model="sdPickerOpen" @pick="onPickSdImage" />

					<v-divider class="my-3" />
					<v-switch :model-value="pageLockWhilePrinting" color="primary" density="compact" hide-details
							  :label="$t('plugins.flexibleLayouts.printLock.pageLabel')"
							  @update:model-value="setPageLock" />
					<div class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.printLock.pageHint") }}</div>

					<v-switch v-if="!isStatusRegion" :model-value="pageFullPage" color="primary" density="compact" hide-details class="mt-2"
							  :label="$t('plugins.flexibleLayouts.pageSettings.fullPage')"
							  @update:model-value="setPageFullPage" />
					<div v-if="!isStatusRegion" class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.pageSettings.fullPageHint") }}</div>
				</v-card-text>
				<v-card-actions>
					<v-btn variant="text" color="error" prepend-icon="mdi-backup-restore" @click="openResetDialog">
						{{ $t("plugins.flexibleLayouts.pageSettings.reset") }}
					</v-btn>
					<v-spacer />
					<v-btn color="primary" @click="bgDialogOpen = false">{{ $t("generic.close") }}</v-btn>
				</v-card-actions>
			</v-card>
		</v-dialog>
	</div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, type Component } from "vue";
import { HelpTip } from "dwc-plugin-runtime";

import i18n from "@/i18n";

import { type Breakpoint, type ConditionRule, type GridItemModel, type PageLayout, type PanelColors, type Typography, type Widget, forEachItemWidget, newItemId, reidItem } from "../model/document";
import { type AlignMode, alignItems, distributeItems, matchSize, translateItems } from "../model/align";
import { useLayoutStore } from "../model/store";
import { useFlexDisplay } from "../composables/useFlexDisplay";
import { recomputeDependencies } from "../model/dependencies";
import { computeMissing, exportPanel } from "../model/io";
import {
	buildClipboardPayload, claimActiveEditor, isActiveEditor, parseClipboardText, placePasted, serializeClipboard,
	setClipboardMemory, shouldIgnoreClipboardEvent, useClipboardMemory, writeSystemClipboard, type ClipboardPayload,
} from "../model/widgetClipboard";
import { attemptToggleEdit, editMode } from "../model/editorState";
import { can, fallbackRequirement } from "../model/access";
import { isPrintingStatus } from "../util/printLock";
import { scrollPageToBottom } from "../util/pageScroll";
import { describeWidget } from "../widgets/registry";
import FlexGrid from "./FlexGrid.vue";
import WidgetPalette from "../editor/WidgetPalette.vue";
import PropertiesDialog from "../editor/PropertiesDialog.vue";
import GroupEditor from "../editor/GroupEditor.vue";
import TabsEditor from "../editor/TabsEditor.vue";
import ColorSelect from "../editor/ColorSelect.vue";
import SdImagePicker from "../editor/SdImagePicker.vue";
import { resolveColor } from "../util/color";
import { hexLayout, ringLayout } from "../util/shapes";
import { useMachineStore } from "@/stores/machine";
import { LogLevel, useUiStore } from "@/stores/ui";
import { useLazyDialog } from "../composables/useLazyDialog";

const props = defineProps<{
	/** Document key for this page - a route path (`/`, `/Console`) or a custom-page id. */
	pageId: string;
	/** "override" for an editable copy of a built-in page, "custom" for a user-created page. */
	kind?: PageLayout["kind"];
	/** Built-in component to show when this page has no saved layout and we're not editing. */
	fallback?: Component;
	/** Editable approximation of the stock content, offered as "use current layout" on first edit. */
	seed?: () => Array<GridItemModel>;
	/** Lock the stock fallback while printing. Default true; see `BuiltinPageDef.lockWhilePrinting`. */
	lockFallbackWhilePrinting?: boolean;
	/** "Full page" default when the user hasn't chosen (see `BuiltinPageDef.fullPage`). */
	defaultFullPage?: boolean;
}>();

const store = useLayoutStore();
const paletteOpen = ref(false);
const paletteMounted = useLazyDialog(paletteOpen);

// #region Page background
const machineStore = useMachineStore();
const bgDialogOpen = ref(false);
const sdPickerOpen = ref(false);
const pageBg = computed(() => store.getPage(props.pageId)?.background);
const bgColor = computed(() => pageBg.value?.color);
const bgImage = computed(() => pageBg.value?.image);
const bgImageSource = computed(() => pageBg.value?.imageSource ?? "url");
const bgSize = computed(() => pageBg.value?.size ?? "cover");
const bgSizeOptions = computed(() => [
	{ title: i18n.global.t("plugins.flexibleLayouts.background.cover"), value: "cover" },
	{ title: i18n.global.t("plugins.flexibleLayouts.background.contain"), value: "contain" },
	{ title: i18n.global.t("plugins.flexibleLayouts.background.tile"), value: "auto" },
]);
function updateBg(patch: Partial<NonNullable<PageLayout["background"]>>) {
	const current = store.getPage(props.pageId)?.background ?? {};
	store.setPageBackground(props.pageId, props.kind ?? "custom", { ...current, ...patch });
}
function setGridCols(v: string) {
	const cols = Math.max(1, Math.min(48, Math.round(Number(v) || 12)));
	grid.value = { ...grid.value, cols };
	store.ensurePage(props.pageId, props.kind ?? "custom").grid = { ...grid.value };
}
function setGridRowHeight(v: string) {
	const rowHeight = Math.max(5, Math.min(200, Math.round(Number(v) || 30)));
	grid.value = { ...grid.value, rowHeight };
	store.ensurePage(props.pageId, props.kind ?? "custom").grid = { ...grid.value };
}
function setGridGap(v: string) {
	const gap = Math.max(0, Math.min(48, Math.round(Number(v) || 0)));
	grid.value = { ...grid.value, gap };
	store.ensurePage(props.pageId, props.kind ?? "custom").grid = { ...grid.value };
}

// Page-wide "lock while printing": forces every widget on the page to lock during a print.
const pageLockWhilePrinting = computed(() => store.getPage(props.pageId)?.lockWhilePrinting ?? false);
function setPageLock(v: boolean | null) {
	store.ensurePage(props.pageId, props.kind ?? "custom").lockWhilePrinting = v === true ? true : undefined;
}

// Full page: fill the viewport below the app bar and open scrolled flush (status region off the
// top), like DWC's own Explorer. Not offered for the status region itself, which is the thing being
// scrolled past.
// (Its id is the same literal FlexShell mounts it with.)
const isStatusRegion = computed(() => props.pageId === "__status__");
const pageFullPage = computed(() => !isStatusRegion.value && (store.getPage(props.pageId)?.fullPage ?? props.defaultFullPage ?? false));
function setPageFullPage(v: boolean | null) {
	// Off is only stored when it overrides a page that is full by default; otherwise "unset" is enough.
	store.ensurePage(props.pageId, props.kind ?? "custom").fullPage = v === true ? true : (props.defaultFullPage ? false : undefined);
}
// The scroll only makes sense in view mode (editing needs the toolbar in view) and where the layout
// has a status row above the page to scroll past (md+).
onMounted(() => {
	if (pageFullPage.value && !editMode.value) {
		scrollPageToBottom(mdAndUp.value);
	}
});

// The stock fallback (un-customized page) is one opaque, possibly motion-capable panel set - not
// individual widgets with their own lock defaults - so it locks while printing, regardless of the
// per-page toggle above (which is for pages the admin has actually customized). Pages with nothing
// that can move the machine (Console, Temperatures) opt out via `lockFallbackWhilePrinting: false`.
const isPrintingNow = computed(() => isPrintingStatus((machineStore.model as { state?: { status?: string } }).state?.status));
// Locked as a whole when the level has no `interact`, or when this page's stock content needs more (the stock Console is a command box on top
// of the log - `rawCode`).
const accessLocked = computed(() => {
	if (!can("interact")) { return true; }
	const needs = fallbackRequirement(props.pageId);
	return needs !== null && !can(needs);
});
// The stock Dashboard embeds DWC's own macro browser, which also renames, deletes and uploads files, and that cannot be changed from here. A
// level without `manageFiles` gets the editable equivalent of the dashboard instead (`seed`), whose macro panel is the run-only one. Nothing is
// saved: it is the same stock content, built for viewing.
const restrictedSeed = computed(() => !!props.fallback && !!props.seed && props.pageId === "/Dashboard" && !can("manageFiles"));
const restrictedSeedLayout = computed(() => (restrictedSeed.value && props.seed ? props.seed() : []));
const fallbackLocked = computed(() => (isPrintingNow.value && props.lockFallbackWhilePrinting !== false) || accessLocked.value);

function resetBreakpoint() {
	if (activeBp.value === "lg") {
		return;
	}
	const page = store.getPage(props.pageId);
	if (page?.variants) {
		delete page.variants[activeBp.value];
	}
	load();
}

// "Return to default": clear widgets and revert to the stock fallback (built-in pages) or empty
// (custom pages). The user picks the scope - a single breakpoint, or everything.
const resetDialogOpen = ref(false);
const resetTarget = ref<Breakpoint | "all">("lg");
const resetOptions = computed(() => [
	{ value: "lg", label: i18n.global.t("plugins.flexibleLayouts.responsive.desktop") },
	{ value: "md", label: i18n.global.t("plugins.flexibleLayouts.responsive.tablet") },
	{ value: "sm", label: i18n.global.t("plugins.flexibleLayouts.responsive.phone") },
	{ value: "all", label: i18n.global.t("plugins.flexibleLayouts.pageSettings.resetAll") },
]);

function openResetDialog() {
	resetTarget.value = activeBp.value;
	resetDialogOpen.value = true;
}

function confirmReset() {
	if (resetTarget.value === "all") {
		store.clearPageLayout(props.pageId);
	} else {
		store.clearBreakpoint(props.pageId, resetTarget.value);
	}
	resetDialogOpen.value = false;
	bgDialogOpen.value = false;
	load();
}

function setBgColor(v: string | undefined) { updateBg({ color: v || undefined }); }
function setBgImage(v: string | null) { updateBg({ image: v || undefined }); }
function setBgSize(v: "cover" | "contain" | "auto") { updateBg({ size: v }); }
function setBgImageSource(v: "url" | "sd") { updateBg({ imageSource: v, image: undefined }); }
function onPickSdImage(path: string) { updateBg({ image: path, imageSource: "sd" }); }

// The image actually rendered: a web URL is used directly; an SD path is fetched off the printer and
// shown via an object URL (SD files aren't URL-addressable). Recomputed whenever the source changes.
const resolvedBgImage = ref<string>();
let sdObjectUrl: string | undefined;
function clearSdObjectUrl() {
	if (sdObjectUrl) {
		URL.revokeObjectURL(sdObjectUrl);
		sdObjectUrl = undefined;
	}
}
async function refreshResolvedImage() {
	const image = bgImage.value;
	const source = bgImageSource.value;
	if (!image) {
		clearSdObjectUrl();
		resolvedBgImage.value = undefined;
		return;
	}
	if (source !== "sd") {
		clearSdObjectUrl();
		resolvedBgImage.value = image;
		return;
	}
	// SD image: fetch as a blob when connected, else leave nothing to show.
	if (!machineStore.isConnected) {
		resolvedBgImage.value = undefined;
		return;
	}
	try {
		const blob = await machineStore.download({ filename: image, type: "blob" }, false, false, false) as Blob;
		clearSdObjectUrl();
		sdObjectUrl = URL.createObjectURL(blob);
		resolvedBgImage.value = sdObjectUrl;
	} catch {
		resolvedBgImage.value = undefined;
	}
}
watch([bgImage, bgImageSource, () => machineStore.isConnected], refreshResolvedImage, { immediate: true });
onBeforeUnmount(clearSdObjectUrl);

const backgroundStyle = computed(() => {
	const bg = pageBg.value;
	if (!bg) {
		return {};
	}
	const s: Record<string, string> = {};
	if (bg.color) {
		s.backgroundColor = resolveColor(bg.color);
	}
	if (resolvedBgImage.value) {
		s.backgroundImage = `url("${resolvedBgImage.value}")`;
		s.backgroundSize = bg.size ?? "cover";
		s.backgroundPosition = "center";
		s.backgroundRepeat = bg.size === "auto" ? "repeat" : "no-repeat";
	}
	return s;
});
// #endregion

// Local working copy of the layout. grid-layout-plus mutates item geometry in place during
// drag/resize; we persist back to the store (debounced) on every layout-updated. Keeping a local
// copy (rather than binding the store array directly) avoids writing to the persisted settings -
// and triggering the board-side settings save - on every animation frame of a drag.
const layout = ref<Array<GridItemModel>>([]);
const grid = ref<{ cols: number; rowHeight: number; gap?: number }>({ cols: 12, rowHeight: 30, gap: 8 });

// Responsive breakpoints. While viewing, the layout follows the actual viewport width; while
// editing, it follows the breakpoint the user has selected to edit (so a phone layout can be
// arranged on a desktop). lg = base/desktop, md = tablet, sm = phone.
const { smAndUp, mdAndUp } = useFlexDisplay();
const currentBp = computed<Breakpoint>(() => (mdAndUp.value ? "lg" : smAndUp.value ? "md" : "sm"));
const editingBp = ref<Breakpoint>("lg");
const activeBp = computed<Breakpoint>(() => (editMode.value ? editingBp.value : currentBp.value));
const bpOptions = computed(() => [
	{ value: "lg", icon: "mdi-monitor", title: i18n.global.t("plugins.flexibleLayouts.responsive.desktop") },
	{ value: "md", icon: "mdi-tablet", title: i18n.global.t("plugins.flexibleLayouts.responsive.tablet") },
	{ value: "sm", icon: "mdi-cellphone", title: i18n.global.t("plugins.flexibleLayouts.responsive.phone") },
]);
const inheritsLarger = computed(() => {
	const page = store.getPage(props.pageId);
	if (!page) {
		return false;
	}
	return (activeBp.value === "md" && !page.variants?.md)
		|| (activeBp.value === "sm" && !page.variants?.sm);
});

// When entering edit mode, start editing whatever breakpoint we're actually on.
watch(editMode, (on) => { if (on) { editingBp.value = currentBp.value; } });

// Undo/redo state must be declared BEFORE load() runs: the immediate watch below calls load() ->
// resetHistory() during setup, so `lastSnapshot` & the stacks have to be initialised by then
// (otherwise a temporal-dead-zone ReferenceError throws and the whole page renders blank).
// Each entry is a full JSON snapshot of the page's layout, so the cap is a direct memory cost: on a
// large page a snapshot runs to tens of KB, and the stack is per-page (every page you edit keeps its
// own). 60 deep was far more undo than anyone reaches for and could hold several MB of strings alive
// for the rest of the session; 20 keeps undo comfortably useful at a third of the cost.
const MAX_HISTORY = 20;
const undoStack = ref<Array<string>>([]);
const redoStack = ref<Array<string>>([]);
let lastSnapshot = "[]";
// First-edit "use current layout" prompt dismissal (declared here so load() can reset it without
// hitting a temporal-dead-zone error from the immediate watch).
const seedDismissed = ref(false);

let loading = false;
function load() {
	loading = true;
	seedDismissed.value = false;
	const page = store.getPage(props.pageId);
	grid.value = page?.grid ? { ...page.grid } : { cols: 12, rowHeight: 30, gap: 8 };
	layout.value = JSON.parse(JSON.stringify(store.getItemsForBp(props.pageId, activeBp.value)));
	resetHistory();
	// Let grid-layout-plus emit its initial mount/compact event before we start persisting, so just
	// loading a (possibly inherited) breakpoint never accidentally creates an override.
	queueMicrotask(() => { loading = false; });
}

// Also reload when the active profile changes (store.document.value identity changes), so a
// profile switch re-renders the current page with the new profile's layout.
watch([() => props.pageId, activeBp, () => store.document.value], load, { immediate: true });

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function persist() {
	if (loading) {
		return;
	}
	if (saveTimer) {
		clearTimeout(saveTimer);
	}
	saveTimer = setTimeout(() => {
		store.setItemsForBp(props.pageId, JSON.parse(JSON.stringify(layout.value)), props.kind ?? "custom", activeBp.value);
		recomputeDependencies();
	}, 300);
}

// #region Undo / redo history (per page, snapshots of the layout JSON; state declared above)
function snapshot(): string {
	return JSON.stringify(layout.value);
}
function resetHistory() {
	lastSnapshot = snapshot();
	undoStack.value = [];
	redoStack.value = [];
}
/** Record the just-applied change so it can be undone. Call after every mutation. */
function commit() {
	const current = snapshot();
	if (current === lastSnapshot) {
		return;
	}
	undoStack.value.push(lastSnapshot);
	if (undoStack.value.length > MAX_HISTORY) {
		undoStack.value.shift();
	}
	redoStack.value = [];
	lastSnapshot = current;
}
const canUndo = computed(() => undoStack.value.length > 0);
const canRedo = computed(() => redoStack.value.length > 0);
function undo() {
	if (undoStack.value.length === 0) {
		return;
	}
	redoStack.value.push(lastSnapshot);
	const prev = undoStack.value.pop()!;
	layout.value = JSON.parse(prev);
	lastSnapshot = prev;
	persist();
}
function redo() {
	if (redoStack.value.length === 0) {
		return;
	}
	undoStack.value.push(lastSnapshot);
	const next = redoStack.value.pop()!;
	layout.value = JSON.parse(next);
	lastSnapshot = next;
	persist();
}
// #endregion

// #region Multi-select + align / distribute
// Panels are added to the selection via the checkbox on each panel's edit header. The selection is
// a Set whose identity is replaced on every change so the grid (which receives it as a prop) re-renders.
const selectedIds = ref<Set<string>>(new Set());
const selectedCount = computed(() => selectedIds.value.size);

function toggleSelect(id: string) {
	const next = new Set(selectedIds.value);
	if (next.has(id)) {
		next.delete(id);
	} else {
		next.add(id);
	}
	selectedIds.value = next;
}
function clearSelection() {
	selectedIds.value = new Set();
}
function selectAll() {
	selectedIds.value = new Set(layout.value.map((it) => it.i));
}

// A selection only makes sense within one page/breakpoint while editing; drop it when that context
// changes (or when leaving edit mode) so stale ids never drive an align.
watch([editMode, () => props.pageId, activeBp, () => store.document.value], clearSelection);

// Apply a layout transform to the selection (pure helpers in model/align), then persist + record one
// undo step. Free placement (no compaction/collision in the grid) means the computed positions stay
// put even if panels end up overlapping — that's the user's call.
function applySelection(next: Array<GridItemModel>) {
	if (next === layout.value) {
		return; // helper returned the same array (too few selected) — nothing to do
	}
	layout.value = next;
	persist();
	commit();
}

const alignButtons = computed(() => ([
	{ action: "left", icon: "mdi-format-horizontal-align-left", title: i18n.global.t("plugins.flexibleLayouts.editor.align.left") },
	{ action: "centerH", icon: "mdi-format-horizontal-align-center", title: i18n.global.t("plugins.flexibleLayouts.editor.align.centerH") },
	{ action: "right", icon: "mdi-format-horizontal-align-right", title: i18n.global.t("plugins.flexibleLayouts.editor.align.right") },
	{ action: "top", icon: "mdi-format-vertical-align-top", title: i18n.global.t("plugins.flexibleLayouts.editor.align.top") },
	{ action: "middleV", icon: "mdi-format-vertical-align-center", title: i18n.global.t("plugins.flexibleLayouts.editor.align.middleV") },
	{ action: "bottom", icon: "mdi-format-vertical-align-bottom", title: i18n.global.t("plugins.flexibleLayouts.editor.align.bottom") },
] as Array<{ action: AlignMode; icon: string; title: string }>).map((b) => ({
	...b,
	run: () => applySelection(alignItems(layout.value, selectedIds.value, b.action, grid.value.cols)),
})));

function sameWidth() { applySelection(matchSize(layout.value, selectedIds.value, "w", grid.value.cols)); }
function sameHeight() { applySelection(matchSize(layout.value, selectedIds.value, "h", grid.value.cols)); }
function distributeH() { applySelection(distributeItems(layout.value, selectedIds.value, "x", grid.value.cols)); }
function distributeV() { applySelection(distributeItems(layout.value, selectedIds.value, "y", grid.value.cols)); }

// ---- Z-order controls -------------------------------------------------------
/** Set z on all selected codeButton widgets, bring the highest to front. */
function bringToFront() {
	const maxZ = layout.value.reduce((m, it) => {
		const z = it.widget.type === "codeButton" ? (it.widget.z ?? 0) : 0;
		return Math.max(m, z);
	}, 0);
	const next = layout.value.map(it => {
		if (!selectedIds.value.has(it.i)) { return it; }
		if (it.widget.type !== "codeButton") { return it; }
		return { ...it, widget: { ...it.widget, z: maxZ + 1 } };
	});
	if (next !== layout.value) { layout.value = next; persist(); commit(); }
}

function sendToBack() {
	const minZ = layout.value.reduce((m, it) => {
		const z = it.widget.type === "codeButton" ? (it.widget.z ?? 0) : 0;
		return Math.min(m, z);
	}, 0);
	const next = layout.value.map(it => {
		if (!selectedIds.value.has(it.i)) { return it; }
		if (it.widget.type !== "codeButton") { return it; }
		return { ...it, widget: { ...it.widget, z: minZ - 1 } };
	});
	if (next !== layout.value) { layout.value = next; persist(); commit(); }
}

// ---- Auto-arrange dialog ----------------------------------------------------
const arrangeDialogOpen = ref(false);
const arrangeMode = ref<"ring" | "hex">("ring");

const ringOpts = ref({ cx: 6, cy: 4, radius: 3, startAngle: 0, faceOutward: false });
const hexOpts  = ref({ cols: 3, spacing: 3, originX: 0, originY: 0, orientation: "pointy" as "pointy" | "flat" });
const hexOrientOptions = [{ title: "Pointy-top", value: "pointy" }, { title: "Flat-top", value: "flat" }];

function applyArrange() {
	const selected = layout.value.filter(it => selectedIds.value.has(it.i));
	if (selected.length < 2) { arrangeDialogOpen.value = false; return; }

	let positions: Array<{ x: number; y: number; rotation?: number }>;

	if (arrangeMode.value === "ring") {
		const items = ringLayout({
			cx: ringOpts.value.cx,
			cy: ringOpts.value.cy,
			radius: ringOpts.value.radius,
			count: selected.length,
			startAngle: ringOpts.value.startAngle,
			faceOutward: ringOpts.value.faceOutward,
		});
		positions = items.map(it => ({ x: Math.round(it.x), y: Math.round(it.y), rotation: it.rotation }));
	} else {
		const items = hexLayout({
			cols: hexOpts.value.cols,
			count: selected.length,
			spacing: hexOpts.value.spacing,
			orientation: hexOpts.value.orientation,
			originX: hexOpts.value.originX,
			originY: hexOpts.value.originY,
		});
		positions = items.map(it => ({ x: Math.round(it.x), y: Math.round(it.y) }));
	}

	const next = layout.value.map(it => {
		if (!selectedIds.value.has(it.i)) { return it; }
		const idx = selected.indexOf(it);
		if (idx < 0 || !positions[idx]) { return it; }
		const pos = positions[idx];
		const updated = { ...it, x: pos.x, y: pos.y };
		// Apply rotation to codeButton widgets that support it
		if (pos.rotation != null && it.widget.type === "codeButton" && it.widget.shape) {
			updated.widget = { ...it.widget, rotation: pos.rotation };
		}
		return updated;
	});

	layout.value = next;
	persist();
	commit();
	arrangeDialogOpen.value = false;
}

// #region ── Group drag: dragging a selected item moves all other selected items in sync ──────────
//
// grid-layout-plus fires `move(i, x, y)` during a drag and `moved(i, x, y)` at drag end. When the
// dragged item is part of a multi-selection we mirror its delta to all OTHER selected items live,
// then commit a single undo step on `moved` — identical to how the align toolbar persists
// (applySelection calls persist()+commit()). Non-selected drags and single-item drags pass through
// the normal onLayoutUpdated path and are completely unaffected.
//
// IMPORTANT: grid-layout-plus already mutates layout items in place during the drag (it's the source
// of truth for the anchor item). We only touch the OTHER selected items to mirror the delta;
// onLayoutUpdated skips commit() during the drag (no move event triggers it — only the grid's
// layout-updated event triggers it, which fires once at dragend after we've already committed below).

interface GroupDragSnapshot {
	anchorStartX: number;
	anchorStartY: number;
	/** Captured positions of all selected items EXCEPT the anchor at the moment of the first `move`. */
	followerPositions: Map<string, { x: number; y: number }>;
}

let groupDragSnap: GroupDragSnapshot | null = null;
// Flag to suppress the normal onLayoutUpdated commit path for the drag-end layout-updated event —
// we commit the entire group ourselves via applySelection, which would double-commit otherwise.
// Set to true after a group drag commits via applySelection; cleared on the next onLayoutUpdated
// call to absorb the layout-updated event that fires after dragend without double-committing.
let groupDragCommitting = false;

function onGroupDragMove(anchorId: string, newX: number, newY: number): void {
	if (selectedIds.value.size <= 1 || !selectedIds.value.has(anchorId)) {
		return; // Not a group drag — let the normal path handle it.
	}

	if (!groupDragSnap) {
		// First move event: snapshot all followers' current positions.
		const followers = new Map<string, { x: number; y: number }>();
		for (const id of selectedIds.value) {
			if (id === anchorId) continue;
			const it = layout.value.find((l) => l.i === id);
			if (it) followers.set(id, { x: it.x, y: it.y });
		}
		// The anchor's CURRENT grid position before this move is not yet available as a separate
		// "start" value — use newX/newY as the first anchor position; delta for this first event is 0.
		groupDragSnap = { anchorStartX: newX, anchorStartY: newY, followerPositions: followers };
	}

	// Compute delta since the drag started.
	const dx = newX - groupDragSnap.anchorStartX;
	const dy = newY - groupDragSnap.anchorStartY;

	// Apply delta to each follower live so they move alongside the anchor.
	const cols = grid.value.cols;
	layout.value = layout.value.map((it) => {
		if (it.i === anchorId || !selectedIds.value.has(it.i)) return it;
		const origin = groupDragSnap!.followerPositions.get(it.i);
		if (!origin) return it;
		const translated = translateItems([{ ...it, x: origin.x, y: origin.y }], dx, dy, cols);
		return { ...it, x: translated[0].x, y: translated[0].y };
	});
}

function onGroupDragEnd(anchorId: string, _newX: number, _newY: number): void {
	if (!groupDragSnap || !selectedIds.value.has(anchorId)) {
		groupDragSnap = null;
		return;
	}
	// Commit all selected items' final positions as one undo step — the same persist()+commit() path
	// that applySelection uses. Set the flag so onLayoutUpdated (which fires just after this from
	// layout-updated) skips its own commit, preventing a double undo entry.
	// The layout already reflects the final positions (onGroupDragMove already applied the delta).
	// Commit the whole group as one undo step using the same persist()+commit() path that
	// applySelection uses, but without the same-array no-op guard (layout IS already correct).
	groupDragCommitting = true; // onLayoutUpdated absorbs the layout-updated that fires after dragend
	persist();
	commit();
	groupDragSnap = null;
}
// #endregion

function onLayoutUpdated() {
	if (loading) {
		return;
	}
	persist();
	// An auto-height resize (and the reflow it triggers) isn't a user edit, so persist the new sizes
	// but don't add an undo step for it.
	if (autoHeightPending) {
		autoHeightPending = false;
		return;
	}
	// A group-drag end fires layout-updated AFTER onGroupDragEnd has already committed the whole
	// group as one undo step. Absorb that event (skip the duplicate commit) then clear the flag.
	if (groupDragCommitting) {
		groupDragCommitting = false;
		return;
	}
	commit();
}

// #region Keyboard alternative to drag (edit mode)
const liveMessage = ref("");
let announceToggle = false;
function announce(key: string, params: Record<string, unknown> = {}): void {
	// A trailing no-break space makes an identical repeat message a change, so a screen reader speaks it again.
	announceToggle = !announceToggle;
	liveMessage.value = i18n.global.t(`plugins.flexibleLayouts.editor.kb.${key}`, params) + (announceToggle ? "\u00a0" : "");
}
function titleOf(item: GridItemModel): string {
	return item.title || describeWidget(item.widget).title;
}
let nudgePending = false;
function onKeyboardGrab(id: string): void {
	const item = layout.value.find((it) => it.i === id);
	if (!item) { return; }
	announce(item.locked ? "locked" : "grabbed", { name: titleOf(item) });
}
/** One key press: move the panel by (dx, dy) cells or resize it by (dw, dh), kept inside the grid. */
function onKeyboardNudge(id: string, dx: number, dy: number, dw: number, dh: number): void {
	const item = layout.value.find((it) => it.i === id);
	if (!item) { return; }
	if (item.locked) { announce("locked", { name: titleOf(item) }); return; }
	const cols = grid.value.cols;
	const w = Math.min(cols, Math.max(1, item.w + dw));
	const h = Math.max(1, item.h + dh);
	const x = Math.min(cols - w, Math.max(0, item.x + dx));
	const y = Math.max(0, item.y + dy);
	if (x === item.x && y === item.y && w === item.w && h === item.h) {
		announce("atEdge", { name: titleOf(item) });
		return;
	}
	layout.value = layout.value.map((it) => (it.i === id ? { ...it, x, y, w, h } : it));
	persist();
	nudgePending = true;
	if (dw || dh) {
		announce("resized", { name: titleOf(item), w, h });
	} else {
		announce("moved", { name: titleOf(item), col: x + 1, row: y + 1 });
	}
}
/** The session ended (Enter/Escape/focus left): everything moved since the grab is ONE undo step. */
function onKeyboardNudgeEnd(): void {
	if (nudgePending) {
		nudgePending = false;
		commit();
	}
	announce("dropped");
}
// #endregion

// Auto-height: a panel asked for its cell to fit its content. Apply it to the layout (which reflows
// the panels below); onLayoutUpdated then persists without recording an undo step.
let autoHeightPending = false;
function onAutoHeight(id: string, h: number): void {
	const idx = layout.value.findIndex((it) => it.i === id);
	if (idx < 0 || layout.value[idx].h === h) {
		return;
	}
	autoHeightPending = true;
	layout.value = layout.value.map((it, i) => (i === idx ? { ...it, h } : it));
}

// Find the first free slot (scanning top→bottom, left→right) a panel of the given size fits into
// without overlapping any existing panel - so a new/duplicated/imported panel drops into gaps beside
// shorter panels instead of always stacking below the tallest one. Same scan order as repack().
function findFreeSlot(w: number, h: number): { x: number; y: number; w: number } {
	const cols = grid.value.cols;
	const clampedW = Math.min(w, cols);
	const overlaps = (x: number, y: number): boolean =>
		layout.value.some((p) => x < p.x + p.w && x + clampedW > p.x && y < p.y + p.h && y + h > p.y);
	for (let y = 0; ; y++) {
		for (let x = 0; x + clampedW <= cols; x++) {
			if (!overlaps(x, y)) {
				return { x, y, w: clampedW };
			}
		}
	}
}

// Place the given items into the first free slot (scanning top→bottom, left→right), preserving each
// panel's size, then commit. Locked items are repacked too (this is an explicit, undoable action).
function repack(ordered: Array<GridItemModel>): void {
	const cols = grid.value.cols;
	const placed: Array<GridItemModel> = [];
	const overlaps = (x: number, y: number, w: number, h: number): boolean =>
		placed.some((p) => x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y);
	for (const it of ordered) {
		const w = Math.min(it.w, cols);
		let px = 0;
		let py = 0;
		search: for (py = 0; ; py++) {
			for (px = 0; px + w <= cols; px++) {
				if (!overlaps(px, py, w, it.h)) {
					break search;
				}
			}
		}
		placed.push({ ...it, x: px, y: py, w });
	}
	layout.value = placed;
	persist();
	commit();
}

// "Tidy up": keep reading order (top→bottom, left→right), just remove gaps/overlaps - the panels
// stay roughly where they were.
function rearrangeAll(): void {
	repack([...layout.value].sort((a, b) => a.y - b.y || a.x - b.x));
}

// "Pack tight": first-fit-decreasing (largest panels first), which fills small panels into the gaps
// the big ones leave - removing far more dead space, at the cost of reordering the panels.
function packAll(): void {
	repack([...layout.value].sort((a, b) => (b.w * b.h) - (a.w * a.h) || a.y - b.y || a.x - b.x));
}

function addWidget(payload: { widget: Widget; size: { w: number; h: number }; configure: boolean }) {
	const slot = findFreeSlot(payload.size.w, payload.size.h);
	const item: GridItemModel = {
		i: newItemId(),
		x: slot.x,
		y: slot.y,
		w: slot.w,
		h: payload.size.h,
		widget: payload.widget,
	};
	layout.value = [...layout.value, item];
	persist();
	commit();
	// Freeform widgets need configuring (a blank command/value is useless), so open properties now. A tabs
	// widget's point is its tabs, so it goes straight to the tab editor instead.
	if (payload.widget.type === "tabs") {
		openGroupEditor(item.i);
	} else if (payload.configure) {
		openProperties(item.i);
	}
}

function addItem(item: GridItemModel) {
	// Imported panel: drop it into the first free slot, keeping its size/config.
	const slot = findFreeSlot(item.w, item.h);
	layout.value = [...layout.value, { ...item, x: slot.x, y: slot.y, w: slot.w }];
	persist();
	commit();
}

// First-edit "use current layout" choice (only on built-in pages that provide a seed).
function applySeed() {
	if (props.seed) {
		layout.value = props.seed();
		persist();
		commit();
	}
}

function removeItem(id: string) {
	layout.value = layout.value.filter((it) => it.i !== id);
	if (selectedIds.value.has(id)) {
		const next = new Set(selectedIds.value);
		next.delete(id);
		selectedIds.value = next;
	}
	persist();
	commit();
}

function duplicateItem(id: string) {
	const item = layout.value.find((it) => it.i === id);
	if (!item) {
		return;
	}
	const slot = findFreeSlot(item.w, item.h);
	const copy = { ...reidItem(item), x: slot.x, y: slot.y, w: slot.w };
	layout.value = [...layout.value, copy];
	persist();
	commit();
}

function toggleLock(id: string) {
	layout.value = layout.value.map((it) => (it.i === id ? { ...it, locked: !it.locked } : it));
	persist();
	commit();
}

function exportPanelById(id: string) {
	const item = layout.value.find((it) => it.i === id);
	if (item) {
		exportPanel(item, describeWidget(item.widget).title);
	}
}

// #region Per-widget properties editing
const propertiesOpen = ref(false);
const propertiesMounted = useLazyDialog(propertiesOpen);
const editingId = ref<string | null>(null);
const editingItem = ref<GridItemModel | null>(null);

/** Shortcuts already used by OTHER widgets on this page (groups included), so the dialog can flag a duplicate. */
const takenHotkeys = computed(() => {
	const found: Array<string> = [];
	forEachItemWidget(layout.value.filter((it) => it.i !== editingId.value), (w) => {
		const hk = (w as { hotkey?: string }).hotkey;
		if (hk) { found.push(hk); }
	});
	return found;
});

function openProperties(id: string) {
	const item = layout.value.find((it) => it.i === id);
	if (!item) {
		return;
	}
	editingId.value = id;
	editingItem.value = item;
	propertiesOpen.value = true;
}

function saveProperties(payload: { widget: Widget; conditions: Array<ConditionRule>; colors: PanelColors; typography: Typography; fit: boolean | undefined; autoHeight: boolean | undefined; icon: string | undefined; tooltip: string | undefined; lockWhilePrinting: boolean | undefined; panelChrome: boolean | undefined; geometry: { x: number; y: number; w: number; h: number } }) {
	layout.value = layout.value.map((it) =>
		it.i === editingId.value
			? { ...it, widget: payload.widget, conditions: payload.conditions, colors: payload.colors, typography: payload.typography, fit: payload.fit, autoHeight: payload.autoHeight, icon: payload.icon, tooltip: payload.tooltip, lockWhilePrinting: payload.lockWhilePrinting, panelChrome: payload.panelChrome, ...payload.geometry }
			: it);
	persist();
	commit();
}

/**
 * A widget updating its own config (see util/widgetPatch.ts) - e.g. a probe diameter typed into
 * the widget itself, remembered next time without opening Properties. Merged into the existing
 * widget object rather than replacing it, since a patch only ever carries the field(s) that
 * changed. No extra debounce here beyond persist()'s own: the widget side only calls this on
 * change/blur, never per keystroke (see the widgets themselves), so calls already arrive at most
 * once per completed edit - commit() runs synchronously in the same call as persist(), so there's
 * no window where a value is persisted but not yet an undo step (a real gap an earlier design of
 * this had, caught in review).
 */
function patchWidget(id: string, patch: Record<string, unknown>) {
	layout.value = layout.value.map((it) =>
		it.i === id ? { ...it, widget: { ...it.widget, ...patch } as Widget } : it);
	persist();
	commit();
}
// #endregion

// #region Group (custom panel) contents editing
const groupEditorOpen = ref(false);
const groupEditorMounted = useLazyDialog(groupEditorOpen);
const groupId = ref<string | null>(null);
const editingGroup = ref<Extract<Widget, { type: "group" }> | null>(null);

const tabsEditorOpen = ref(false);
const tabsEditorMounted = useLazyDialog(tabsEditorOpen);
const editingTabs = ref<Extract<Widget, { type: "tabs" }> | null>(null);

/** "Edit contents" of a container: a group opens the group editor, a tabs widget its tab editor. */
function openGroupEditor(id: string) {
	const item = layout.value.find((it) => it.i === id);
	if (!item) {
		return;
	}
	groupId.value = id;
	if (item.widget.type === "group") {
		editingGroup.value = item.widget;
		groupEditorOpen.value = true;
	} else if (item.widget.type === "tabs") {
		editingTabs.value = item.widget;
		tabsEditorOpen.value = true;
	}
}

function saveGroup(widget: Extract<Widget, { type: "group" }>) {
	layout.value = layout.value.map((it) => (it.i === groupId.value ? { ...it, widget } : it));
	persist();
	commit();
}
function saveTabs(widget: Extract<Widget, { type: "tabs" }>) {
	layout.value = layout.value.map((it) => (it.i === groupId.value ? { ...it, widget } : it));
	persist();
	commit();
}
// #endregion

// #region Copy / cut / paste / duplicate (model/widgetClipboard.ts)
const uiStore = useUiStore();
const clipboardMemory = useClipboardMemory();
const editorId = Symbol("flex-page-editor");
// The status region is mounted alongside the real page; before the user has pressed on either, the real page owns
// the shortcuts.
const isPrimaryEditor = computed(() => !isStatusRegion.value);
const ownsShortcuts = () => editMode.value && isActiveEditor(editorId, isPrimaryEditor.value);

function selectedItems(): Array<GridItemModel> {
	return layout.value.filter((it) => selectedIds.value.has(it.i));
}
function notify(level: LogLevel, key: string, params?: Record<string, unknown>) {
	uiStore.log(level, i18n.global.t(`plugins.flexibleLayouts.editor.clipboard.${key}`, params ?? {}));
}
function hasTextSelection(): boolean {
	return (window.getSelection?.()?.toString() ?? "").length > 0;
}

/** Copy the selection into the in-memory slot; returns the text for the system clipboard. */
function stashSelection(): string | null {
	const items = selectedItems();
	if (items.length === 0) {
		return null;
	}
	const payload = buildClipboardPayload(items);
	setClipboardMemory(payload);
	return serializeClipboard(payload);
}
function removeSelected() {
	const drop = selectedIds.value;
	layout.value = layout.value.filter((it) => !drop.has(it.i));
	clearSelection();
	persist();
	commit();
}

async function copySelected() {
	const text = stashSelection();
	if (text === null) {
		return;
	}
	await writeSystemClipboard(text);
	notify(LogLevel.info, "didCopy", { count: selectedCount.value });
}
async function cutSelected() {
	const text = stashSelection();
	if (text === null) {
		return;
	}
	const count = selectedCount.value;
	await writeSystemClipboard(text);
	removeSelected();
	notify(LogLevel.info, "didCut", { count });
}
function duplicateSelected() {
	const items = selectedItems();
	if (items.length === 0) {
		return;
	}
	pasteFromPayload(buildClipboardPayload(items), false);
}

function pasteFromPayload(payload: ClipboardPayload, warnMissing = true) {
	const placed = placePasted(layout.value, payload.items, grid.value.cols);
	if (placed.length === 0) {
		return;
	}
	layout.value = [...layout.value, ...placed];
	selectedIds.value = new Set(placed.map((p) => p.i));
	persist();
	commit(); // one undo step, however many items
	notify(LogLevel.success, "didPaste", { count: placed.length });
	const missing = warnMissing && payload.requires.length > 0 ? computeMissing(payload.requires) : [];
	if (missing.length > 0) {
		notify(LogLevel.warning, "missingPlugins", { plugins: missing.map((d) => d.name).join(", ") });
	}
}
function pasteFromMemory() {
	const payload = clipboardMemory.value;
	if (payload) {
		pasteFromPayload(payload);
	}
}

const pasteDialogOpen = ref(false);
const pasteText = ref("");
const pasteTextInvalid = ref(false);
function openPasteDialog() {
	pasteText.value = "";
	pasteTextInvalid.value = false;
	pasteDialogOpen.value = true;
}
function confirmPasteText() {
	const parsed = parseClipboardText(pasteText.value);
	if (!parsed.ok) {
		pasteTextInvalid.value = true;
		return;
	}
	pasteDialogOpen.value = false;
	pasteFromPayload(parsed.payload);
}

// The DOM clipboard events, not navigator.clipboard: no permission prompt, and they work over the plain HTTP that
// DWC is usually served on. Ctrl+C / Ctrl+X / Ctrl+V therefore also work on a phone with a keyboard.
function onCopyEvent(e: ClipboardEvent) {
	if (!ownsShortcuts() || selectedCount.value === 0 || shouldIgnoreClipboardEvent(e.target) || hasTextSelection()) {
		return;
	}
	const text = stashSelection();
	if (text === null) {
		return;
	}
	e.clipboardData?.setData("text/plain", text);
	e.preventDefault();
	notify(LogLevel.info, "didCopy", { count: selectedCount.value });
}
function onCutEvent(e: ClipboardEvent) {
	if (!ownsShortcuts() || selectedCount.value === 0 || shouldIgnoreClipboardEvent(e.target) || hasTextSelection()) {
		return;
	}
	const text = stashSelection();
	if (text === null) {
		return;
	}
	e.clipboardData?.setData("text/plain", text);
	e.preventDefault();
	const count = selectedCount.value;
	removeSelected();
	notify(LogLevel.info, "didCut", { count });
}
function onPasteEvent(e: ClipboardEvent) {
	if (!ownsShortcuts() || shouldIgnoreClipboardEvent(e.target)) {
		return;
	}
	const parsed = parseClipboardText(e.clipboardData?.getData("text/plain"));
	if (parsed.ok) {
		e.preventDefault();
		pasteFromPayload(parsed.payload);
	} else if (parsed.reason === "empty" && clipboardMemory.value) {
		// The browser gave us no text at all (some contexts withhold it): fall back to what we copied ourselves.
		e.preventDefault();
		pasteFromMemory();
	} else if (parsed.reason === "newer") {
		e.preventDefault();
		notify(LogLevel.warning, "newer");
	}
	// Anything else is somebody else's clipboard text: leave it alone.
}
onMounted(() => {
	document.addEventListener("copy", onCopyEvent);
	document.addEventListener("cut", onCutEvent);
	document.addEventListener("paste", onPasteEvent);
});
onBeforeUnmount(() => {
	document.removeEventListener("copy", onCopyEvent);
	document.removeEventListener("cut", onCutEvent);
	document.removeEventListener("paste", onPasteEvent);
});
// #endregion

// Keyboard undo/redo/duplicate while editing this page.
function onKeydown(e: KeyboardEvent) {
	if (!editMode.value || !(e.ctrlKey || e.metaKey)) {
		return;
	}
	const key = e.key.toLowerCase();
	if (key === "d" && !e.shiftKey && !e.altKey) {
		if (ownsShortcuts() && selectedCount.value > 0 && !shouldIgnoreClipboardEvent(e.target)) {
			e.preventDefault(); // otherwise the browser bookmarks the page
			duplicateSelected();
		}
		return;
	}
	if (key === "z" && !e.shiftKey) {
		e.preventDefault();
		undo();
	} else if ((key === "z" && e.shiftKey) || key === "y") {
		e.preventDefault();
		redo();
	}
}
onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));

onBeforeUnmount(() => {
	// Flush any pending debounced save so edits aren't lost when navigating away mid-timer.
	if (saveTimer) {
		clearTimeout(saveTimer);
		store.setItemsForBp(props.pageId, JSON.parse(JSON.stringify(layout.value)), props.kind ?? "custom", activeBp.value);
	}
});
</script>

<style scoped>
.flex-page {
	min-height: 200px;
}
/* Full page: at least one viewport tall below the app bar (Vuetify pads v-main by --v-layout-top), so
   scrolled to the bottom the page fills the screen exactly with the status region above the fold. A
   min-height rather than a fixed height so a grid taller than the screen still just scrolls. */
.flex-page--full {
	min-height: calc(100dvh - var(--v-layout-top, 64px));
}
.flex-fallback-wrap {
	position: relative;
}
/* Visually hidden but still read by screen readers (the keyboard move/resize announcements). */
.fl-sr-only {
	position: absolute;
	width: 1px;
	height: 1px;
	margin: -1px;
	padding: 0;
	overflow: hidden;
	clip: rect(0, 0, 0, 0);
	white-space: nowrap;
	border: 0;
}
.flex-interaction-lock {
	position: absolute;
	inset: 0;
	z-index: 3;
	cursor: not-allowed;
	display: flex;
	align-items: flex-start;
	justify-content: flex-end;
	padding: 3px;
	background: rgba(var(--v-theme-surface), 0.04);
}
.flex-interaction-lock .v-icon {
	opacity: 0.45;
}
.flex-page-toolbar {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 8px;
	padding: 6px 8px;
	position: sticky;
	/* Stick just below the app bar (its height is the layout-top inset Vuetify pads v-main with).
	   With top:0 it would stick behind the fixed app bar and scroll out of view. */
	top: var(--v-layout-top, 64px);
	z-index: 6;
	/* Translucent so the panels read through it ("like it's not there"); the blur keeps the buttons
	   legible over whatever is underneath. Opaque on hover when you're actually using it. */
	background: rgba(var(--v-theme-surface), 0.55);
	backdrop-filter: blur(6px);
	border-bottom: 1px solid rgba(var(--v-border-color), calc(var(--v-border-opacity) * 0.6));
	border-radius: 0 0 6px 6px;
	transition: background 0.15s ease;
}
.flex-page-toolbar:hover {
	background: rgba(var(--v-theme-surface), 0.9);
}
</style>
