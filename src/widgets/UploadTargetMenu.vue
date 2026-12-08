<!-- The upload button with a destination menu, as DWC 3.7.0-beta.1 had it (DuetWebControl 14a69cdf,
	 removed again in c9015005). Shown instead of DWC's own Upload & Start button when the device opts in
	 (model/uploadMenu.ts). Unlike beta.1, starting a job and installing an update are refused while a
	 job is running, both in the menu and again once the file has been picked. -->
<template>
	<div>
		<v-menu :attach="attach">
			<template #activator="{ props: activatorProps }">
				<v-btn v-bind="activatorProps" :elevation="1"
					   :disabled="!machineStore.isConnected || uiStore.uiFrozen"
					   :title="$t('plugins.flexibleLayouts.uploadMenu.caption')">
					<v-icon class="mr-1">mdi-cloud-upload</v-icon>
					<span class="d-none d-sm-inline">{{ $t("plugins.flexibleLayouts.uploadMenu.caption") }}</span>
					<v-icon class="ml-1" size="small">mdi-menu-down</v-icon>
				</v-btn>
			</template>
			<v-list density="compact">
				<v-list-item v-for="target in targets" :key="target.key" :data-target="target.key"
							 :prepend-icon="target.icon" :disabled="blockedWhilePrinting(target)"
							 :title="$t(`plugins.flexibleLayouts.uploadMenu.${target.key}`)"
							 :subtitle="blockedWhilePrinting(target) ? $t('plugins.flexibleLayouts.uploadMenu.notWhilePrinting') : undefined"
							 @click="pick(target)" />
			</v-list>
		</v-menu>

		<input ref="fileInput" type="file" hidden @change="onFilesPicked" />

		<FirmwareUpdateDialog v-model:shown="controller.firmwareDialog.shown" :plan="controller.firmwareDialog.plan"
							  @confirmed="controller.onFirmwareUpdateConfirmed" @cancelled="controller.onFirmwareUpdateCancelled" />
		<ConfigUpdatedDialog v-model:shown="controller.configUpdatedDialog.shown" />
	</div>
</template>

<script setup lang="ts">
import JSZip from "jszip";
import { computed, ref } from "vue";

import i18n from "@/i18n";
import { useMachineStore } from "@/stores/machine";
import { LogLevel, useUiStore } from "@/stores/ui";
import Path from "@/utils/path";

import { isPrintingStatus } from "../util/printLock";

// Static imports on purpose - see FirmwareUpdateWidget.vue: only static `@/composables` and
// `DuetWebControl/components` imports are rewritten to `window.DWC.*` by the plugin build.
import { ConfigUpdatedDialog, FirmwareUpdateDialog } from "DuetWebControl/components";
import { useFirmwareInstallController } from "@/composables/useFirmwareInstallController";

// attach: passed straight to v-menu so a test can see the list (Vuetify teleports it to <body>)
defineProps<{ attach?: boolean | string }>();

type UploadTarget = "start" | "gcodes" | "macros" | "filaments" | "firmware";

interface TargetMeta {
	key: UploadTarget;
	icon: string;
	accept?: string;
	singleFile?: boolean;
	/** Refused while a job is running: another job cannot replace it, and an update must not race it. */
	notWhilePrinting?: boolean;
}

const GCODE_ACCEPT = ".g,.gcode,.gc,.gco,.nc,.ngc,.tap";

const targets: Array<TargetMeta> = [
	{ key: "start", icon: "mdi-play", accept: GCODE_ACCEPT, singleFile: true, notWhilePrinting: true },
	{ key: "gcodes", icon: "mdi-file-code", accept: GCODE_ACCEPT },
	{ key: "macros", icon: "mdi-polymer" },
	{ key: "filaments", icon: "mdi-radiobox-marked", accept: ".zip" },
	{ key: "firmware", icon: "mdi-package-down", notWhilePrinting: true },
];

const machineStore = useMachineStore();
const uiStore = useUiStore();
const controller = useFirmwareInstallController();

const printing = computed(() => isPrintingStatus(machineStore.model.state?.status));

function blockedWhilePrinting(target: TargetMeta): boolean {
	return !!target.notWhilePrinting && printing.value;
}

// .deb only installs in SBC mode; .crt/.key are HTTPS certificates (same list as DWC's own file list)
function firmwareAccept(): string {
	return machineStore.model.sbc ? ".zip,.bin,.uf2,.deb,.crt,.key" : ".zip,.bin,.uf2,.crt,.key";
}

const fileInput = ref<HTMLInputElement | null>(null);
let pendingTarget: TargetMeta | null = null;

function pick(target: TargetMeta) {
	if (blockedWhilePrinting(target) || !fileInput.value) {
		return;
	}
	pendingTarget = target;
	fileInput.value.accept = target.key === "firmware" ? firmwareAccept() : (target.accept ?? "");
	fileInput.value.multiple = !target.singleFile;
	fileInput.value.click();
}

async function onFilesPicked(event: Event) {
	const input = event.target as HTMLInputElement;
	const files = input.files ? Array.from(input.files) : [];
	input.value = "";
	const target = pendingTarget;
	pendingTarget = null;
	if (target === null || files.length === 0) {
		return;
	}
	// A job can start while the file dialog is open
	if (blockedWhilePrinting(target)) {
		uiStore.makeNotification(LogLevel.warning, i18n.global.t(`plugins.flexibleLayouts.uploadMenu.${target.key}`),
			i18n.global.t("plugins.flexibleLayouts.uploadMenu.notWhilePrinting"));
		return;
	}
	await upload(target.key, files);
}

// upload(), sendCode() and the firmware controller report their own failures, so only the ZIP
// expansion (the one step that does not) is reported here
async function upload(target: UploadTarget, files: Array<File>) {
	const directories = machineStore.model.directories;
	try {
		switch (target) {
			case "firmware":
				await controller.runFirmwareUpload(files);
				return;
			case "filaments":
				await machineStore.upload(await expandZips(files, directories.filaments));
				return;
			case "macros":
				await machineStore.upload(inDirectory(files, directories.macros));
				return;
			case "gcodes":
				await machineStore.upload(inDirectory(files, directories.gCodes));
				return;
			case "start": {
				const [payload] = inDirectory(files.slice(0, 1), directories.gCodes);
				await machineStore.upload(payload);
				// The upload can take a while; check again so a job started meanwhile is never replaced
				if (isPrintingStatus(machineStore.model.state?.status)) {
					uiStore.makeNotification(LogLevel.warning, i18n.global.t("plugins.flexibleLayouts.uploadMenu.start"),
						i18n.global.t("plugins.flexibleLayouts.uploadMenu.notStarted"));
					return;
				}
				await machineStore.sendCode(`M32 "${Path.escapeFilename(payload.filename)}"`);
				return;
			}
		}
	} catch (e) {
		console.warn(e);
		if (e instanceof ZipError) {
			uiStore.makeNotification(LogLevel.error, i18n.global.t("plugins.flexibleLayouts.uploadMenu.filaments"),
				i18n.global.t("plugins.flexibleLayouts.uploadMenu.zipFailed", { file: e.fileName }));
		}
	}
}

function inDirectory(files: Array<File>, directory: string): Array<{ filename: string; content: Blob }> {
	return files.map((file) => ({ filename: Path.combine(directory, file.name), content: file }));
}

class ZipError extends Error {
	constructor(readonly fileName: string, cause: unknown) {
		super(`Could not read ${fileName}`, { cause });
	}
}

// A filament set is exported as a ZIP of per-filament folders; unpack it into the filaments
// directory, as DWC's own file list does
async function expandZips(files: Array<File>, directory: string): Promise<Array<{ filename: string; content: Blob }>> {
	const entries: Array<{ filename: string; content: Blob }> = [];
	for (const file of files) {
		if (!/\.zip$/i.test(file.name)) {
			entries.push(...inDirectory([file], directory));
			continue;
		}
		try {
			const archive = await JSZip.loadAsync(file);
			const pending: Array<Promise<void>> = [];
			archive.forEach((relativePath, entry) => {
				if (!entry.dir) {
					pending.push(entry.async("blob").then((content) => {
						entries.push({ filename: Path.combine(directory, relativePath), content });
					}));
				}
			});
			await Promise.all(pending);
		} catch (e) {
			throw new ZipError(file.name, e);
		}
	}
	return entries;
}
</script>
