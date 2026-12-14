import { TraitAssignment } from "../../../data/model/Outfit.js";
import { OutfitTracker } from "../../../data/tracker.js";
import { TraitRegistryView } from "../../../data/view/TraitRegistryView.js";
import { PanelType } from "../../../types/maps.js";
import { SlotTextbox } from "../../../ui/components/slot/slot-textbox.js";
import { SlotValueText } from "../../../ui/components/SlotValueText.js";
import { promptSelectTrait } from "../../../ui/prompt/select-trait.js";
import { promptConfigureTraits } from "../../../ui/prompt/configure-traits.js";
import { addDoubleTapListener } from "../../../util/element/click-actions.js";
import { el } from "../../../util/ElementHelper.js";
import { OutfitPanelContext } from "../../base/OutfitPanelContext.js";
import { OutfitPanel } from "../../OutfitPanel.js";
import { EditCoordinator } from "../edit-coordinator.js";
import { TraitSlotContext } from "../renderer/trait-slot.js";
import { TraitRowRenderer } from "./trait-row-renderer.js";

export interface TraitSlotContenterDeps {
	panel: OutfitPanel<PanelType>;
	editCoordinator: EditCoordinator;
}

export class TraitSlotContentRenderer extends OutfitPanelContext {

	private readonly rowRenderer: TraitRowRenderer;

	public constructor(
		private readonly deps: TraitSlotContenterDeps
	) {
		super(deps.panel);

		this.rowRenderer = new TraitRowRenderer({
			editCoordinator: deps.editCoordinator,
			expandedTraits: deps.panel.expandedTraits
		});
	}

	public render(
		container: HTMLDivElement,
		ctx: TraitSlotContext
	): void {
		const root = el('div', {
			className: 'slot-trait-container'
		});

		const list = el('div', {
			className: 'slot-trait-list',
			parent: root
		});

		this.renderRows(list, ctx);

		const addTraitButton = el('button', {
			className: 'slot-button slot-add-trait',
			text: '+ Add Trait',
			parent: root,
			events: {
				click: () => this.addTrait(ctx)
			}
		});

		container.append(root);
	}

	private renderRows(
		list: HTMLDivElement,
		ctx: TraitSlotContext
	): void {
		const registry = OutfitTracker.viewTraitRegistry();

		for (const assignment of ctx.slot.traits) {
			const trait = registry.get(assignment.traitId);

			// Dangling references are valid, but not displayed.
			if (!trait) {
				continue;
			}

			list.append(this.rowRenderer.render({
				ctx,
				trait,
				assignment,
				actions: {
					onRemove: () =>
						this.removeTrait(ctx, assignment.traitId),

					onUpdateAddendum: value =>
						this.updateAddendum(ctx, assignment, value),

					onUpdateContextualizeInline: value =>
						this.updateContextualizeInline(ctx, assignment, value),

					onConfigure: async () => {
						await promptConfigureTraits({
							focus: { trait: assignment.traitId },
							onSave: () => this.panel.applyTraitChanges()
						});
					},

					onCancelEdit: () =>
						this.panel.renderTabsAndActiveContent()
				}
			}));
		}
	}


	private async addTrait(ctx: TraitSlotContext): Promise<void> {
		const registry = OutfitTracker.viewTraitRegistry();

		const lastTrait = [...ctx.slot.traits]
			.reverse()
			.map(assignment => registry.get(assignment.traitId))
			.find(trait => trait !== undefined);

		const traitId = await promptSelectTrait({
			excludedIds: new Set(
				ctx.slot.traits.map(assignment => assignment.traitId)
			),
			focus: lastTrait
				? { group: lastTrait.group }
				: undefined,
			onConfigure: (group) => promptConfigureTraits({
				onSave: () => this.panel.applyTraitChanges(),
				focus: { group }
			})
		});

		if (!traitId) {
			return;
		}

		const trait = registry.get(traitId);

		this.commit(ctx, [
			...ctx.slot.traits.map(assignment => ({ ...assignment })),
			{
				traitId,
				addendum: null,
				contextualizeInline: trait?.contextInline === true
			}
		]);
	}



	private updateAddendum(
		ctx: TraitSlotContext,
		assignment: Readonly<TraitAssignment>,
		value: string
	): void {
		const addendum = value.trim();

		const traits = ctx.slot.traits.map(trait => {
			if (trait.traitId !== assignment.traitId) {
				return trait;
			}

			return {
				...trait,
				addendum: addendum || null,
			};
		});

		this.commit(ctx, traits);
	}

	private updateContextualizeInline(
		ctx: TraitSlotContext,
		assignment: Readonly<TraitAssignment>,
		value: boolean
	): void {
		const traits = ctx.slot.traits.map(trait => {
			if (trait.traitId !== assignment.traitId) {
				return trait;
			}

			return {
				...trait,
				contextualizeInline: value
			};
		});

		this.commit(ctx, traits);
	}


	private removeTrait(
		ctx: TraitSlotContext,
		traitId: string
	): void {
		const assignment = ctx.slot.traits.find(
			trait => trait.traitId === traitId
		);

		if (assignment?.addendum?.trim()) {
			const confirmed = confirm(
				'This trait has an addendum. Remove it anyway?'
			);

			if (!confirmed) {
				return;
			}
		}

		this.commit(
			ctx,
			ctx.slot.traits
				.filter(trait => trait.traitId !== traitId)
				.map(trait => ({ ...trait }))
		);
	}

	private commit(
		ctx: TraitSlotContext,
		traits: TraitAssignment[]
	): void {
		this.outfitView.setTraits(ctx.slot.id, traits);
		this.outfitManager.updateSlotContext(ctx.slot.id);
		this.panel.saveAndRender();
	}
}
