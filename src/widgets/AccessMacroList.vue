<template>
	<!-- DWC's macro browser also renames, deletes and uploads files; an Operator can only RUN a macro, so without `manageFiles` this shows the
		 run-only macro buttons instead (model/access.ts, `panelNeedsRunOnlySwap`). -->
	<div v-if="runOnly" class="fill-height">
		<MacrosWidget :widget="macrosWidget" />
	</div>
	<component :is="macroList" v-else />
</template>

<script setup lang="ts">
import { computed, resolveComponent } from "vue";

import { panelNeedsRunOnlySwap } from "../model/access";
import { createDefaultWidget } from "../model/document";
import type { Widget } from "../model/document";
import MacrosWidget from "./MacrosWidget.vue";

const macroList = resolveComponent("MacroList");
const runOnly = computed(() => panelNeedsRunOnlySwap("MacroList"));
const macrosWidget = createDefaultWidget("macros") as Extract<Widget, { type: "macros" }>;
</script>
