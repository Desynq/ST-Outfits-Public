import { TraitSlotState } from "../../../data/model/OutfitSnapshots.js";
import { addDoubleTapListener } from "../../../util/element/click-actions.js";
import { el } from "../../../util/ElementHelper.js";
import { TraitSlotContentRenderer } from "../content/trait-content.js";
import { DisplaySlot } from "../DisplaySlot.js";
import { SlotActionsElement } from "../SlotActionsElement.js";
import { SlotImageElement } from "../SlotImageController.js";
import { BaseSlotRenderer, SlotContext, SlotRendererDeps } from "./base-slot.js";

export type TraitSlotContext = SlotContext<TraitSlotState>;

export class TraitSlotRenderer extends BaseSlotRenderer<TraitSlotState> {
	private readonly contentRenderer: TraitSlotContentRenderer;

	public constructor(
		deps: SlotRendererDeps
	) {
		super(deps);

		this.contentRenderer = new TraitSlotContentRenderer({
			panel: this.panel,
			editCoordinator: deps.editCoordinator
		});
	}

	protected override getNameSingleTapAction(
		ctx: TraitSlotContext
	): () => void {
		return () => {
			ctx.labelRightDiv
				.querySelector<HTMLButtonElement>('.slot-trait-list-toggle')
				?.click();
		};
	}

	public override createSlotElement(
		container: HTMLDivElement,
		display: DisplaySlot<TraitSlotState>
	): HTMLDivElement {
		const element = super.createSlotElement(container, display);
		element.classList.add('slot-trait');
		return element;
	}

	protected override renderContent(
		ctx: TraitSlotContext,
		_imageElement: SlotImageElement
	): void {
		this.contentRenderer.render(ctx.contentTextEl, ctx);

		ctx.contentTextEl.hidden = !this.panel.expandedTraitLists.has(ctx.slot.id);
	}

	protected override decorateMinimal(
		ctx: TraitSlotContext
	): void {
		ctx.labelRightDiv.append(
			this.createToggleBtn(ctx.slot)
		);

		if (ctx.slot.isEmpty()) {
			ctx.labelDiv.classList.add('minimized');
		}

		this.createMenuBtn(ctx).appendTo(ctx.labelRightDiv);
	}

	protected override decorate(
		ctx: TraitSlotContext,
		_imageElement: SlotImageElement
	): void {
		const expandButton = this.createExpandButton(ctx);
		ctx.labelLeftDiv.addEventListener('click', (event) => {
			if (event.target !== ctx.labelLeftDiv) {
				return;
			}

			expandButton.click();
		});

		ctx.labelRightDiv.append(
			expandButton
		);


		const actions = new SlotActionsElement(this.panel);

		ctx.actionsLeftEl.append(
			this.createToggleBtn(ctx.slot)
		);

		if (ctx.slot.enabled) {
			ctx.actionsLeftEl.append(
				actions.createUnequipButton(ctx.slot)
			);
		}


		const contextButton = this.createContextButton(ctx);
		ctx.actionsRightEl.append(contextButton);

		this.createMenuBtn(ctx)
			.appendTo(ctx.actionsRightEl);
	}

	private createMenuBtn(
		ctx: TraitSlotContext
	): { appendTo(parent: HTMLElement): void; } {
		const button = el('button', {
			className: 'slot-button slot-overflow-button',
			text: '⋯'
		});

		const menu = this.deps.overflowMenuFactory.create({
			openerEl: button,
			onDispose: this.panel.onRenderDispose,
			align: 'right',
			options: {
				className: 'slot-overflow-menu',
				parent: ctx.slotElement
			},
			getViewBoundary: () =>
				ctx.scroller.getBoundingClientRect()
		});

		const actions = [
			{
				className: 'delete-slot',
				text: 'Delete',
				run: () => this.askDeleteSlot(
					ctx.slotElement,
					ctx.slot
				)
			},
			{
				className: 'slot-shift',
				text: 'Shift',
				run: () => this.beginSlotShift(ctx)
			},
			{
				className: 'move-slot',
				text: 'Move',
				run: () => this.moveSlot(ctx.slot)
			}
		];

		menu.onBuild(menuEl => {
			for (const action of actions) {
				menuEl.append(el('button', {
					className: `slot-button ${action.className}`,
					text: action.text,
					events: {
						click: () => {
							menu.closeMenu();
							action.run();
						}
					}
				}));
			}
		});

		menu.onClopen(open => {
			ctx.slotElement.classList.toggle('--menu-open', open);
		});

		button.addEventListener('click', event => {
			event.stopPropagation();
			menu.toggleMenu();
		});

		return {
			appendTo(parent) {
				parent.append(button);
			}
		};
	}

	private createExpandButton(ctx: TraitSlotContext): HTMLButtonElement {
		const slotId = ctx.slot.id;
		const expanded = this.panel.expandedTraitLists.has(slotId);

		const button = el('button', {
			className: 'slot-button slot-trait-list-toggle',
			title: expanded ? 'Collapse traits' : 'Expand traits',
			children: [
				el('i', {
					className: 'fa-solid fa-chevron-down'
				})
			]
		});

		button.classList.toggle('--expanded', expanded);
		button.setAttribute('aria-expanded', String(expanded));

		button.addEventListener('click', () => {
			const expanded = !this.panel.expandedTraitLists.has(slotId);

			if (expanded) {
				this.panel.expandedTraitLists.add(slotId);
			}
			else {
				this.panel.expandedTraitLists.delete(slotId);
			}

			ctx.contentTextEl.hidden = !expanded;

			button.classList.toggle('--expanded', expanded);
			button.setAttribute('aria-expanded', String(expanded));
			button.title = expanded ? 'Collapse traits' : 'Expand traits';
		});

		return button;
	}
}
