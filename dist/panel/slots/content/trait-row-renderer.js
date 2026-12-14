import { OutfitTracker } from "../../../data/tracker.js";
import { ImageLightbox } from "../../../ui/components/ImageLightbox.js";
import { SlotTextbox } from "../../../ui/components/slot/slot-textbox.js";
import { SlotValueText } from "../../../ui/components/SlotValueText.js";
import { addDoubleTapListener } from "../../../util/element/click-actions.js";
import { el } from "../../../util/ElementHelper.js";
export class TraitRowRenderer {
    constructor(deps) {
        this.deps = deps;
    }
    render(args) {
        const { ctx, trait, assignment, actions } = args;
        const row = el('div', {
            className: 'slot-trait-row',
            classes: [
                assignment.contextualizeInline && '--inline'
            ]
        });
        const header = el('div', {
            className: 'slot-trait-header',
            parent: row
        });
        const content = el('div', {
            className: 'slot-trait-content',
            parent: row
        });
        const trigger = this.createTrigger(args);
        header.append(trigger);
        this.renderImage(content, args);
        const description = el('div', {
            className: 'slot-trait-description',
            text: trait.description,
            parent: content
        });
        addDoubleTapListener(description, actions.onConfigure);
        const textbox = this.addAddendum(content, args);
        content.append(this.createInlineToggle(args));
        header.append(this.createControls(args, textbox));
        const expandButton = this.createExpandButton(row, content, `${ctx.slot.id}:${assignment.traitId}`);
        header.append(expandButton);
        trigger.addEventListener('click', () => {
            if (!window.getSelection()?.toString()) {
                expandButton.click();
            }
        });
        return row;
    }
    renderImage(parent, { trait, actions }) {
        const tag = trait.activeImageTag;
        if (!tag)
            return;
        const image = trait.images?.[tag];
        if (!image || image.hidden)
            return;
        const ref = OutfitTracker.viewGallery().getImageRef(image.key);
        if (!ref)
            return;
        const wrapper = el('div', {
            className: 'slot-trait-image',
            parent
        });
        const img = el('img', { parent: wrapper });
        img.src = ref.url;
        img.alt = trait.name;
        img.style.width = `${image.width}px`;
        img.style.maxWidth = '100%';
        img.style.height = 'auto';
        addDoubleTapListener(wrapper, actions.onConfigure, 300, () => ImageLightbox.show(ref, tag));
    }
    createTrigger({ trait, assignment }) {
        const trigger = el('div', {
            className: 'slot-trait-trigger'
        });
        const icon = el('i', {
            className: trait.icon?.type === 'font-awesome'
                ? trait.icon.className
                : 'fa-solid fa-tag',
            parent: trigger
        });
        if (trait.icon?.type === 'font-awesome') {
            icon.style.color = trait.icon.color ?? '';
        }
        this.bindIconAnimation(icon);
        el('div', {
            className: 'slot-trait-name',
            classes: [
                !!assignment.addendum?.trim() && '--has-addendum'
            ],
            text: trait.name,
            title: [
                trait.description,
                assignment.addendum?.trim()
            ].filter(Boolean).join('\n\n'),
            parent: trigger
        });
        el('div', {
            className: 'slot-trait-spacer',
            parent: trigger
        });
        return trigger;
    }
    createExpandButton(row, content, key) {
        const expandedTraits = this.deps.expandedTraits;
        const button = el('button', {
            className: 'slot-button slot-trait-expand',
            children: [
                el('i', {
                    className: 'fa-solid fa-chevron-down'
                })
            ]
        });
        const setExpanded = (expanded) => {
            if (expanded) {
                expandedTraits.add(key);
            }
            else {
                expandedTraits.delete(key);
            }
            content.hidden = !expanded;
            row.classList.toggle('--expanded', expanded);
            button.title = expanded
                ? 'Collapse trait'
                : 'Expand trait';
            button.setAttribute('aria-expanded', String(expanded));
        };
        setExpanded(expandedTraits.has(key));
        button.addEventListener('click', () => {
            setExpanded(!expandedTraits.has(key));
        });
        return button;
    }
    createControls({ actions }, textbox) {
        return el('div', {
            className: 'slot-trait-controls',
            children: [
                el('button', {
                    className: 'slot-button',
                    text: '✎',
                    title: 'Edit addendum',
                    events: {
                        click: () => textbox.beginInlineEdit()
                    }
                }),
                el('button', {
                    className: 'slot-button',
                    text: '×',
                    title: 'Remove trait',
                    events: {
                        click: actions.onRemove
                    }
                })
            ]
        });
    }
    createInlineToggle({ assignment, actions }) {
        const label = el('label', {
            className: 'slot-trait-inline',
            title: 'Include this trait inline with the slot content'
        });
        const checkbox = el('input', {
            type: 'checkbox',
            checked: assignment.contextualizeInline,
            parent: label,
            events: {
                change: () => {
                    actions.onUpdateContextualizeInline(checkbox.checked);
                }
            }
        });
        el('span', {
            text: 'Contextualize inline',
            parent: label
        });
        return label;
    }
    bindIconAnimation(icon) {
        let spin = null;
        icon.addEventListener('click', event => {
            event.stopPropagation();
            if (spin?.playState === 'running') {
                spin.reverse();
                return;
            }
            spin = icon.animate([
                { transform: 'rotate(0deg)' },
                { transform: 'rotate(360deg)' }
            ], {
                duration: 500,
                easing: 'ease-in-out'
            });
        });
    }
    addAddendum(parent, { ctx, assignment, actions }) {
        const addendumEl = el('div', {
            className: 'slot-trait-addendum slot-textbox',
            classes: [
                !assignment.addendum?.trim() && 'none'
            ],
            parent
        });
        const editActions = el('div', {
            className: 'slot-trait-edit-actions',
            hidden: true
        });
        const actionsLeftEl = el('div', {
            className: 'slot-trait-edit-actions-left',
            parent: editActions
        });
        const actionsRightEl = el('div', {
            className: 'slot-trait-edit-actions-right',
            parent: editActions
        });
        const valueRenderer = new SlotValueText({
            showPromptModal: async () => { }, // TODO: Implement
            expandValue: () => {
                addendumEl.classList.add('--reveal');
            }
        });
        addendumEl.replaceChildren(valueRenderer.createFrag(assignment.addendum || 'Add addendum', ctx.slot.kind));
        const textbox = new SlotTextbox(parent, addendumEl, {
            ctx,
            editCoordinator: this.deps.editCoordinator,
            removeActionButtons: () => {
                actionsLeftEl.replaceChildren();
                actionsRightEl.replaceChildren();
                editActions.hidden = false;
            },
            actionsLeftEl,
            actionsRightEl,
            getOriginalText: () => assignment.addendum ?? '',
            getEmptyText: () => '',
            isEmpty: () => !assignment.addendum?.trim(),
            getEditBoxClassName: () => 'slot-editbox',
            onCommit: actions.onUpdateAddendum,
            onCancel: actions.onCancelEdit
        });
        addDoubleTapListener(addendumEl, () => {
            textbox.beginInlineEdit();
        });
        parent.append(editActions);
        return textbox;
    }
}
