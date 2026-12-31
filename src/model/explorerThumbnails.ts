/**
 * Slicer thumbnails in the Explorer's job folders. DWC does this with its `useGcodeThumbnails` composable, which a
 * plugin can't import, so this is the part of it the Explorer needs: ask for each job file's info in turn and put its
 * `thumbnails` on the list row, where DWC's `JobThumbnailCell` reads them.
 */
import { ref } from "vue";

import Path from "@/utils/path";

interface ThumbnailRow {
	name: string;
	isDirectory?: boolean;
	size?: number | bigint;
	lastModified?: Date | null;
	thumbnails?: unknown;
}

interface InfoSource {
	isConnected: boolean;
	model: unknown;
	getFileInfo?: (filename: string, readThumbnails: boolean) => Promise<{ thumbnails?: Iterable<unknown> }>;
}

/** Parsed thumbnails by path, size and time, so a file overwritten under the same name is read again. */
const cache = new Map<string, Array<unknown>>();

export function useExplorerThumbnails(machine: InfoSource) {
	let token = 0;
	const busy = ref(false);

	function cancel(): void {
		token++;
		busy.value = false;
	}

	function gCodesDirectory(): string {
		return (machine.model as { directories?: { gCodes?: string } }).directories?.gCodes ?? "0:/gcodes";
	}

	/** Job files live under gcodes, or anywhere on another volume; `.g` elsewhere is a macro with nothing to read. */
	function isJobDirectory(directory: string): boolean {
		const gCodes = gCodesDirectory();
		return Path.startsWith(directory, gCodes) || Path.getVolume(directory) !== Path.getVolume(gCodes);
	}

	async function fetchAll(rows: Array<ThumbnailRow>, directory: string, mine: number): Promise<void> {
		for (const row of rows) {
			if (mine !== token || !machine.isConnected) break;
			const filename = Path.combine(directory, row.name);
			const key = `${filename}|${row.size}|${row.lastModified?.getTime() ?? ""}`;
			let thumbnails = cache.get(key);
			if (thumbnails === undefined) {
				try {
					thumbnails = Array.from((await machine.getFileInfo!(filename, true)).thumbnails ?? []);
					cache.set(key, thumbnails);
				} catch (e) {
					console.warn(`getFileInfo failed for ${filename}`, e); // one bad file must not stop the rest
					continue;
				}
			}
			if (mine === token) row.thumbnails = thumbnails;
		}
		if (mine === token) busy.value = false;
	}

	function decorate(items: Array<ThumbnailRow>, directory: string): void {
		cancel();
		if (typeof machine.getFileInfo !== "function" || !isJobDirectory(directory)) return;
		const gCodes = gCodesDirectory();
		const jobs = items.filter((i) => !i.isDirectory && Path.isGCodePath(i.name, gCodes));
		if (jobs.length === 0) return;
		for (const row of jobs) row.thumbnails = null; // present before the first await, so the cell reacts to it
		busy.value = true;
		void fetchAll(jobs, directory, token);
	}

	return { decorate, cancel, busy };
}
