/** What DWC's own Explorer and editor do, checked against Flexible Layouts' replacements. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import type { EditorView } from "@codemirror/view";
import { dwc, mountInDwc, sentCodes } from "dwc-plugin-test-kit";
import { defineComponent, h } from "vue";

import Events from "@/utils/events";

import ExplorerPanel from "../widgets/ExplorerPanel.vue";
import GcodeCmEditor from "../widgets/GcodeCmEditor.vue";
import { resetEditorColorSettingsForTests } from "../model/editorColorSettings";
import { clearExplorerSessions, EXPLORER_PAGE_SESSION, explorerSession } from "../model/explorerSession";

const memoryStorage = new Map<string, string>();
vi.stubGlobal("localStorage", {
	getItem: (key: string) => memoryStorage.get(key) ?? null,
	setItem: (key: string, value: string) => { memoryStorage.set(key, value); },
	removeItem: (key: string) => { memoryStorage.delete(key); },
});

const downloadMock = vi.fn(async (options: { filename: string }) => {
	if (options.filename.endsWith(".g")) return "G28\n";
	throw new Error("not found");
});
const uploadMock = vi.fn(async () => undefined);
vi.mock("@/stores/machine", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/stores/machine")>();
	// Assigned onto the stub, not spread from it: `isConnected` has to stay a live getter.
	return { ...actual, useMachineStore: () => Object.assign(actual.useMachineStore(), { download: downloadMock, upload: uploadMock }) };
});

const FileList = defineComponent({ name: "FileList", props: ["directory", "rootDirectory", "firmwareAware"], setup: () => () => h("div") });
const ConfirmDialog = defineComponent({ name: "ConfirmDialog", props: ["shown", "title"], setup: () => () => h("div") });
const ConfigUpdatedDialog = defineComponent({ name: "ConfigUpdatedDialog", props: ["shown"], setup: () => () => h("div") });
const stubs = { FileList, ConfirmDialog, ConfigUpdatedDialog, JobThumbnailCell: true };

beforeEach(() => {
	memoryStorage.clear();
	memoryStorage.set("flexibleLayouts.useGcodeEditor", "1");
	clearExplorerSessions();
	resetEditorColorSettingsForTests();
});

function mountPanel() {
	const wrapper = mountInDwc(ExplorerPanel, { props: { sessionKey: EXPLORER_PAGE_SESSION }, global: { components: stubs } });
	const session = explorerSession(EXPLORER_PAGE_SESSION);
	const click = async (name: string, directory: string, event = "file-click") => {
		wrapper.findComponent(FileList).vm.$emit(event, { name, isDirectory: false }, directory);
		await flushPromises();
	};
	const editors = () => session.tabs.filter((t) => t.kind === "editor").map((t) => t.filename);
	return { wrapper, session, click, editors };
}

describe("Explorer parity: running and starting files", () => {
	it("asks before running a macro, and sends M98 only when confirmed", async () => {
		const { wrapper, click, editors } = mountPanel();
		await click("it's.g", "0:/macros");
		const dialog = wrapper.findComponent(ConfirmDialog);
		expect(dialog.props("shown")).toBe(true);
		expect(editors()).toEqual([]);
		expect(sentCodes()).toEqual([]);
		dialog.vm.$emit("confirmed");
		expect(sentCodes()).toEqual(["M98 P\"0:/macros/it''s.g\""]);
	});

	it("asks before starting a print file", async () => {
		const { wrapper, click } = mountPanel();
		await click("part.gcode", "0:/gcodes");
		wrapper.findComponent(ConfirmDialog).vm.$emit("confirmed");
		expect(sentCodes()).toEqual(["M32 \"0:/gcodes/part.gcode\""]);
	});

	it("opens anything else, and Edit opens a macro without asking", async () => {
		const { wrapper, click, editors } = mountPanel();
		await click("config.g", "0:/sys");
		await click("a.g", "0:/macros", "file-edit");
		expect(editors()).toEqual(["0:/sys/config.g", "0:/macros/a.g"]);
		expect(wrapper.findComponent(ConfirmDialog).props("shown")).toBe(false);
	});

	it("runs and simulates from the context menu", async () => {
		const { wrapper, click } = mountPanel();
		await click("part.g", "0:/gcodes", "file-simulate");
		await click("x.g", "0:/sys", "file-run-macro");
		wrapper.findComponent(ConfirmDialog).vm.$emit("confirmed");
		expect(sentCodes()).toEqual(["M37 P\"0:/gcodes/part.g\"", "M98 P\"0:/sys/x.g\""]);
	});
});

describe("Explorer parity: file list, tabs and saving", () => {
	it("roots a list at its own volume and marks firmware folders", async () => {
		const { wrapper, session } = mountPanel();
		session.tabs[0].directory = "1:/stuff";
		await flushPromises();
		expect(wrapper.findComponent(FileList).props("rootDirectory")).toBe("1:/");
		expect(wrapper.findComponent(FileList).props("firmwareAware")).toBe(false);
		session.tabs[0].directory = "0:/sys";
		await flushPromises();
		expect(wrapper.findComponent(FileList).props("firmwareAware")).toBe(true);
	});

	it("follows a rename and closes a deleted file's tab", async () => {
		const { click, editors } = mountPanel();
		await click("a.g", "0:/sys");
		const events = Events as unknown as { emit(type: string, payload: unknown): void };
		events.emit("fileOrDirectoryMoved", { from: "0:/sys/a.g", to: "0:/sys/b.g" });
		expect(editors()).toEqual(["0:/sys/b.g"]);
		events.emit("fileOrDirectoryDeleted", { filename: "0:/sys/b.g" });
		expect(editors()).toEqual([]);
	});

	it("offers a reset when the tab of a saved config.g is closed", async () => {
		const { wrapper, session, click } = mountPanel();
		await click("config.g", "0:/sys");
		await vi.waitFor(() => expect(wrapper.findComponent(GcodeCmEditor).emitted("loaded")).toBeTruthy());
		const editor = wrapper.findComponent(GcodeCmEditor);
		const view = (editor.vm as unknown as { editorInstance: { view: EditorView } }).editorInstance.view;
		view.dispatch({ changes: { from: 0, insert: "; x\n" } });
		await (editor.vm as unknown as { save: () => Promise<boolean> }).save();
		await flushPromises();
		expect(wrapper.findComponent(ConfigUpdatedDialog).props("shown")).toBe(false);
		await wrapper.find("[title='list.explorer.closeTab']:not([disabled])").trigger("click");
		expect(session.tabs.some((t) => t.filename === "0:/sys/config.g")).toBe(false);
		expect(wrapper.findComponent(ConfigUpdatedDialog).props("shown")).toBe(true);
	});

	it("shows the folder path in the editor and opens a folder from it", async () => {
		const { wrapper, session, click } = mountPanel();
		await click("a.g", "0:/sys/sub");
		await vi.waitFor(() => expect(wrapper.find(".gcode-cm-editor-path a").exists()).toBe(true));
		await wrapper.findAll(".gcode-cm-editor-path a")[1].trigger("click");
		expect(session.tabs.filter((t) => t.kind === "directory").map((t) => t.directory)).toContain("0:/sys");
	});
});

describe("Editor parity", () => {
	function mountEditor(filename = "0:/sys/a.g") {
		return mountInDwc(GcodeCmEditor, { props: { filename, attach: true } });
	}
	const viewOf = (wrapper: ReturnType<typeof mountEditor>) =>
		(wrapper.vm as unknown as { editorInstance: { view: EditorView } | null }).editorInstance?.view;

	it("asks whether a dropped file replaces the text or goes in at the cursor", async () => {
		const wrapper = mountEditor();
		await vi.waitFor(() => expect(viewOf(wrapper)).toBeTruthy());
		const file = { name: "other.g", size: 4, text: async () => "M84\n" };
		await wrapper.find(".gcode-cm-editor").trigger("drop", { dataTransfer: { files: [file], types: ["Files"] } });
		await flushPromises();
		expect(viewOf(wrapper)!.state.doc.toString()).toBe("G28\n");
		await wrapper.find("[data-drop-insert]").trigger("click");
		expect(viewOf(wrapper)!.state.doc.toString()).toBe("M84\nG28\n");
	});

	it("says it is disconnected, and loads once the machine is back", async () => {
		dwc.connected = false;
		const wrapper = mountEditor();
		await flushPromises();
		expect(wrapper.text()).toContain("dialog.fileEdit.loadDisconnected");
		dwc.connected = true;
		await vi.waitFor(() => expect(viewOf(wrapper)).toBeTruthy());
	});

	it.each([
		["minimap", "canvas.cm-minimap"],
		["bracketPairColorization", ".cm-bracket"],
	])("shows the %s unless DWC's editor setting is off", async (setting, selector) => {
		downloadMock.mockResolvedValueOnce("echo {1}\n").mockResolvedValueOnce("echo {1}\n");
		for (const on of [true, false]) {
			(dwc.settings as { editor?: unknown }).editor = { [setting]: on };
			const wrapper = mountEditor("0:/sys/x.g");
			await vi.waitFor(() => expect(wrapper.find(".cm-content").exists()).toBe(true));
			expect(wrapper.find(selector).exists()).toBe(on);
			wrapper.unmount();
		}
		delete (dwc.settings as { editor?: unknown }).editor;
	});

	it("wraps lines when DWC's editor setting says to", async () => {
		(dwc.settings as { editor?: unknown }).editor = { wordWrap: "on", lineNumbers: false };
		const wrapper = mountEditor();
		await vi.waitFor(() => expect(viewOf(wrapper)).toBeTruthy());
		expect(viewOf(wrapper)!.contentDOM.classList.contains("cm-lineWrapping")).toBe(true);
		expect(wrapper.find(".cm-lineNumbers").exists()).toBe(false);
		delete (dwc.settings as { editor?: unknown }).editor;
	});
});
