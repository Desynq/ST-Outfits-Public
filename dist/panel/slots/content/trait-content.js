import { OutfitTracker } from "../../../data/tracker.js";
import { promptSelectTrait } from "../../../ui/prompt/select-trait.js";
import { promptConfigureTraits } from "../../../ui/prompt/configure-traits.js";
import { el } from "../../../util/ElementHelper.js";
import { OutfitPanelContext } from "../../base/OutfitPanelContext.js";
import { TraitRowRenderer } from "./trait-row-renderer.js";
export class TraitSlotContentRenderer extends OutfitPanelContext {
    constructor(deps) {
        super(deps.panel);
        this.deps = deps;
        this.rowRenderer = new TraitRowRenderer({
            editCoordinator: deps.editCoordinator,
            expandedTraits: deps.panel.expandedTraits
        });
    }
    render(container, ctx) {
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
    renderRows(list, ctx) {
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
                    onRemove: () => this.removeTrait(ctx, assignment.traitId),
                    onUpdateAddendum: value => this.updateAddendum(ctx, assignment, value),
                    onUpdateContextualizeInline: value => this.updateContextualizeInline(ctx, assignment, value),
                    onConfigure: async () => {
                        await promptConfigureTraits({
                            focus: { trait: assignment.traitId },
                            onSave: () => this.panel.applyTraitChanges()
                        });
                    },
                    onCancelEdit: () => this.panel.renderTabsAndActiveContent()
                }
            }));
        }
    }
    async addTrait(ctx) {
        const registry = OutfitTracker.viewTraitRegistry();
        const lastTrait = [...ctx.slot.traits]
            .reverse()
            .map(assignment => registry.get(assignment.traitId))
            .find(trait => trait !== undefined);
        const traitId = await promptSelectTrait({
            excludedIds: new Set(ctx.slot.traits.map(assignment => assignment.traitId)),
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
    updateAddendum(ctx, assignment, value) {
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
    updateContextualizeInline(ctx, assignment, value) {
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
    removeTrait(ctx, traitId) {
        const assignment = ctx.slot.traits.find(trait => trait.traitId === traitId);
        if (assignment?.addendum?.trim()) {
            const confirmed = confirm('This trait has an addendum. Remove it anyway?');
            if (!confirmed) {
                return;
            }
        }
        this.commit(ctx, ctx.slot.traits
            .filter(trait => trait.traitId !== traitId)
            .map(trait => ({ ...trait })));
    }
    commit(ctx, traits) {
        this.outfitView.setTraits(ctx.slot.id, traits);
        this.outfitManager.updateSlotContext(ctx.slot.id);
        this.panel.saveAndRender();
    }
}
