import { OutfitTracker } from '../../data/tracker.js';
import { el } from '../../util/ElementHelper.js';
import { applyIconFallback } from '../../util/element/icon.js';
const DEFAULT_GROUP = '';
export async function promptSelectTrait({ excludedIds = new Set(), onConfigure, focus } = {}) {
    const registry = OutfitTracker.viewTraitRegistry();
    let activeGroup = focus && 'group' in focus
        ? focus.group
        : DEFAULT_GROUP;
    let available = [];
    let initialFocus = true;
    const overlay = el('div', {
        className: 'sto-overlay show'
    });
    const modal = el('div', {
        className: 'outfit-option-modal trait-config trait-add',
        role: 'dialog',
        ariaModal: 'true'
    });
    const title = el('h3', {
        text: 'Add Trait'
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
    const configureButton = el('button', {
        type: 'button',
        className: 'menu_button',
        text: '⚙ Configure Traits'
    });
    const cancelButton = el('button', {
        type: 'button',
        className: 'menu_button',
        text: 'Cancel'
    });
    buttons.append(configureButton, cancelButton);
    modal.append(header, list, buttons);
    overlay.append(modal);
    function getGroups() {
        const groups = [
            ...new Set(available.map(trait => trait.group))
        ];
        return groups.length ? groups : [DEFAULT_GROUP];
    }
    function getIconClass(visual) {
        return visual?.type === 'font-awesome'
            ? visual.className
            : 'fa-solid fa-tag';
    }
    function refresh() {
        available = registry.getAll()
            .filter(trait => !excludedIds.has(trait.id));
        if (focus && 'trait' in focus) {
            const trait = available.find(trait => trait.id === focus.trait);
            if (trait) {
                activeGroup = trait.group;
            }
        }
        render();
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
                classes: [
                    group === activeGroup ? '--active' : ''
                ],
                text: group || 'Default',
                parent: groupBar,
                events: {
                    click() {
                        setGroupsExpanded(false);
                        if (activeGroup === group)
                            return;
                        activeGroup = group;
                        render();
                    }
                }
            });
            button.setAttribute('aria-pressed', String(group === activeGroup));
        }
    }
    function render() {
        renderGroups();
        list.replaceChildren();
        const traits = available.filter(trait => trait.group === activeGroup);
        if (!traits.length) {
            el('div', {
                className: 'trait-add-empty',
                text: available.length
                    ? 'No available traits in this group.'
                    : 'No available traits. Configure traits to add more.',
                parent: list
            });
            return;
        }
        for (const trait of traits) {
            const row = el('button', {
                type: 'button',
                className: 'trait-add-row',
                title: trait.description,
                parent: list,
                events: {
                    click() {
                        close(trait.id);
                    }
                }
            });
            if (focus && 'trait' in focus && trait.id === focus.trait) {
                row.classList.add('--focused');
            }
            const icon = el('i', {
                className: getIconClass(trait.icon),
                parent: row
            });
            applyIconFallback(icon);
            el('span', {
                className: 'trait-add-name',
                text: trait.name,
                parent: row
            });
            el('i', {
                className: 'fa-solid fa-plus trait-add-plus',
                parent: row
            });
        }
        if (initialFocus) {
            initialFocus = false;
            const focused = list.querySelector('.trait-add-row.--focused');
            if (focused) {
                list.scrollTop = focused.offsetTop - list.offsetTop;
            }
        }
    }
    let resolveResult;
    let closed = false;
    let configuring = false;
    function close(result = null) {
        if (closed || configuring)
            return;
        closed = true;
        document.removeEventListener('keydown', onKeyDown);
        overlay.remove();
        resolveResult(result);
    }
    function onKeyDown(event) {
        if (event.key !== 'Escape' || configuring)
            return;
        event.preventDefault();
        if (!groupBar.hidden) {
            setGroupsExpanded(false);
            return;
        }
        close();
    }
    cancelButton.addEventListener('click', () => close());
    overlay.addEventListener('click', event => {
        if (event.target === overlay) {
            close();
        }
    });
    configureButton.addEventListener('click', async () => {
        if (configuring || !onConfigure) {
            return;
        }
        configuring = true;
        configureButton.disabled = true;
        try {
            const changed = await onConfigure(activeGroup);
            if (!changed) {
                configuring = false;
                close();
                return;
            }
            refresh();
        }
        catch (error) {
            console.error('Failed to configure traits:', error);
            toastr.error('Failed to configure traits.');
        }
        finally {
            configuring = false;
            configureButton.disabled = false;
        }
    });
    configureButton.hidden = !onConfigure;
    refresh();
    return new Promise(resolve => {
        resolveResult = resolve;
        document.addEventListener('keydown', onKeyDown);
        document.body.append(overlay);
    });
}
