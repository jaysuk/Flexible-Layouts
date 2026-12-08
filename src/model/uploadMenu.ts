/**
 * Upload button style. DWC 3.7.0-beta.1 gave the top-bar upload button a menu of destinations
 * (start a job, G-code files, macros, filaments, system/firmware); beta.2 cut it back to a single
 * "Upload & Start". This opts a device back into the menu, which `UploadTargetMenu.vue` provides in
 * place of DWC's button. Per device, so it lives in localStorage rather than the layout document,
 * and is a reactive ref so flipping it in Settings applies without a reload.
 */
import { ref } from "vue";

const KEY = "flexibleLayouts.uploadTargetMenu";

function read(): boolean {
	try {
		return window.localStorage.getItem(KEY) === "1";
	} catch {
		return false;
	}
}

/** True when this device's upload button opens the destination menu instead of DWC's Upload & Start. */
export const uploadTargetMenu = ref(read());

export function setUploadTargetMenu(on: boolean): void {
	uploadTargetMenu.value = on;
	try {
		window.localStorage.setItem(KEY, on ? "1" : "0");
	} catch { /* private mode / blocked storage: still applies for this session */ }
}
