<template>
	<v-dialog :model-value="modelValue" max-width="480" scrollable
			  @update:model-value="emit('update:modelValue', $event)">
		<v-card>
			<v-card-title class="d-flex align-center">
				<v-icon class="me-2">mdi-palette</v-icon>
				{{ $t("plugins.flexibleLayouts.theme.title") }}
				<v-spacer />
				<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.close')" icon="mdi-close" variant="text" density="comfortable"
					   @click="emit('update:modelValue', false)" />
			</v-card-title>

			<v-card-text style="max-height: 70vh;">
				<v-switch v-model="theme.enabled" color="primary" hide-details density="compact"
						  :label="$t('plugins.flexibleLayouts.theme.enable')" @update:model-value="apply" />
				<div class="text-caption text-medium-emphasis mb-3">
					{{ $t("plugins.flexibleLayouts.theme.help") }}
				</div>

				<template v-if="theme.enabled">
					<v-switch v-model="theme.dark" color="primary" hide-details density="compact" class="mb-2"
							  :label="$t('plugins.flexibleLayouts.theme.darkBase')" @update:model-value="apply" />

					<div v-for="token in tokens" :key="token" class="d-flex align-center mb-2 ga-3">
						<input type="color" class="flex-color-input" :aria-label="$t(`plugins.flexibleLayouts.colors.${token}`)" :value="theme.colors[token] || fallback(token)"
							   @input="setColor(token, ($event.target as HTMLInputElement).value)" />
						<span class="text-body-2 flex-grow-1">{{ $t(`plugins.flexibleLayouts.colors.${token}`) }}</span>
						<v-btn v-if="theme.colors[token]" icon="mdi-close" size="x-small" variant="text"
							   :title="$t('plugins.flexibleLayouts.theme.clear')" @click="clearColor(token)" />
					</div>

					<v-btn variant="text" size="small" color="error" prepend-icon="mdi-restore" class="mt-2"
						   @click="resetAll">
						{{ $t("plugins.flexibleLayouts.theme.reset") }}
					</v-btn>
				</template>

				<!-- Named custom colours: a reusable palette surfaced in every widget/panel colour picker.
					 Works whether or not the global theme above is enabled (the literal value is stored). -->
				<v-divider class="my-4" />
				<div class="d-flex align-center mb-1">
					<span class="text-title-small flex-grow-1">{{ $t("plugins.flexibleLayouts.theme.customColors") }}</span>
					<v-btn size="x-small" variant="tonal" prepend-icon="mdi-plus" @click="addCustomColor">
						{{ $t("plugins.flexibleLayouts.conditions.add") }}
					</v-btn>
				</div>
				<div class="text-caption text-medium-emphasis mb-2">{{ $t("plugins.flexibleLayouts.theme.customColorsHint") }}</div>
				<div v-for="(c, i) in customColors" :key="i" class="d-flex align-center mb-2 ga-3">
					<input type="color" class="flex-color-input" :aria-label="c.name || $t('plugins.flexibleLayouts.theme.colorName')" :value="c.value"
						   @input="c.value = ($event.target as HTMLInputElement).value" />
					<v-text-field v-model="c.name" density="compact" variant="outlined" hide-details class="flex-grow-1"
								  :label="$t('plugins.flexibleLayouts.theme.colorName')" />
					<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.delete')" icon="mdi-close" size="x-small" variant="text" color="error" @click="removeCustomColor(i)" />
				</div>

				<!-- Global font override (per profile, independent of the theme toggle) -->
				<v-divider class="my-4" />
				<div class="text-title-small mb-1">{{ $t("plugins.flexibleLayouts.theme.fontsTitle") }}</div>
				<div class="text-caption text-medium-emphasis mb-2">{{ $t("plugins.flexibleLayouts.theme.fontsHint") }}</div>
				<v-combobox :model-value="theme.fontFamily ?? null" :items="FONT_CHOICES" density="compact" variant="outlined" hide-details clearable
							class="mb-2 flex-font-interface" :label="$t('plugins.flexibleLayouts.theme.fontInterface')"
							@update:model-value="setFont('fontFamily', $event)" />
				<v-combobox :model-value="theme.monoFontFamily ?? null" :items="MONO_FONT_CHOICES" density="compact" variant="outlined" hide-details clearable
							class="flex-font-mono" :label="$t('plugins.flexibleLayouts.theme.fontMono')"
							@update:model-value="setFont('monoFontFamily', $event)" />

				<!-- Top bar styling (per profile, independent of the theme toggle) -->
				<v-divider class="my-4" />
				<div class="text-title-small mb-2">{{ $t("plugins.flexibleLayouts.theme.headerTitle") }}</div>
				<div class="d-flex align-center mb-2 ga-3">
					<input type="color" class="flex-color-input" :aria-label="$t('plugins.flexibleLayouts.theme.headerColor')" :value="header.color || '#1e1e1e'"
						   @input="setHeader('color', ($event.target as HTMLInputElement).value)" />
					<span class="text-body-2 flex-grow-1">{{ $t("plugins.flexibleLayouts.theme.headerColor") }}</span>
					<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.clear')" v-if="header.color" icon="mdi-close" size="x-small" variant="text"
						   @click="setHeader('color', undefined)" />
				</div>
				<v-text-field :model-value="header.title" density="compact" variant="outlined" hide-details clearable
							  class="mb-2" :label="$t('plugins.flexibleLayouts.theme.headerText')"
							  @update:model-value="setHeader('title', $event)" />
				<v-text-field :model-value="header.logo" density="compact" variant="outlined" hide-details clearable
							  :label="$t('plugins.flexibleLayouts.theme.headerLogo')" placeholder="https://…"
							  @update:model-value="setHeader('logo', $event)" />
			</v-card-text>
		</v-card>
	</v-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount } from "vue";

import { useLayoutStore } from "../model/store";
import { FONT_CHOICES, MONO_FONT_CHOICES } from "../model/fontOverride";
import { applyTheme, THEME_TOKENS } from "../model/theme";

defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ "update:modelValue": [boolean] }>();

const store = useLayoutStore();
const theme = computed(() => store.document.value.theme);
const tokens = THEME_TOKENS;

const header = computed(() => {
	const doc = store.document.value;
	if (!doc.header) {
		doc.header = { items: [] };
	}
	return doc.header;
});
function setHeader(key: "color" | "title" | "logo", value: string | undefined | null) {
	header.value[key] = value || undefined;
}

// User-defined named colours (reused via every colour picker — see ColorSelect).
const customColors = computed(() => {
	const t = store.document.value.theme;
	if (!t.customColors) {
		t.customColors = [];
	}
	return t.customColors;
});
function addCustomColor() {
	customColors.value.push({ name: "", value: "#888888" });
}
function removeCustomColor(index: number) {
	customColors.value.splice(index, 1);
}

const FALLBACKS: Record<string, string> = {
	primary: "#1976d2",
	secondary: "#424242",
	background: "#fafafa",
	surface: "#ffffff",
	error: "#cf6679",
	info: "#2196f3",
	success: "#4caf50",
	warning: "#fb8c00",
	"card-actions": "#1E88E5",
	"card-title": "#383838",
	"main-menu-category": "#383838",
	"main-menu-route": "#383838",
	"macro-directory": "#BDBDBD",
	"chart-grid": "#BDBDBD",
};

function fallback(token: string): string {
	return FALLBACKS[token] ?? "#888888";
}

function apply() {
	applyTheme();
}

// Debounced: applyTheme() re-registers the whole Vuetify theme, and a native colour-picker drag
// fires dozens of raw input events per second - calling it on every one of them (as a direct `apply()`
// would) is the same "pegs the main thread until the tab gets killed" failure as PropertiesDialog's
// undebounced preview remount. Settling briefly after the last drag tick is imperceptible here and
// avoids it; the switches/clear/reset actions below stay on the instant `apply()` since they're
// discrete clicks, not a rapid stream.
let applyTimer: ReturnType<typeof setTimeout> | undefined;
function applyDebounced() {
	if (applyTimer !== undefined) {
		clearTimeout(applyTimer);
	}
	applyTimer = setTimeout(applyTheme, 200);
}
onBeforeUnmount(() => {
	if (applyTimer !== undefined) {
		clearTimeout(applyTimer);
	}
});

function setColor(token: string, value: string) {
	theme.value.colors[token] = value;
	applyDebounced();
}

function clearColor(token: string) {
	delete theme.value.colors[token];
	apply();
}

function setFont(key: "fontFamily" | "monoFontFamily", value: unknown) {
	const name = typeof value === "string" ? value.trim() : "";
	if (name) {
		theme.value[key] = name;
	} else {
		delete theme.value[key];
	}
	apply();
}

function resetAll() {
	theme.value.colors = {};
	apply();
}
</script>

<style scoped>
.flex-color-input {
	width: 40px;
	height: 28px;
	border: 1px solid rgba(var(--v-border-color), 0.4);
	border-radius: 4px;
	background: none;
	cursor: pointer;
	padding: 0;
}
</style>
