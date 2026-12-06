import { SlotKind } from "../../data/model/Outfit.js";
import { OutfitTracker } from "../../data/tracker.js";
import { MutableOutfitView } from "../../data/view/MutableOutfitView.js";
import { OutfitManager } from "../../manager/OutfitManager.js";
import { assertNever } from "../../shared.js";
import { PanelType } from "../../types/maps.js";
import { addHorizontalScroll, createElement, el } from "../../util/ElementHelper.js";
import { toSlotId } from "../../util/normalize/slot.js";
import { OutfitTabsHost } from "../OutfitTabsHost.js";
import { CacheTab } from "../content/CacheTab.js";
import { OutfitsTab } from "../content/OutfitsTab.js";
import { VisibilityTab } from "../content/VisibilityTab.js";
import { ContextGroupNavigation } from "./ContextGroups.js";

const OUTFIT_SYSTEM_TAB_IDS = ['outfits', 'cache', 'visibility'] as const;
type OutfitSystemTabId = typeof OUTFIT_SYSTEM_TAB_IDS[number];

interface OutfitSystemTab {
	type: 'system';
	id: OutfitSystemTabId;
}

interface OutfitKindTab {
	type: 'kind';
	kind: SlotKind;
}

export type OutfitTab = OutfitSystemTab | OutfitKindTab;






function formatKind(kind: string): string {
	return kind;
}


export class OutfitTabsRenderer {

	private currentTab: OutfitTab = {
		type: 'kind',
		kind: 'Clothing'
	};

	private readonly contextGroupNav: ContextGroupNavigation;

	private readonly outfitsTab: OutfitsTab;
	private readonly cacheTab: CacheTab;
	private readonly visibilityTab: VisibilityTab;

	public constructor(
		private panel: OutfitTabsHost<PanelType>
	) {
		this.contextGroupNav = new ContextGroupNavigation(this.panel, {
			onSelect: kind => {
				this.setActiveTab({ type: 'kind', kind });
			},
			onRename: kind => {
				this.currentTab = { type: 'kind', kind };
			}
		});

		this.outfitsTab = new OutfitsTab(this.panel);
		this.cacheTab = new CacheTab(this.panel);
		this.visibilityTab = new VisibilityTab(this.panel, formatKind);
	}

	private get outfitManager(): OutfitManager {
		return this.panel.getOutfitManager();
	}

	private get outfitView(): MutableOutfitView {
		return this.outfitManager.getOutfitView();
	}

	public getActiveTab(): OutfitTab {
		return this.currentTab;
	}

	public getActiveTabId(): string {
		return this.currentTab.type === 'system'
			? `system:${this.currentTab.id}`
			: `kind:${this.currentTab.kind}`;
	}

	public restoreTab(tabId: string): void {
		const separator = tabId.indexOf(':');
		if (separator === -1) {
			return;
		}

		const type = tabId.slice(0, separator);
		const id = tabId.slice(separator + 1);

		if (type === 'system' && this.isOutfitSystemTabId(id)) {
			this.setActiveTab({ type: 'system', id }, false);
		}
		else if (type === 'kind' && this.outfitView.getSlotKinds().includes(id)) {
			this.setActiveTab({ type: 'kind', kind: id }, false);
		}
	}

	public setActiveTab(tab: OutfitTab, render = true): void {
		if (this.tabsEqual(this.currentTab, tab)) {
			return;
		}

		this.currentTab = tab;
		this.contextGroupNav.collapse();

		OutfitTracker.viewUIState().setLastTab(
			this.outfitManager.getName(),
			this.getActiveTabId()
		);

		this.outfitManager.saveSettings();
		if (render) {
			this.panel.renderTabsAndActiveContent();
		}
	}

	public renderTabs(tabsContainer: HTMLDivElement, contentArea: HTMLDivElement): void {
		this.recreateTabs(tabsContainer);

		switch (this.currentTab.type) {
			case 'system':
				switch (this.currentTab.id) {
					case 'outfits':
						this.outfitsTab.render(contentArea);
						break;
					case 'cache':
						this.cacheTab.render(contentArea);
						break;
					case 'visibility':
						this.visibilityTab.render(contentArea);
						break;
					default:
						return assertNever(this.currentTab.id);
				}
				break;
			case 'kind': {
				const kind = this.currentTab.kind;
				const slots = this.outfitView.slots
					.filter(s => s.kind === kind)
					.map(s => s.id);
				if (slots.length === 0) {
					this.renderFallback();
					return;
				}

				this.panel.getSlotsRenderer().renderSlots(kind, slots, contentArea);
				break;
			}
			default:
				return assertNever(this.currentTab);
		}
	}

	private renderFallback(): void {
		const kinds = this.outfitView.getSlotKinds();

		if (kinds.length > 0) {
			this.currentTab = { type: 'kind', kind: kinds[0] };
		}
		else {
			this.currentTab = { type: 'system', id: 'outfits' };
		}

		this.panel.renderTabsAndActiveContent();
	}

	private recreateTabs(tabsContainer: HTMLDivElement): void {
		const activeKind = this.currentTab.type === 'kind'
			? this.currentTab.kind
			: null;

		const { list, expandButton } =
			this.contextGroupNav.render(activeKind);

		const systemTabList = el('div', {
			className: 'system-tab-list',
			tabIndex: 0,
			children: [
				expandButton,
				el('div', {
					className: 'active-tab-header',
					text: activeKind ?? ''
				}),
				...OUTFIT_SYSTEM_TAB_IDS.map(
					id => this.createSystemTab(id)
				)
			]
		});

		tabsContainer.replaceChildren(systemTabList, list);
	}

	private createSystemTab(id: OutfitSystemTabId): HTMLButtonElement {
		const tab: OutfitSystemTab = { type: 'system', id };

		const button = el('button', {
			className: 'system-tab',
			classes: [
				this.tabsEqual(this.currentTab, tab) && 'active'
			],
			type: 'button',
			dataset: {
				tabType: 'system',
				tabId: id
			},
			events: {
				click: () => this.setActiveTab(tab)
			}
		});

		this.configureSystemTab(button, id);

		return button;
	}

	private configureSystemTab(
		button: HTMLButtonElement,
		tabId: OutfitSystemTabId
	): void {
		button.dataset.tabId = tabId;

		switch (tabId) {
			case 'outfits':
				button.textContent = 'Presets';
				button.classList.add('outfits-tab');
				break;
			case 'cache':
				button.textContent = 'Cache';
				button.classList.add('cache-tab');
				break;
			case 'visibility':
				button.textContent = 'Visibility';
				button.classList.add('visibility-tab');
				break;
			default:
				assertNever(tabId);
		}
	}

	private getTabFromElement(element: HTMLElement): OutfitTab | undefined {
		const tabType = element.dataset.tabType;

		if (tabType === 'system') {
			const id = this.getSystemTabId(element);
			if (id === undefined) {
				return undefined;
			}

			return { type: 'system', id: id };
		}

		if (tabType === 'kind') {
			const kind = element.dataset.kind;
			if (!kind) {
				return undefined;
			}

			return { type: 'kind', kind };
		}

		return undefined;
	}

	private isOutfitSystemTabId(value: string): value is OutfitSystemTabId {
		return (OUTFIT_SYSTEM_TAB_IDS as readonly string[]).includes(value);
	}

	private getSystemTabId(element: HTMLElement): OutfitSystemTabId | undefined {
		const id = element.dataset.tabId as OutfitSystemTabId | undefined;
		if (id === undefined) {
			return undefined;
		}
		if (!this.isOutfitSystemTabId(id)) {
			return undefined;
		}
		return id;
	}

	private tabsEqual(a: OutfitTab, b: OutfitTab): boolean {
		if (a.type !== b.type) {
			return false;
		}
		switch (a.type) {
			case 'system':
				return b.type === 'system' && a.id === b.id;
			case 'kind':
				return b.type === 'kind' && a.kind === b.kind;
			default: assertNever(a);
		}
	}
}