import { OutfitTracker } from '../../data/tracker.js';
import { el } from '../../util/ElementHelper.js';
import { ImageElement } from '../../panel/slots/SlotImageController.js';
import { TraitImageOwner } from '../../ui/components/image/TraitImageOwner.js';
import { renderTrait } from './render/trait.js';
function comparableTraits(source) {
    return source.map(trait => ({ ...trait }));
}
const DEFAULT_GROUP = '';
export async function promptConfigureTraits({ onSave, focus } = {}) {
    const registry = OutfitTracker.viewTraitRegistry();
    const traits = registry.getAll().map(trait => ({ ...structuredClone(trait), images: structuredClone(trait.images ?? {}), activeImageTag: trait.activeImageTag ?? null }));
    const initialState = JSON.stringify(comparableTraits(traits));
    function hasChanges() {
        return JSON.stringify(comparableTraits(traits)) !== initialState;
    }
    const expandedTraits = new Set();
    const focusedTrait = focus && 'trait' in focus
        ? traits.find(trait => trait.id === focus.trait)
        : undefined;
    let activeGroup = focusedTrait?.group
        ?? (focus && 'group' in focus ? focus.group : DEFAULT_GROUP);
    if (focusedTrait) {
        expandedTraits.add(focusedTrait);
    }
    function getGroups() {
        const groups = [...new Set(traits.map(trait => trait.group))];
        if (!groups.length) {
            groups.push(DEFAULT_GROUP);
        }
        return groups;
    }
    const overlay = el('div', {
        className: 'sto-overlay show'
    });
    const modal = el('div', {
        className: 'outfit-option-modal trait-config',
        role: 'dialog',
        ariaModal: 'true'
    });
    const title = el('h3', {
        text: 'Configure Traits'
    });
    const groupBar = el('div', {
        className: 'trait-config-groups'
    });
    const groupToggle = el('button', {
        type: 'button',
        className: 'menu_button trait-config-expand-groups'
    });
    const groupNavigation = el('div', {
        className: 'trait-config-navigation',
        children: [groupToggle, groupBar]
    });
    const header = el('div', {
        className: 'trait-config-header',
        children: [title, groupNavigation]
    });
    function setGroupsExpanded(expanded) {
        groupBar.hidden = !expanded;
        groupToggle.setAttribute('aria-expanded', String(expanded));
    }
    groupToggle.addEventListener('click', () => {
        setGroupsExpanded(!!groupBar.hidden);
    });
    setGroupsExpanded(false);
    modal.addEventListener('click', event => {
        if (!groupNavigation.contains(event.target)) {
            setGroupsExpanded(false);
        }
    });
    const list = el('div', {
        className: 'trait-config-list'
    });
    const buttons = el('div', {
        className: 'trait-config-buttons'
    });
    const addButton = el('button', {
        type: 'button',
        className: 'menu_button',
        text: '+ Add Trait'
    });
    const saveButton = el('button', {
        type: 'button',
        className: 'menu_button',
        text: 'Save'
    });
    function updateSaveVisibility() {
        saveButton.hidden = !hasChanges();
    }
    const cancelButton = el('button', {
        type: 'button',
        className: 'menu_button',
        text: 'Cancel'
    });
    updateSaveVisibility();
    function render() {
        renderGroups();
        list.replaceChildren();
        for (const trait of traits) {
            if (trait.group !== activeGroup) {
                continue;
            }
            const { traitEl } = renderTrait({
                expandedTraits,
                updateSaveVisibility,
                render,
                getGroups,
                traits
            }, trait);
            list.appendChild(traitEl);
            const content = traitEl.querySelector('.trait-config-content');
            if (content)
                renderTraitImage(content, trait);
        }
    }
    function renderTraitImage(parent, trait) {
        const container = el('div', {
            className: 'trait-config-image',
            parent
        });
        const refresh = () => {
            updateSaveVisibility();
            container.replaceChildren();
            const owner = new TraitImageOwner(trait.id ?? '', () => trait, key => OutfitTracker.viewGallery().getImageRef(key));
            const image = new ImageElement(Math.max(96, Math.min(320, modal.clientWidth - 32 || 320)), owner, {
                onChange: refresh,
                onSave: updateSaveVisibility,
                onResizeComplete: refresh
            });
            image.appendTo(container);
            const controls = el('div', {
                className: 'trait-config-image-actions',
                parent: container
            });
            el('button', {
                type: 'button',
                className: 'menu_button',
                text: 'Change Image',
                parent: controls,
                events: { click: () => image.changeImage() }
            });
            image.appendControlsTo?.(controls);
        };
        refresh();
    }
    function renderGroups() {
        groupBar.replaceChildren();
        const groups = getGroups();
        if (!groups.includes(activeGroup)) {
            activeGroup = groups[0];
        }
        groupToggle.textContent = activeGroup || 'Default';
        for (const group of groups) {
            const button = el('button', {
                type: 'button',
                className: 'trait-config-group',
                classes: [group === activeGroup ? '--active' : ''],
                text: group || 'Default',
                title: group === activeGroup
                    ? 'Click to rename group'
                    : 'Click to switch group',
                parent: groupBar
            });
            button.addEventListener('click', () => {
                setGroupsExpanded(false);
                if (activeGroup !== group) {
                    activeGroup = group;
                    render();
                    return;
                }
                const value = prompt('Rename group:', group);
                if (value === null) {
                    return;
                }
                const name = value.trim();
                if (name === group) {
                    return;
                }
                if (groups.includes(name)) {
                    toastr.warning('A group with that name already exists.');
                    return;
                }
                for (const trait of traits) {
                    if (trait.group === group) {
                        trait.group = name;
                    }
                }
                activeGroup = name;
                updateSaveVisibility();
                render();
            });
            button.setAttribute('aria-pressed', String(group === activeGroup));
        }
    }
    function validate() {
        for (const trait of traits) {
            trait.name = trait.name.trim();
            trait.group = trait.group.trim();
            trait.description = trait.description.trim();
            if (!trait.name) {
                toastr.error('Trait names cannot be empty.');
                return false;
            }
        }
        return true;
    }
    function saveTraits() {
        const retainedIds = new Set(traits
            .map(trait => trait.id)
            .filter((id) => id !== undefined));
        // Remove deleted traits.
        for (const id of registry.getIds()) {
            if (!retainedIds.has(id)) {
                registry.remove(id);
            }
        }
        // Update existing traits and add new ones.
        for (const trait of traits) {
            const { id, ...definition } = trait;
            if (id) {
                const result = registry.update(id, definition);
                if (result !== 'updated') {
                    throw new Error(`Failed to update "${id}": ${result}`);
                }
            }
            else {
                const created = registry.add(definition);
                trait.id = created.id; // prevent duplicate definitions
            }
        }
    }
    addButton.addEventListener('click', () => {
        const trait = {
            name: '',
            group: activeGroup,
            description: '',
            contextInline: false,
            images: {},
            activeImageTag: null,
            icon: {
                type: 'font-awesome',
                className: 'fa-solid fa-tag',
                color: null
            }
        };
        traits.push(trait);
        expandedTraits.add(trait);
        updateSaveVisibility();
        render();
        const lastRow = list.lastElementChild;
        lastRow?.querySelector('.trait-config-content > input')?.focus();
    });
    buttons.append(addButton, saveButton, cancelButton);
    modal.append(header, list, buttons);
    overlay.append(modal);
    render();
    return new Promise(resolve => {
        let closed = false;
        let saving = false;
        function close(saved = false) {
            if (closed) {
                return;
            }
            closed = true;
            document.removeEventListener('keydown', onKeyDown);
            overlay.remove();
            resolve(saved);
        }
        function onKeyDown(event) {
            if (event.key !== 'Escape' || saving)
                return;
            event.preventDefault();
            if (!groupBar.hidden) {
                setGroupsExpanded(false);
                return;
            }
            close();
        }
        document.addEventListener('keydown', onKeyDown);
        cancelButton.addEventListener('click', () => {
            if (!saving) {
                close();
            }
        });
        overlay.addEventListener('click', event => {
            if (event.target === overlay && !saving) {
                close();
            }
        });
        saveButton.addEventListener('click', async () => {
            if (saving || closed || !hasChanges() || !validate()) {
                return;
            }
            saving = true;
            saveButton.disabled = true;
            cancelButton.disabled = true;
            addButton.disabled = true;
            try {
                saveTraits();
                await onSave?.();
                close(true);
            }
            catch (error) {
                console.error('Failed to save trait definitions:', error);
                toastr.error('Failed to save trait definitions.');
            }
            finally {
                saving = false;
                saveButton.disabled = false;
                cancelButton.disabled = false;
                addButton.disabled = false;
            }
        });
        document.body.append(overlay);
    });
}
