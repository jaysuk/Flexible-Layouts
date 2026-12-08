import { flushPromises, type VueWrapper } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mountInDwc, patchModel, notifications, resetDwc, sentCodes } from "dwc-plugin-test-kit";

import { setUploadTargetMenu, uploadTargetMenu } from "../model/uploadMenu";
import UploadButtonWidget from "../widgets/UploadButtonWidget.vue";
import UploadTargetMenu from "../widgets/UploadTargetMenu.vue";

// The kit's machine stub has no upload(); record what would be written. `onUpload` lets a test
// change the machine state mid-upload (a job starting while the file is in flight).
const uploaded: Array<string> = [];
let onUpload: (() => void) | null = null;
vi.mock("@/stores/machine", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/stores/machine")>();
	return {
		...actual,
		useMachineStore: () => ({
			...actual.useMachineStore(),
			async upload(fileOrFiles: Array<{ filename: string }> | { filename: string }) {
				for (const f of Array.isArray(fileOrFiles) ? fileOrFiles : [fileOrFiles]) {
					uploaded.push(f.filename);
				}
				onUpload?.();
			},
		}),
	};
});

const DIRECTORIES = { gCodes: "0:/gcodes", macros: "0:/macros", filaments: "0:/filaments", system: "0:/sys" };

function setStatus(status: string) {
	patchModel({ state: { status }, directories: DIRECTORIES });
}

async function openMenu(w: VueWrapper) {
	await w.find("button").trigger("click");
	await flushPromises();
}

async function pickFiles(w: VueWrapper, target: string, files: Array<File>) {
	await openMenu(w);
	await w.find(`[data-target="${target}"]`).trigger("click");
	const input = w.find("input[type=file]");
	Object.defineProperty(input.element, "files", { value: files, configurable: true });
	await input.trigger("change");
	await flushPromises();
}

const job = () => new File(["G1 X1"], "part.gcode");

describe("UploadTargetMenu", () => {
	beforeEach(() => {
		resetDwc();
		uploaded.length = 0;
		onUpload = null;
		setStatus("idle");
	});

	it("lists every destination", async () => {
		const w = mountInDwc(UploadTargetMenu, { props: { attach: true } });
		await openMenu(w);
		const keys = w.findAll("[data-target]").map((item) => item.attributes("data-target"));
		expect(keys).toEqual(["start", "gcodes", "macros", "filaments", "firmware"]);
	});

	it("Upload & Start uploads the job to gcodes and starts it with M32", async () => {
		const w = mountInDwc(UploadTargetMenu, { props: { attach: true } });
		await pickFiles(w, "start", [job()]);
		expect(uploaded).toEqual(["0:/gcodes/part.gcode"]);
		expect(sentCodes()).toContain('M32 "0:/gcodes/part.gcode"');
	});

	it("disables starting a job and installing an update while a job is running", async () => {
		setStatus("processing");
		const w = mountInDwc(UploadTargetMenu, { props: { attach: true } });
		await openMenu(w);
		const disabled = (key: string) => w.find(`[data-target="${key}"]`).classes().includes("v-list-item--disabled");
		expect(disabled("start")).toBe(true);
		expect(disabled("firmware")).toBe(true);
		expect(disabled("gcodes")).toBe(false);
		expect(disabled("macros")).toBe(false);
	});

	it("does not start a job when one began while the file dialog was open", async () => {
		const w = mountInDwc(UploadTargetMenu, { props: { attach: true } });
		await openMenu(w);
		await w.find('[data-target="start"]').trigger("click");
		setStatus("processing");
		const input = w.find("input[type=file]");
		Object.defineProperty(input.element, "files", { value: [job()], configurable: true });
		await input.trigger("change");
		await flushPromises();
		expect(uploaded).toEqual([]);
		expect(sentCodes()).toEqual([]);
		expect(notifications().length).toBeGreaterThan(0);
	});

	it("uploads but does not start when a job began during the upload", async () => {
		onUpload = () => setStatus("processing");
		const w = mountInDwc(UploadTargetMenu, { props: { attach: true } });
		await pickFiles(w, "start", [job()]);
		expect(uploaded).toEqual(["0:/gcodes/part.gcode"]);
		expect(sentCodes()).toEqual([]);
	});

	it("uploads plain files to their destination without starting anything", async () => {
		const w = mountInDwc(UploadTargetMenu, { props: { attach: true } });
		await pickFiles(w, "macros", [new File(["M98"], "a.g"), new File(["M98"], "b.g")]);
		await pickFiles(w, "gcodes", [job()]);
		expect(uploaded).toEqual(["0:/macros/a.g", "0:/macros/b.g", "0:/gcodes/part.gcode"]);
		expect(sentCodes()).toEqual([]);
	});

	it("unpacks a filament ZIP into the filaments directory", async () => {
		const { default: JSZip } = await import("jszip");
		const zip = new JSZip();
		zip.file("PLA/load.g", "M104 S200");
		zip.file("PLA/unload.g", "M104 S0");
		const bytes = await zip.generateAsync({ type: "arraybuffer" });
		const w = mountInDwc(UploadTargetMenu, { props: { attach: true } });
		await pickFiles(w, "filaments", [new File([bytes], "filaments.zip")]);
		// JSZip reads the File through FileReader, which outlasts flushPromises
		await vi.waitFor(() => expect(uploaded.length).toBe(2));
		expect(notifications()).toEqual([]);
		expect(uploaded.sort()).toEqual(["0:/filaments/PLA/load.g", "0:/filaments/PLA/unload.g"]);
	});
});

describe("UploadButtonWidget", () => {
	beforeEach(() => setUploadTargetMenu(false));

	it("shows DWC's own button by default and the menu once the setting is on", async () => {
		const stubs = { UploadButton: { template: "<div class='dwc-upload'/>" }, UploadTargetMenu: { template: "<div class='fl-upload-menu'/>" } };
		const w = mountInDwc(UploadButtonWidget, { props: { widget: { type: "uploadButton" } }, global: { stubs } });
		expect(w.find(".dwc-upload").exists()).toBe(true);
		expect(w.find(".fl-upload-menu").exists()).toBe(false);

		setUploadTargetMenu(true);
		await flushPromises();
		expect(uploadTargetMenu.value).toBe(true);
		expect(w.find(".fl-upload-menu").exists()).toBe(true);
		expect(w.find(".dwc-upload").exists()).toBe(false);
		setUploadTargetMenu(false);
	});
});
