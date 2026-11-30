/**
 * The navigation entries the user should see, grouped by category: DWC's menu store minus what
 * DWC itself hides globally, minus pages hidden via this plugin, minus pages whose `showWhen` rule
 * doesn't currently match, in the user's saved order. Shared by the side drawer (FlexShell) and the
 * phone hub (MobileHub) so both always list exactly the same pages.
 */
import { computed } from "vue";

import { type MenuItem, useMenuStore } from "@/stores/menu";
import { useMachineStore } from "@/stores/machine";

import { routeAllowed } from "../model/access";
import { applyNavOrder, isHidden } from "../model/pageManager";
import { useLayoutStore } from "../model/store";
import { evaluateRule } from "../util/conditions";

export function useNavGroups() {
	const machineStore = useMachineStore();
	const menuStore = useMenuStore();
	const layoutStore = useLayoutStore();

	function pageVisible(path: string): boolean {
		const page = layoutStore.document.value.pages[path];
		return evaluateRule(machineStore.model, page?.showWhen);
	}

	function orderedItems(categoryKey: string): Array<MenuItem> {
		// While restricted, leave out the pages the router would refuse to open anyway (file browsers, Settings, the plugin manager).
		const items = menuStore.itemsByCategory(categoryKey)
			.filter((i) => !isHidden(i.path) && pageVisible(i.path) && routeAllowed(i.path));
		const byPath = new Map(items.map((i) => [i.path, i]));
		return applyNavOrder(items.map((i) => i.path)).map((p) => byPath.get(p)).filter(Boolean) as Array<MenuItem>;
	}

	// Categories that still have at least one visible item after plugin-hide filtering, so empty
	// sections don't render a dangling subheader.
	return computed(() =>
		menuStore.visibleCategories
			.map((category) => ({ category, items: orderedItems(category.key) }))
			.filter((group) => group.items.length > 0));
}
