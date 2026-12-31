<template>
  <div class="mc-root fill-height d-flex flex-column pa-1" :class="{ 'mc-frozen': disabledNow }">
    <!-- Path bar: only once inside a sub-folder -->
    <div v-if="canGoUp" class="mc-bar flex-shrink-0">
      <v-btn icon="mdi-arrow-up-bold-box-outline" size="x-small" variant="text" density="comfortable" class="mc-up"
             :title="$t('plugins.flexibleLayouts.files.up')" :aria-label="$t('plugins.flexibleLayouts.files.up')" @click="goUp" />
      <span class="mc-path text-truncate" :title="currentDir">{{ relPath }}</span>
    </div>

    <div v-if="loading" class="text-medium-emphasis text-caption pa-2">{{ $t("plugins.flexibleLayouts.macros.loading") }}</div>
    <div v-else-if="!dirs.length && !shownFiles.length" class="text-medium-emphasis text-caption pa-2">{{ $t("plugins.flexibleLayouts.macros.none") }}</div>
    <div v-else class="mc-grid" :style="{ gridTemplateColumns: `repeat(${widget.columns || 2}, 1fr)` }">
      <v-btn v-for="d in dirs" :key="'d:' + d" size="small" variant="tonal" color="secondary"
             class="text-none mc-btn mc-dir" :disabled="disabledNow" prepend-icon="mdi-folder-outline"
             :style="buttonStyle" @click="openDir(d)">{{ d }}</v-btn>
      <v-btn v-for="f in shownFiles" :key="'f:' + f" size="small" variant="tonal" :color="overrideColor || widget.color || 'primary'"
             class="text-none mc-btn mc-file" :disabled="disabledNow || isRunning(f)" :prepend-icon="isRunning(f) ? 'mdi-loading mdi-spin' : 'mdi-cog-play'"
             :style="buttonStyle" @click="press(f)">{{ pretty(f) }}</v-btn>
    </div>

    <v-dialog v-model="confirmOpen" max-width="400" :attach="attach">
      <v-card>
        <v-card-title>{{ $t("plugins.flexibleLayouts.macros.confirmTitle") }}</v-card-title>
        <v-card-text class="mc-pending">{{ pendingPath }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" class="mc-cancel" @click="confirmOpen = false">{{ $t("generic.cancel") }}</v-btn>
          <v-btn class="mc-ok" :color="widget.color || 'primary'" :disabled="disabledNow" @click="confirmRun">{{ $t("generic.ok") }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script lang="ts">
import { reactive } from "vue";

// Shared, so a macro still shows as running after its tab is left and reopened, and in a second Macros widget.
const running = reactive(new Set<string>());
</script>

<script setup lang="ts">
import { computed, ref, watch } from "vue";

import { useMachineStore } from "@/stores/machine";
import { LogLevel, useUiStore } from "@/stores/ui";

import type { Widget } from "../model/document";

const props = defineProps<{
  widget: Extract<Widget, { type: "macros" }>;
  overrideColor?: string;
  disabled?: boolean;
  /** Passed to the confirm dialog, for tests. */
  attach?: boolean | string;
}>();
const machineStore = useMachineStore();
const uiStore = useUiStore();

const disabledNow = computed(() => props.disabled || uiStore.uiFrozen);
const dirs = ref<Array<string>>([]);
const files = ref<Array<string>>([]);
const loading = ref(false);
const confirmOpen = ref(false);
const pendingPath = ref("");

// DWC's own macro browser (components/lists/MacroList.vue) never hardcodes "0:/macros" - it always
// resolves against the live object model's directories.macros, since RRF (M505) lets that be
// customised away from the default. A widget that hardcodes the literal default string silently
// queries the wrong folder - and reports "empty" - on any machine that's changed it.
const omMacrosDir = computed(() => {
  const macros = (machineStore.model as { directories?: { macros?: string } } | null)?.directories?.macros;
  return macros || "0:/macros";
});

// The configured folder is the navigation root; the user can drill into sub-folders but not above it.
const root = computed(() => props.widget.folder || omMacrosDir.value);
const currentDir = ref(root.value);
watch(root, (r) => { currentDir.value = r; });

const canGoUp = computed(() => currentDir.value.length > root.value.length);
const relPath = computed(() => currentDir.value.slice(root.value.length).replace(/^\/+/, ""));

// The object model reports directories with a trailing slash
function childPath(name: string): string { return `${currentDir.value.replace(/\/+$/, "")}/${name}`; }

function openDir(name: string): void {
  currentDir.value = childPath(name);
}
function goUp(): void {
  const parent = currentDir.value.replace(/\/[^/]+$/, "");
  currentDir.value = parent.length >= root.value.length ? parent : root.value;
}

// A slow listing of the folder just left must not overwrite the one now showing.
let loadSeq = 0;
async function load(): Promise<void> {
  const seq = ++loadSeq;
  confirmOpen.value = false;
  if (!machineStore.isConnected) { dirs.value = []; files.value = []; loading.value = false; return; }
  loading.value = true;
  try {
    const list = await machineStore.getFileList(currentDir.value);
    if (seq !== loadSeq) return;
    dirs.value = list.filter((f) => f.isDirectory).map((f) => f.name).sort();
    // No extension filter - RRF's own macro convention (and DWC's own macro browser,
    // components/lists/MacroList.vue) is that user macros typically have NO extension at all (e.g.
    // "Preheat PLA", "Load Filament"), unlike config/homing files which end in .g. Requiring ".g"
    // here silently hid every conventionally-named macro folder, showing "empty" despite real files.
    files.value = list.filter((f) => !f.isDirectory).map((f) => f.name).sort();
  } catch (e) {
    if (seq !== loadSeq) return;
    dirs.value = [];
    files.value = [];
  }
  loading.value = false;
}
watch([() => machineStore.isConnected, currentDir], load, { immediate: true });

const shownFiles = computed(() => (props.widget.hideBak ? files.value.filter((f) => !/\.bak$/i.test(f)) : files.value));
const buttonStyle = computed(() => {
  const { rowHeight, textSize } = props.widget;
  // A cleared number field leaves an empty string behind, so only a positive number applies
  return {
    ...(Number(rowHeight) > 0 ? { minHeight: `${rowHeight}px` } : {}),
    ...(Number(textSize) > 0 ? { fontSize: `${textSize}px` } : {}),
  };
});
function isRunning(name: string): boolean { return running.has(childPath(name)); }

function pretty(name: string): string { return name.replace(/\.g$/i, ""); }

function press(name: string): void {
  if (disabledNow.value || isRunning(name)) return;
  const path = childPath(name);
  if (props.widget.confirm) {
    pendingPath.value = path;
    confirmOpen.value = true;
  } else {
    run(path);
  }
}
function confirmRun(): void {
  confirmOpen.value = false;
  if (disabledNow.value || running.has(pendingPath.value)) return;
  run(pendingPath.value);
}
function run(path: string): void {
  // RRF reads a lone ' inside a quoted string as "lower-case the next letter", so double it
  running.add(path);
  void Promise.resolve(machineStore.sendCode(`M98 P"${path.replace(/'/g, "''")}"`, false, false))
    .catch((e: unknown) => uiStore.makeNotification(LogLevel.error, "Macro failed", (e as Error)?.message ?? String(e)))
    .finally(() => running.delete(path));
}
</script>

<style scoped>
.mc-root { min-height: 0; }
.mc-frozen { opacity: 0.5; pointer-events: none; }
.mc-bar { display: flex; align-items: center; gap: 4px; padding: 0 2px 2px; }
.mc-path { font-size: 0.7rem; opacity: 0.7; font-family: var(--fl-font-mono, monospace); min-width: 0; }
.mc-grid { display: grid; gap: 4px; overflow-y: auto; min-height: 0; }
.mc-btn { min-width: 0; }
.mc-btn :deep(.v-btn__content) { overflow: hidden; text-overflow: ellipsis; }
.mc-pending { word-break: break-all; }
</style>
