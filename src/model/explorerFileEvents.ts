/**
 * Keeps open Explorer tabs in step with files renamed, moved or deleted anywhere in DWC, as DWC's own Explorer page
 * does: a tab follows its file or folder to the new path, and a deleted file takes its editor tab with it (unless it
 * has unsaved edits, which saving would put back).
 *
 * Module level rather than in the panel: a session outlives its panel, and a rename made on another page has to
 * reach it too.
 */
import Events from "@/utils/events";
import Path from "@/utils/path";

import { shouldUseNewGcodeEditor } from "./editorPreference";
import { removeTab } from "./explorerPanes";
import { allExplorerSessions } from "./explorerSession";

/** Segments of `path` below `parent`: empty when they are the same path, null when `path` lies outside it.
 *  Compared segment by segment, so renaming `macros/foo` leaves `macros/foo2.g` alone. */
function relativeTo(path: string, parent: string): Array<string> | null {
	if (Path.equals(path, parent)) return [];
	const directory = Path.extractDirectory(path);
	if (!directory || Path.equals(directory, path)) return null;
	const above = relativeTo(directory, parent);
	return above === null ? null : [...above, Path.extractFileName(path)];
}

function onMoved(payload: unknown): void {
	const { from, to } = (payload ?? {}) as { from?: string; to?: string };
	if (!from || !to) return;
	for (const session of allExplorerSessions()) {
		for (const tab of session.tabs) {
			const path = tab.kind === "editor" ? tab.filename : tab.directory;
			const below = path ? relativeTo(path, from) : null;
			if (below === null) continue;
			const moved = below.length === 0 ? to : Path.combine(to, ...below);
			// Renaming to another extension must not swap the editor that is holding unsaved edits.
			if (tab.kind === "editor" && tab.dirty) tab.newEditor ??= shouldUseNewGcodeEditor(path!);
			if (tab.kind === "editor") tab.filename = moved;
			else tab.directory = moved;
		}
	}
}

function onDeleted(payload: unknown): void {
	const { filename } = (payload ?? {}) as { filename?: string };
	if (!filename) return;
	for (const session of allExplorerSessions()) {
		const gone = session.tabs
			.filter((t) => t.kind === "editor" && !t.dirty && t.filename && relativeTo(t.filename, filename) !== null)
			.map((t) => t.id);
		for (const id of gone) removeTab(session, id);
	}
}

let installed = false;
export function followExplorerFileEvents(): void {
	if (installed) return;
	installed = true;
	// The typed channel only lists DWC's own events; these two are among them, but not in every DWC build's plugin types.
	const events = Events as unknown as { on(type: string, handler: (payload: unknown) => void): void };
	events.on("fileOrDirectoryMoved", onMoved);
	events.on("fileOrDirectoryDeleted", onDeleted);
}
