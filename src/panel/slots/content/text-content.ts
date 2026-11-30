import { getCurrentCharacterKey } from "../../../api/character-provider.js";
import { ChatOutfitStorage } from "../../../api/chat-metadata.js";
import * as SlotPresetsApi from "../../../api/internal/slot-preset.js";
import { CHARACTER_NOTE_OPTIONS, CharacterNoteConfig, CharacterNoteType } from "../../../Constants.js";
import { ContextSlotState, TextSlotState } from "../../../data/model/OutfitSnapshots.js";
import { OutfitTracker } from "../../../data/tracker.js";
import { PanelType } from "../../../types/maps.js";
import { SlotTextbox } from "../../../ui/components/slot/slot-textbox.js";
import { SlotValueText } from "../../../ui/components/SlotValueText.js";
import { promptConfigureSlotIcons } from "../../../ui/prompt/configure-slot-icons.js";
import { popupConfirm } from "../../../util/adapter/popup-adapter.js";
import { substituteParams } from "../../../util/adapter/script-adapter.js";
import { addDoubleTapListener, onSingleClick } from "../../../util/element/click-actions.js";
import { mergeClassNames, triggerAfterLayout, triggerAfterTransition } from "../../../util/element/css.js";
import { addLongPressAction, createElement, el } from "../../../util/ElementHelper.js";
import { EventBus, Listener } from "../../../util/EventBus.js";
import { exact } from "../../../util/narrowing.js";
import { stringIf } from "../../../util/StringHelper.js";
import { OutfitPanelContext } from "../../base/OutfitPanelContext.js";
import { OutfitPanel } from "../../OutfitPanel.js";
import { EditCoordinator } from "../edit-coordinator.js";
import { TextSlotContext } from "../renderer/text-slot.js";
import { getSlotIcon } from "../slot-icon.js";

export interface SlotValueDeps {
	panel: OutfitPanel<PanelType>;
	removeActionButtons: (ctx: TextSlotContext) => void;
	editCoordinator: EditCoordinator;
}

export interface SlotValueRenderReturn {
	rootEl: HTMLDivElement;
	textboxEl: HTMLDivElement;
	textbox: SlotTextbox;
}

export type RenderEvent = {
	ctx: TextSlotContext,
	valueEl: HTMLDivElement;
	isFor: (otherCtx: TextSlotContext) => boolean;
};

export class SlotTextboxFactory extends OutfitPanelContext {

	private readonly renderBus = new EventBus<(event: RenderEvent) => void>();

	public constructor(
		private readonly deps: SlotValueDeps
	) {
		super(deps.panel);
	}

	public onRender(listener: Listener<typeof this.renderBus>): this {
		this.renderBus.add(listener);
		return this;
	}

	public render(container: HTMLDivElement, ctx: TextSlotContext): SlotValueRenderReturn {
		const { rootEl, valueEl: textboxEl } = this.createValueElements(ctx);
		const textbox = new SlotTextbox(rootEl, textboxEl, {
			ctx,
			editCoordinator: this.deps.editCoordinator,
			removeActionButtons: () => this.deps.removeActionButtons(ctx),

			getOriginalText: () => this.getSlotText(ctx.slot),
			getEmptyText: () => this.getEmptyText(),
			isEmpty: () => this.isEmpty(ctx.slot),
			getEditBoxClassName: () => this.getEditBoxClassName(),

			onCommit: (text) => {
				this.updateSlotText(ctx.slot, text);
				this.panel.saveAndRender();
			},

			onCancel: () => {
				this.panel.renderTabsAndActiveContent();
			}
		});

		const valueRenderer = new SlotValueText({
			showPromptModal: this.showPromptModal.bind(this),
			expandValue: () => {
				textboxEl.classList.add('--reveal');
				this.updateOverflowState(textboxEl);
			}
		});

		// set text
		textboxEl.replaceChildren(
			valueRenderer.createFrag(this.getSlotText(ctx.slot), ctx.slot.kind)
		);

		addDoubleTapListener(
			textboxEl,
			() => textbox.beginInlineEdit()
		);

		addLongPressAction(
			textboxEl,
			300,
			() => {
				const text = textboxEl.textContent;
				const prompt = substituteParams(text);
				void this.showPromptModal(prompt);
			},
			{ stopImmediatePropagation: true }
		);

		onSingleClick(textboxEl, () => {
			textboxEl.classList.toggle('--reveal');
			this.updateOverflowState(textboxEl);
		});

		container.appendChild(rootEl);

		triggerAfterLayout(textboxEl, () => this.updateOverflowState(textboxEl));

		this.renderBus.emit({
			ctx,
			valueEl: textboxEl,
			isFor: (otherCtx: TextSlotContext) => otherCtx.slot.id === ctx.slot.id
		});
		return {
			rootEl,
			textboxEl,
			textbox
		};
	}

	private createThumbFromName({ rootEl, ctx }: {
		rootEl: HTMLDivElement,
		ctx: TextSlotContext;
	}): void {
		const character = getCurrentCharacterKey();
		const collection = this.outfitManager.getOutfitCollection();

		const hasNote = (type: CharacterNoteType): boolean =>
			!!character
			&& !!collection.getCharacterNoteText(
				character,
				ctx.slot.id,
				type
			);

		const icon = getSlotIcon(ctx.slot.id, hasNote, OutfitTracker.getSlotIconRules());

		if (!icon) return;

		const thumb = el('div', {
			className: mergeClassNames('slot-textbox-thumb', icon),
			parent: rootEl
		});
		onSingleClick(thumb, async () => {
			await promptConfigureSlotIcons({
				onSave: () => {
					this.outfitManager.saveSettings();
					this.panel.renderTabsAndActiveContent();
				}
			});
		});
	}

	protected createValueElements(ctx: TextSlotContext): {
		rootEl: HTMLDivElement;
		valueEl: HTMLDivElement;
	} {
		const rootEl = el('div', {
			className: 'slot-value-container'
		});

		this.createThumbFromName({ rootEl, ctx });

		const valueEl = el('div', {
			className: 'slot-value slot-textbox',
			classes: [
				stringIf(ctx.slot.isDisabled(), 'disabled'),
				stringIf(this.isEmpty(ctx.slot), 'none')
			],
			parent: rootEl
		});

		return {
			rootEl,
			valueEl
		};
	}

	public setCollapsedMaxHeight(
		valueEl: HTMLElement,
		height: number | null
	): void {
		const prop = '--collapsed-max-height';
		const next = height === null ? '' : `${height}px`;

		if (valueEl.style.getPropertyValue(prop) === next) {
			return;
		}

		if (height === null) {
			valueEl.style.removeProperty(prop);
		}
		else {
			valueEl.style.setProperty(prop, next);
		}

		triggerAfterTransition(
			valueEl,
			'max-height',
			() => this.updateOverflowState(valueEl)
		);
	}

	private updateOverflowState(el: HTMLElement): void {
		if (el.classList.contains('--reveal')) {
			el.classList.remove('--overflowing');
			return;
		}

		const isActuallyOverflowing = el.scrollHeight - el.clientHeight > 1;
		const isVisuallyLarge = this.isHeightAboveDefault(el);

		el.classList.toggle(
			'--overflowing',
			isActuallyOverflowing || isVisuallyLarge
		);
	}

	private isHeightAboveDefault(el: HTMLElement): boolean {
		const style = getComputedStyle(el);

		const lineHeight = parseFloat(style.lineHeight);
		const defaultMaxHeight = (lineHeight * 6) + 12;

		const height = el.getBoundingClientRect().height;

		return height > defaultMaxHeight + 1; // +1 to dodge subpixel noise
	}

	private async showPromptModal(promptText: string): Promise<void> {
		const container = createElement('div', 'flex-container flexFlowColumn height100p');

		const textarea = createElement('textarea', 'flex1 monospace textarea_compact');
		textarea.value = promptText;
		textarea.readOnly = true;
		textarea.style.resize = 'none';
		textarea.style.maxHeight = '90dvh';
		container.append(textarea);

		await popupConfirm(
			container,
			{
				title: 'Prompt',
				wide: true,
				cancelText: false,
				leftAlign: true,
				large: true
			}
		);
	}

	protected getEditBoxClassName(): string {
		return 'slot-editbox';
	}

	protected getSlotText(slot: TextSlotState): string {
		return slot.value;
	}

	public isEmpty(slot: TextSlotState): boolean {
		return this.getSlotText(slot) === this.getEmptyText();
	}

	protected updateSlotText(slot: TextSlotState, text: string): void {
		this.syncPresetFromEditedValue(slot, text);
		this.outfitManager.updateSlotValue(slot.id, text);
	}

	private syncPresetFromEditedValue(slot: TextSlotState, text: string): void {
		if (!SlotPresetsApi.canSync(slot)) return;

		const step = SlotPresetsApi.beginSaveSlotAsPresetAuto({
			slot: {
				id: slot.id,
				value: text,
				getActiveImageState: () => slot.getActiveImageState(),
				hasPreset: (preset) => slot.hasPreset(preset)
			}
		});

		if (step.type !== 'ready') return;

		step.save();
		toastr.info(`Synced ${slot.id} slot to preset ${step.preset.key}.`);
	}

	protected getEmptyText(): string {
		return 'None';
	}
}

export class SlotChatNoteFactory extends SlotTextboxFactory {

	protected override getEditBoxClassName(): string {
		return 'slot-editbox';
	}

	protected override createValueElements(ctx: TextSlotContext): {
		rootEl: HTMLDivElement;
		valueEl: HTMLDivElement;
	} {
		const rootEl = el('div', {
			className: 'slot-chat-note-container',
		});

		const thumbEl = el('div', {
			className: 'slot-textbox-thumb fa-solid fa-comments',
			parent: rootEl
		});

		const valueEl = el('div', {
			className: 'slot-chat-note-textbox slot-textbox',
			classes: [
				stringIf(ctx.slot.isDisabled(), 'disabled'),
				stringIf(this.isEmpty(ctx.slot), 'none')
			],
			parent: rootEl
		});

		return {
			rootEl,
			valueEl
		};
	}

	protected override getSlotText(slot: ContextSlotState): string {
		return ChatOutfitStorage.getNote(this.getCharacter(), slot.id) ?? this.getEmptyText();
	}

	protected override updateSlotText(slot: ContextSlotState, text: string): void {
		if (!text || text === this.getEmptyText()) {
			ChatOutfitStorage.deleteNote(this.getCharacter(), slot.id);
			this.outfitManager.updateSlotContext(slot.id);
			return;
		}

		ChatOutfitStorage.setNote(this.getCharacter(), slot.id, text);

		this.outfitManager.updateSlotContext(slot.id);
	}

	protected override getEmptyText(): string {
		return '(+)';
	}

	private getCharacter(): string {
		return this.panel.outfitManager.getName();
	}
}





export interface SlotNoteButtonOptions {
	className: string;
	text: string;
}

export interface CharacterNoteFactoryOptions extends Omit<CharacterNoteConfig, 'context_label'> {
	type: CharacterNoteType;
}

export class SlotCharacterNoteFactory extends SlotTextboxFactory {

	public constructor(
		deps: SlotValueDeps,
		private readonly options: CharacterNoteFactoryOptions
	) {
		super(deps);
	}

	public getAddButtonOptions(): SlotNoteButtonOptions {
		return {
			className: 'slot-button slot-add-character-note-button',
			text: this.options.add_button_text
		};
	}



	protected override getEditBoxClassName(): string {
		return 'slot-editbox';
	}

	protected override createValueElements(ctx: TextSlotContext): {
		rootEl: HTMLDivElement;
		valueEl: HTMLDivElement;
	} {
		const rootEl = el('div', {
			className: 'slot-character-note-container',
		});

		const thumbEl = el('div', {
			className: mergeClassNames('slot-textbox-thumb', this.options.icon),
			parent: rootEl
		});

		const valueEl = el('div', {
			className: 'slot-character-note-textbox slot-textbox',
			classes: [
				stringIf(ctx.slot.isDisabled(), 'disabled'),
				stringIf(this.isEmpty(ctx.slot), 'none')
			],
			parent: rootEl
		});

		return {
			rootEl,
			valueEl
		};
	}

	protected override getSlotText(slot: ContextSlotState): string {
		let note: string | undefined;

		const character = getCurrentCharacterKey();
		if (character) {
			note = this.outfitManager
				.getOutfitCollection()
				.getCharacterNoteText(character, slot.id, this.options.type);
		}

		return note ?? this.getEmptyText();
	}

	protected override updateSlotText(slot: ContextSlotState, text: string): void {
		const collection = this.outfitManager.getOutfitCollection();
		const character = getCurrentCharacterKey();
		if (!character) {
			throw new Error('Cannot edit character note without a character.');
		}

		if (!text || text === this.getEmptyText()) {
			collection.deleteCharacterNote(character, slot.id, this.options.type);
			this.outfitManager.updateSlotContext(slot.id);
			return;
		}

		collection.setCharacterNote(character, slot.id, text, this.options.type);

		this.outfitManager.updateSlotContext(slot.id);
	}

	protected override getEmptyText(): string {
		return '';
	}
}

export function createCharacterNoteFactories(
	deps: SlotValueDeps
): SlotCharacterNoteFactory[] {
	return Object.entries(CHARACTER_NOTE_OPTIONS).map(
		([type, { context_label, ...options }]) => new SlotCharacterNoteFactory(
			deps,
			exact<CharacterNoteFactoryOptions>()({
				...options,
				type: type as CharacterNoteType
			})
		)
	);
}