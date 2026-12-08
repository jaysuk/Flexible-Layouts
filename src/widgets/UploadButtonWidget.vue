<template>
	<div class="fill-height d-flex align-center">
		<UploadTargetMenu v-if="uploadTargetMenu" />
		<UploadButton v-else />
	</div>
</template>

<script setup lang="ts">
import type { Widget } from "../model/document";
import { uploadTargetMenu } from "../model/uploadMenu";
import UploadTargetMenu from "./UploadTargetMenu.vue";

defineProps<{ widget: Extract<Widget, { type: "uploadButton" }> }>();
</script>
