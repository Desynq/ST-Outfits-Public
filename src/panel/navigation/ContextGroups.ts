import type { SlotKind } from "../../data/model/Outfit.js";
import { MutableOutfitView } from "../../data/view/MutableOutfitView.js";
import { OutfitManager } from "../../manager/OutfitManager.js";
import { assertNever } from "../../shared.js";
import type { PanelType } from "../../types/maps.js";
import { el } from "../../util/ElementHelper.js";
import { toSlotId } from "../../util/normalize/slot.js";
import type { OutfitTabsHost } from "../OutfitTabsHost.js";
import type { OutfitTab } from "./TabsRenderer.js";



type OutfitTabType = OutfitTab['type'];

type RenameTabResult = {
	status: 'renamed';
	newName: string;
} | {
	status: 'cancelled' | 'rejected';
	newName: null;
};

export interface ContextGroupsOptions {
	onSelect: (kind: SlotKind) => void;
	onRename: (kind: SlotKind) => void;
}

export interface ContextGroupNavElements {
	list: HTMLDivElement;
	expandButton: HTMLButtonElement;
}

export class ContextGroupNavigation {
	private draggedTab: HTMLDivElement | null = null;
	private expanded: boolean = false;
	private scrollLeft: number = 0;


	public constructor(
		private readonly panel: OutfitTabsHost<PanelType>,
		private readonly options: ContextGroupsOptions
	) { }

	public collapse(): void {
		this.expanded = false;
	}

	public render(
		activeKind: SlotKind | null
	): ContextGroupNavElements {
		const list = el('div', {
			className: 'outfit-tab-list',
			tabIndex: 0,
			children: [
				...this.outfitView.getSlotKinds().map(
					kind => this.createGroupTab(kind, activeKind)
				),
				this.createAddTabButton()
			]
		});

		const expandButton = this.createExpandTabsBtn();

		this.bindExpandTabsBtn(expandButton, list);
		this.bindScroll(list);

		return { list, expandButton };
	}

	private get outfitManager(): OutfitManager {
		return this.panel.getOutfitManager();
	}

	private get outfitView(): MutableOutfitView {
		return this.outfitManager.getOutfitView();
	}



	private createGroupTab(
		kind: SlotKind,
		activeKind: SlotKind | null
	): HTMLDivElement {
		const active = kind === activeKind;
		const enabled = this.outfitView.isKindEnabled(kind);

		const button = el('button', {
			className: 'outfit-tab-button',
			type: 'button',
			text: kind,
			events: {
				click: () => {
					if (active) {
						this.tryRenameTab(kind);
					}
					else {
						this.options.onSelect(kind);
					}
				}
			}
		});

		const toggle = el('button', {
			className: 'outfit-tab-toggle',
			type: 'button',
			title: enabled ? 'Disable group' : 'Enable group',
			children: [
				el('i', {
					className: enabled
						? 'fa-solid fa-eye'
						: 'fa-solid fa-eye-slash'
				})
			],
			events: {
				click: () => {
					this.outfitView.setKindEnabled(kind, !enabled);
					this.outfitManager.updateMacros();
					this.panel.saveAndRender();
				}
			}
		});

		toggle.setAttribute('aria-pressed', String(enabled));

		const tab = el('div', {
			className: 'outfit-tab',
			classes: [
				active && 'active',
				!enabled && 'disabled'
			],
			draggable: true,
			dataset: {
				tabType: 'kind',
				kind
			},
			children: [button, toggle]
		});

		this.addDragCapabilityToTab(tab);

		return tab;
	}


	private createExpandTabsBtn(): HTMLButtonElement {
		return el('button', {
			className: 'expand-tabs'
		});
	}

	private bindExpandTabsBtn(btn: HTMLButtonElement, tabListEl: HTMLDivElement): void {
		const update = (): void => {
			btn.textContent = this.expanded ? '▴' : '▾';
			btn.setAttribute('aria-expanded', String(this.expanded));
			tabListEl.classList.toggle('--expanded', this.expanded);
		};

		update();

		btn.addEventListener('click', () => {
			this.expanded = !this.expanded;
			update();
		});
	}

	private bindScroll(el: HTMLElement): void {
		const scrollLeft = this.scrollLeft;

		el.addEventListener('scroll', () => {
			if (!el.isConnected) {
				return;
			}

			this.scrollLeft = el.scrollLeft;
		}, { passive: true });

		if (scrollLeft === 0) {
			return;
		}

		requestAnimationFrame(() => {
			if (!el.isConnected) {
				return;
			}

			el.scrollLeft = scrollLeft;
		});
	}

	private tryRenameTab(kind: SlotKind): void {
		const newKind = this.promptKind();
		if (newKind === null) {
			return;
		}

		const result = this.outfitView.renameKind(kind, newKind);

		switch (result) {
			case 'old-kind-not-found':
				throw new Error(`Kind "${kind}" does not exist for the current outfit.`);

			case 'new-kind-already-exists':
				this.panel.sendSystemMessage(`Kind ${newKind} already exists.`);
				return;

			case 'renamed':
				this.options.onRename(newKind);
				this.outfitManager.updateMacros();
				this.panel.saveAndRender();
				return;

			default:
				assertNever(result);
		}
	}

	private promptKind(): string | null {
		const message = `New slot kind name:`;
		const raw = prompt(message)?.trim();
		if (raw === undefined || raw === '') {
			return null;
		}
		return raw.trim();
	}

	private addDragCapabilityToTab(tab: HTMLDivElement): void {
		tab.addEventListener('dragstart', () => {
			this.draggedTab = tab;
			tab.classList.add('dragging');
		});

		tab.addEventListener('dragend', () => {
			this.draggedTab = null;
			tab.classList.remove('dragging');
		});

		tab.addEventListener('dragover', (e) => {
			e.preventDefault(); // required for drop
		});

		tab.addEventListener('drop', (e) => {
			e.preventDefault();
			if (!this.draggedTab || this.draggedTab === tab) {
				return;
			}

			const list = tab.parentElement!;
			const draggedIndex = [...list.children].indexOf(this.draggedTab);
			const targetIndex = [...list.children].indexOf(tab);

			if (draggedIndex < targetIndex) {
				list.insertBefore(this.draggedTab, tab.nextSibling);
			}
			else {
				list.insertBefore(this.draggedTab, tab);
			}

			this.commitTabOrder(list);
		});
	}

	private commitTabOrder(tabList: HTMLElement): void {
		const kindOrder: SlotKind[] = [];

		for (const child of tabList.children) {
			const el = child as HTMLElement;
			const kind = el.dataset.kind;
			if (kind) {
				kindOrder.push(kind as SlotKind);
			}
		}

		this.outfitManager
			.getOutfitView()
			.sortByKind(kindOrder);

		this.panel.saveAndRender();
	}

	private createAddTabButton(): HTMLButtonElement {
		return el('button', {
			className: 'add-tab',
			text: '+',
			events: {
				click: () => this.onAddTabClick()
			}
		});
	}

	private onAddTabClick(): void {
		const kind = this.promptKind();
		if (kind === null) { // user cancelled
			return;
		}
		const id = toSlotId(kind);

		const result = this.outfitManager.getOutfitView().addSlot(id, kind);
		switch (result) {
			case 'slot-already-exists':
				this.panel.sendSystemMessage(`Make sure no pre-existing slots are named ${kind}.`);
				return;
			case 'added':
				this.panel.saveAndRender();
				return;
		}
	}
}