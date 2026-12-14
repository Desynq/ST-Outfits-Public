import { ContextSlotState } from "../../../data/model/OutfitSnapshots.js";
import { assertNever, toSlotName } from "../../../shared.js";
import { PanelType } from "../../../types/maps.js";
import { OverflowMenu, OverflowMenuFactory } from "../../../ui/components/OverflowMenu.js";
import { createContextButton } from "../../../ui/components/button/context-button.js";
import { addDoubleTapListener } from "../../../util/element/click-actions.js";
import { appendElement, createDiv, createElement, el } from "../../../util/ElementHelper.js";
import { toSlotId } from "../../../util/normalize/slot.js";
import { isSlotBlocked } from "../../../util/slot.js";
import { OutfitPanelContext } from "../../base/OutfitPanelContext.js";
import { OutfitPanel } from "../../OutfitPanel.js";
import { OutfitSlotsHost } from "../../OutfitSlotsHost.js";
import { DisplaySlot } from "../DisplaySlot.js";
import { EditCoordinator } from "../edit-coordinator.js";
import { ImageState, ImageElement, ImageElementFactory } from "../SlotImageController.js";
import { SlotImageOwner } from "../../../ui/components/image/SlotImageOwner.js";

export interface SlotContext<
	T extends ContextSlotState = ContextSlotState
> {
	slot: T;
	displaySlot: DisplaySlot<T>;
	mode: SlotRenderMode;

	scroller: HTMLElement;
	slotElement: HTMLDivElement;

	labelDiv: HTMLDivElement;
	labelLeftDiv: HTMLDivElement;
	slotNameEl: HTMLDivElement;
	labelRightDiv: HTMLDivElement;

	contentEl: HTMLDivElement;
	contentTextEl: HTMLDivElement;

	imageActionsEl: HTMLDivElement;

	actionsLeftEl: HTMLDivElement;
	actionsRightEl: HTMLDivElement;
}

export type SlotRenderMode = 'hidden-empty' | 'hidden-disabled' | 'disabled-empty' | 'normal';
type ImageParent = 'content' | 'label-right' | 'none';

export interface SlotRendererDeps {
	panel: OutfitPanel<PanelType>;
	displaySlots: DisplaySlot[];
	imageFactory: ImageElementFactory;
	overflowMenuFactory: OverflowMenuFactory;
	editCoordinator: EditCoordinator;
}


export abstract class BaseSlotRenderer<
	T extends ContextSlotState
> extends OutfitPanelContext {
	public constructor(protected readonly deps: SlotRendererDeps) {
		super(deps.panel);
	}

	protected abstract renderContent(ctx: SlotContext<T>, imageElement: ImageElement): void;
	protected abstract decorateMinimal(ctx: SlotContext<T>): void;
	protected abstract decorate(ctx: SlotContext<T>, imageElement: ImageElement): void;

	protected isValueHidden(mode: SlotRenderMode): boolean {
		return mode !== 'normal';
	}

	public createSlotElement(
		container: HTMLDivElement,
		display: DisplaySlot<T>
	): HTMLDivElement {
		const slot = display.slot;

		const slotElement = el('div', {
			className: 'outfit-slot',
			dataset: { slot: display.slot.id },
			classes: [
				slot.enabled && !slot.equipped && '--unequipped',
				!slot.enabled && '--disabled',
				!this.outfitView.isKindEnabled(slot.kind) && '--group-disabled',
				isSlotBlocked(slot.raw, this.outfitView.slots) && '--blocked'
			]
		});

		const labelDiv = appendElement(slotElement, 'div', 'slot-label');
		const labelLeftDiv = appendElement(labelDiv, 'div', 'slot-label-left');
		const labelRightDiv = appendElement(labelDiv, 'div', 'slot-label-right');

		const titleRow = appendElement(labelLeftDiv, 'div', 'slot-label-row');
		const ordinalEl = appendElement(titleRow, 'div', 'slot-ordinal', display.displayIndex.toString());
		const name = toSlotName(slot.id);
		const slotNameEl = appendElement(titleRow, 'div', 'slot-name', name);
		slotNameEl.dataset.text = name;


		const contentEl = createDiv('slot-content');
		const contentTextEl = createDiv('slot-content-text');

		const imageActionsEl = createDiv('slot-image-actions');

		const actionsEl = document.createElement('div');
		actionsEl.className = 'slot-actions';

		const actionsLeftEl = appendElement(actionsEl, 'div', 'slot-actions-left');
		const actionsRightEl = appendElement(actionsEl, 'div', 'slot-actions-right');

		const mode = this.getSlotRenderMode(slot, this.panel);

		const ctx: SlotContext<T> = {
			slot,
			displaySlot: display,
			mode,

			scroller: container,
			slotElement,

			labelDiv,
			labelLeftDiv,
			slotNameEl,
			labelRightDiv,
			contentEl,
			contentTextEl,
			imageActionsEl,
			actionsLeftEl,
			actionsRightEl,
		};

		this.bindSlotNameActions(ctx);

		const imageElement = this.renderImageElement(ctx);
		contentEl.append(contentTextEl);

		this.renderContent(ctx, imageElement);

		switch (mode) {
			case 'hidden-empty':
			case 'hidden-disabled':
			case 'disabled-empty':
				this.decorateMinimal(ctx);
				break;
			case 'normal':
				this.decorate(ctx, imageElement);
				break;
			default: assertNever(mode);
		}


		slotElement.append(
			contentEl,
			imageActionsEl,
			actionsEl
		);
		return slotElement;
	}

	/**
	 * @returns The action to execute when the user taps the name element once,
	 * or `undefined` if no action should be taken.
	 */
	protected getNameSingleTapAction(ctx: SlotContext<T>): (() => void) | undefined {
		// return () => this.toggle(ctx.slot);
		return undefined;
	}

	private bindSlotNameActions(ctx: SlotContext<T>): void {
		const { slotNameEl } = ctx;
		const onSingle = this.getNameSingleTapAction(ctx);

		const armTap = (delay: number): void => {
			slotNameEl.dataset.delay = delay.toString();
			slotNameEl.style.setProperty('--tap-delay', `${delay}ms`);
			slotNameEl.classList.add('tap-armed');
		};

		const disarmTap = (): void => {
			slotNameEl.classList.remove('tap-armed');
		};

		addDoubleTapListener(
			slotNameEl,
			() => {
				disarmTap();
				this.beginRename(slotNameEl, ctx);
			},
			300,
			() => {
				disarmTap();
				onSingle?.();
			},
			(delay) => {
				armTap(delay);
			}
		);
	}

	protected renderImageElement(ctx: SlotContext): ImageElement {
		const imageOwner = new SlotImageOwner(ctx.slot, this.outfitView);
		const imageElement = this.deps.imageFactory.build(imageOwner);
		const { imgWrapper } = imageElement;

		const parent = this.resolveImageParent(imageElement.state, ctx);
		if (parent === 'none') {
			return imageElement;
		}

		const target = {
			'label-right': ctx.labelRightDiv,
			'content': ctx.contentEl
		}[parent];

		imageElement.appendTo(target);

		if (imageElement.state === 'shown') {
			this.bindShownImageElement(ctx, imageElement, imgWrapper);
		}

		return imageElement;
	}

	protected bindShownImageElement(ctx: SlotContext, imageElement: ImageElement, imgWrapper: HTMLElement): void {
		const menu = this.createImageMenu(ctx, imageElement, imgWrapper);
		imageElement.onDoubleTap(() => menu.toggleMenu());
	}

	protected createImageMenu(ctx: SlotContext, imageElement: ImageElement, opener: HTMLElement): OverflowMenu {
		return this.deps.overflowMenuFactory.create({
			openerEl: opener,
			onDispose: this.panel.onRenderDispose,
			align: 'left',
			options: {
				parent: ctx.slotElement,
				className: 'slot-overflow-menu',
			},
			getViewBoundary: () => ctx.scroller.getBoundingClientRect()
		})
			.onBuild(menu => {
				menu.append(el('button', {
					className: 'slot-button change-image-button',
					text: 'Change Image',
					events: {
						click: () => imageElement.changeImage()
					}
				}));
				imageElement.appendControlsTo?.(menu);
			})
			.onClopen(open =>
				ctx.slotElement.classList.toggle('--menu-open', open)
			);
	}

	protected resolveImageParent(state: ImageState, ctx: SlotContext): ImageParent {
		if (this.isValueHidden(ctx.mode)) {
			return 'none';
		}

		if (state === 'shown') {
			return 'content';
		}

		return 'label-right';
	}

	protected getSlotRenderMode(slot: ContextSlotState, panel: OutfitSlotsHost): SlotRenderMode {
		if (slot.isEmpty() && panel.areEmptySlotsHidden()) {
			return 'hidden-empty';
		}

		if (slot.isDisabled() && panel.areDisabledSlotsHidden()) {
			return 'hidden-disabled';
		}

		if (slot.isEmpty() && slot.isDisabled()) {
			return 'disabled-empty';
		}

		return 'normal';
	}
	protected createToggleBtn(slot: ContextSlotState): HTMLButtonElement {
		const toggleBtn = document.createElement('button');
		toggleBtn.className = 'slot-button slot-toggle';

		const enabled = slot.isEnabled();
		toggleBtn.classList.add(enabled ? 'is-enabled' : 'is-disabled');
		toggleBtn.textContent = enabled ? 'Disable' : 'Enable';

		toggleBtn.addEventListener('click', () => this.toggle(slot));

		return toggleBtn;
	}

	protected toggle(slot: ContextSlotState): void {
		this.outfitView.toggleSlot(slot.id);
		void this.outfitManager.updateSlotContext(slot.id);
		this.panel.saveAndRender();
	}


	protected createContextButton(ctx: SlotContext): HTMLButtonElement {
		return createContextButton({
			getSummary: () => this.outfitManager.formatSlotSummary(ctx.slot.raw)
		});
	}




	protected removeActionButtons(ctx: SlotContext): void {
		const selectors = [
			'.slot-toggle',
			'.delete-slot',
			'.slot-shift',
			'.move-slot',
			'.edit-slot',
			'.slot-presets-button',
			'.unequip-button',
			'.slot-overflow-button',
			'.context-button'
		];

		for (const selector of selectors) {
			ctx.slotElement.querySelector<HTMLButtonElement>(selector)?.remove();
		}

		ctx.imageActionsEl.replaceChildren();
	}

	/* ------------------------------- Slot Moving ------------------------------ */

	protected moveSlot(slot: ContextSlotState): void {
		const kind = prompt('Move slot to kind:')?.trim();
		if (!kind) {
			return;
		}

		const result = this.outfitView.moveToKind(slot.id, kind);
		switch (result) {
			case "slot-not-found":
				throw new Error(`Could not find slot "${slot.id}" when moving to "${kind}"`);
			case "noop":
				return;
			case "moved":
				this.panel.saveAndRender();
				return;
			default: assertNever(result);
		}
	}

	/* ------------------------------ Slot Deletion ----------------------------- */

	protected askDeleteSlot(slotElement: HTMLDivElement, slot: ContextSlotState): void {
		const confirmed = window.confirm('Are you sure you want to delete this slot?');

		if (confirmed) {
			this.outfitManager.deleteOutfitSlot(slot.id);
		}

		this.panel.saveAndRender();
	}

	/* ------------------------------ Slot Shifting ----------------------------- */

	protected beginSlotShift(ctx: SlotContext): void {
		const { displayIndex, slot } = ctx.displaySlot;
		this.removeActionButtons(ctx);

		const select = document.createElement('select');
		select.className = 'slot-shift-select';

		const options: { label: string; targetDisplayIndex: number | null; }[] = [];
		const displaySlots = this.deps.displaySlots;

		const placeholder = document.createElement('option');
		placeholder.textContent = 'Move slot...';
		placeholder.disabled = true;
		placeholder.selected = true;
		placeholder.value = '';
		select.appendChild(placeholder);

		for (const ds of displaySlots) {
			if (ds.slot.id === slot.id) {
				continue; // skip self
			}

			// Skip no-op: already before this slot
			if (ds.displayIndex === displayIndex + 1) {
				continue;
			}

			options.push({
				label: `Before: ${toSlotName(ds.slot.id)}`,
				targetDisplayIndex: ds.displayIndex
			});
		}

		options.push({
			label: 'End',
			targetDisplayIndex: null // sentinel
		});

		for (const opt of options) {
			const optionEl = document.createElement('option');
			optionEl.textContent = opt.label;
			optionEl.value = opt.targetDisplayIndex === null
				? 'back'
				: String(opt.targetDisplayIndex);
			select.appendChild(optionEl);
		}

		ctx.slotElement.querySelector('.slot-actions')!.appendChild(select);
		select.focus();

		select.addEventListener('change', () => this.shiftSlot(select, ctx.displaySlot));

		select.addEventListener('blur', () => {
			this.panel.renderTabsAndActiveContent();
		});
	}

	protected shiftSlot(select: HTMLSelectElement, display: DisplaySlot): void {
		const displaySlots = this.deps.displaySlots;
		const value = select.value;

		const sourceSlotIndex = display.slotIndex;
		let targetSlotIndex: number;

		if (value === 'back') {
			const last = displaySlots[displaySlots.length - 1];
			targetSlotIndex = last.slotIndex + 1;
		}
		else {
			const targetDisplayIndex = Number(value);
			const target = displaySlots.find(
				ds => ds.displayIndex === targetDisplayIndex
			);

			if (!target) {
				return;
			}

			targetSlotIndex = target.slotIndex;
		}

		if (sourceSlotIndex < targetSlotIndex) {
			targetSlotIndex--;
		}

		const result = this.outfitView
			.shiftSlotByIndex(sourceSlotIndex, targetSlotIndex);

		switch (result) {
			case 'slot-not-found':
				break;
			case 'index-out-of-bounds':
				break;
			case 'noop':
				break;
			case 'moved':
				break;
			default: assertNever(result);
		}

		this.panel.saveAndRender();
	}

	/* --------------------------- Slot Label Renaming -------------------------- */

	protected beginRename(slotNameEl: HTMLDivElement, ctx: SlotContext): void {
		const originalValue = toSlotId(slotNameEl.innerText.trim());

		const textarea = createElement('textarea', 'label-editbox');
		textarea.rows = 1;
		textarea.value = originalValue;

		const cancelBtn = createElement('button', 'slot-button cancel-button', 'Cancel');
		const saveBtn = createElement('button', 'slot-button save-button', 'Save');

		// Wiring
		const cancelRename = (): void => {
			this.panel.renderTabsAndActiveContent();
		};

		cancelBtn.addEventListener('click', cancelRename);
		saveBtn.addEventListener('click', () => this.commitRename(ctx.slot, textarea));

		textarea.addEventListener('keydown', (e) => {
			if (e.key === 'Enter') {
				e.preventDefault();
				this.commitRename(ctx.slot, textarea);
			}
			else if (e.key === 'Escape') {
				e.preventDefault();
				cancelRename();
			}
		});

		// Insertion
		ctx.labelRightDiv.replaceChildren(
			cancelBtn,
			saveBtn
		);

		slotNameEl.replaceWith(textarea);
		textarea.focus();
	}

	protected commitRename(slot: ContextSlotState, textarea: HTMLTextAreaElement): void {
		const rawName = textarea.value;
		const newSlotId = toSlotId(rawName);

		const slotAlreadyExists = this.outfitView.hasSlotId(newSlotId);
		const hadToFormat = rawName !== newSlotId;

		if (hadToFormat) {
			textarea.value = newSlotId;
		}

		if (slotAlreadyExists) {
			this.panel.sendSystemMessage(`A slot named ${newSlotId} already exists.`);
			return; // make user change slot id
		}

		if (hadToFormat) {
			return; // make user re-confirm formatted slot id
		}

		const result = this.outfitManager.renameSlot(slot.id, newSlotId);

		switch (result) {
			case 'slot-not-found':
				this.panel.sendSystemMessage('That slot no longer exists. The list may have changed');
				break;
			case 'slot-already-exists':
				this.panel.sendSystemMessage(`A slot named ${newSlotId} already exists.`);
				break;
			case 'slot-renamed':
				this.panel.sendSystemMessage(`Successfully renamed slot from ${slot.id} to ${newSlotId}`);
				break;
			default: assertNever(result);
		}

		this.panel.saveAndRender();
	}
}
