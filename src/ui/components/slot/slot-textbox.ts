import { EditCoordinator } from "../../../panel/slots/edit-coordinator.js";
import { SlotContext } from "../../../panel/slots/renderer/base-slot.js";
import { isWideScreen, scrollIntoViewAboveKeyboard } from "../../../shared.js";
import { el } from "../../../util/ElementHelper.js";

type SlotTextboxDeps = {
	ctx: SlotContext;
	editCoordinator: EditCoordinator;

	removeActionButtons: () => void;
	actionsLeftEl?: HTMLElement;
	actionsRightEl?: HTMLElement;

	getOriginalText: () => string;
	getEmptyText: () => string;
	isEmpty: () => boolean;
	getEditBoxClassName: () => string;

	onCommit: (text: string) => void;
	onCancel: () => void;
};

export class SlotTextbox {
	public constructor(
		private readonly rootEl: HTMLDivElement,
		private readonly textboxEl: HTMLDivElement,
		private readonly deps: SlotTextboxDeps
	) { }

	public isHidden(): boolean {
		return this.rootEl.hidden !== false;
	}

	public hide(): void {
		this.rootEl.hidden = true;
	}

	public isEmpty(): boolean {
		return this.deps.getOriginalText() === this.deps.getEmptyText();
	}


	public beginInlineEdit(): boolean {
		const {
			ctx,
			editCoordinator,
			removeActionButtons,
			getOriginalText,
			getEmptyText,
			isEmpty,
			getEditBoxClassName,
			onCommit,
			onCancel
		} = this.deps;

		const actionsLeftEl = this.deps.actionsLeftEl ?? ctx.actionsLeftEl;
		const actionsRightEl = this.deps.actionsRightEl ?? ctx.actionsRightEl;

		if (!editCoordinator.canEdit(this.textboxEl)) return false;

		editCoordinator.beginEdit(this.textboxEl);

		this.rootEl.hidden = false;

		const scrollTop = ctx.scroller.scrollTop;

		const originalValue = getOriginalText();
		const empty = isEmpty();

		const textarea = el('textarea', {
			className: getEditBoxClassName(),
			rows: 1,
			value: empty ? '' : originalValue,
		});


		this.textboxEl.replaceWith(textarea);
		ctx.scroller.scrollTop = scrollTop;

		textarea.focus({ preventScroll: true });
		textarea.setSelectionRange(textarea.value.length, textarea.value.length);

		requestAnimationFrame(() => {
			scrollIntoViewAboveKeyboard(ctx.scroller, textarea);
		});

		const vv = window.visualViewport;
		const onVvChange = (): void => scrollIntoViewAboveKeyboard(ctx.scroller, textarea);

		vv?.addEventListener('resize', onVvChange);
		vv?.addEventListener('scroll', onVvChange);

		const cleanup = (): void => {
			vv?.removeEventListener('resize', onVvChange);
			vv?.removeEventListener('scroll', onVvChange);
		};

		const commitText = (text: string): void => {
			cleanup();
			onCommit(text);
		};

		const commit = (): void => {
			const text = textarea.value.trim() === ''
				? getEmptyText()
				: textarea.value.trim();
			commitText(text);
		};

		const cancel = (): void => {
			cleanup();
			onCancel();
		};

		removeActionButtons();

		textarea.addEventListener('keydown', (e) => {
			if (e.isComposing) return;

			if (isWideScreen() && e.key === 'Enter' && !e.shiftKey) {
				e.preventDefault();
				commit();
			}
			else if (e.key === 'Escape') {
				e.preventDefault();
				cancel();
			}
		});

		const preventBlur = (btn: HTMLButtonElement): void => {
			btn.addEventListener('pointerdown', e => e.preventDefault());
		};

		if (!empty) {
			const clearBtn = el('button', {
				className: 'slot-button clear-button',
				text: 'Clear',
				events: {
					click: () => {
						const emptyText = getEmptyText();
						const currentText = textarea.value.trim();

						if (
							currentText !== '' &&
							currentText !== emptyText &&
							!window.confirm('Are you sure you want to clear this text?')
						) {
							return;
						}

						commitText(emptyText);
					}
				},
				parent: actionsLeftEl
			});

			preventBlur(clearBtn);
		}

		const tokenCounter = el('div', {
			className: 'slot-token-count',
			parent: actionsLeftEl
		});

		let lastTokenCount = -1;

		const updateTokenCount = (): void => {
			const count = Math.ceil(textarea.value.length / 4);

			if (count === lastTokenCount) {
				return;
			}

			lastTokenCount = count;
			tokenCounter.textContent = `Tokens:\n${count}`;
		};

		updateTokenCount();

		textarea.addEventListener('input', () => {
			updateTokenCount();
		});

		const cancelBtn = el('button', {
			className: 'slot-button cancel-button',
			text: 'Cancel',
			events: {
				click: cancel
			},
			parent: actionsRightEl
		});

		const saveBtn = el('button', {
			className: 'slot-button save-button',
			text: 'Save',
			events: {
				click: () => commit()
			},
			parent: actionsRightEl
		});
		preventBlur(saveBtn);

		return true;
	}
}
