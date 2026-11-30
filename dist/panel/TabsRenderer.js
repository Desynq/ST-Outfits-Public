import { OutfitTracker } from "../data/tracker.js";
import { assertNever } from "../shared.js";
import { createElement, el } from "../util/ElementHelper.js";
import { toSlotId } from "../util/normalize/slot.js";
import { CacheTab } from "./tab/CacheTab.js";
import { OutfitsTab } from "./tab/OutfitsTab.js";
import { VisibilityTab } from "./tab/VisibilityTab.js";
const OUTFIT_SYSTEM_TAB_IDS = ['outfits', 'cache', 'visibility'];
function formatKind(kind) {
    return kind;
}
export class OutfitTabsRenderer {
    constructor(panel) {
        this.panel = panel;
        this.currentTab = {
            type: 'kind',
            kind: 'Clothing'
        };
        this.draggedTab = null;
        this.expanded = false;
        this.scrollLeft = 0;
        this.outfitsTab = new OutfitsTab(this.panel);
        this.cacheTab = new CacheTab(this.panel);
        this.visibilityTab = new VisibilityTab(this.panel, formatKind);
    }
    get outfitManager() {
        return this.panel.getOutfitManager();
    }
    get outfitView() {
        return this.outfitManager.getOutfitView();
    }
    getActiveTab() {
        return this.currentTab;
    }
    getActiveTabId() {
        return this.currentTab.type === 'system'
            ? `system:${this.currentTab.id}`
            : `kind:${this.currentTab.kind}`;
    }
    restoreTab(tabId) {
        const separator = tabId.indexOf(':');
        if (separator === -1) {
            return;
        }
        const type = tabId.slice(0, separator);
        const id = tabId.slice(separator + 1);
        if (type === 'system' && this.isOutfitSystemTabId(id)) {
            this.setActiveTab({ type: 'system', id }, false);
        }
        else if (type === 'kind' && this.outfitView.getSlotKinds().includes(id)) {
            this.setActiveTab({ type: 'kind', kind: id }, false);
        }
    }
    setActiveTab(tab, render = true) {
        if (this.tabsEqual(this.currentTab, tab)) {
            return;
        }
        this.currentTab = tab;
        this.expanded = false;
        OutfitTracker.viewUIState().setLastTab(this.outfitManager.getName(), this.getActiveTabId());
        this.outfitManager.saveSettings();
        if (render) {
            this.panel.renderTabsAndActiveContent();
        }
    }
    renderTabs(tabsContainer, contentArea) {
        this.recreateTabs(tabsContainer);
        switch (this.currentTab.type) {
            case 'system':
                switch (this.currentTab.id) {
                    case 'outfits':
                        this.outfitsTab.render(contentArea);
                        break;
                    case 'cache':
                        this.cacheTab.render(contentArea);
                        break;
                    case 'visibility':
                        this.visibilityTab.render(contentArea);
                        break;
                    default:
                        return assertNever(this.currentTab.id);
                }
                break;
            case 'kind': {
                const kind = this.currentTab.kind;
                const slots = this.outfitView.slots
                    .filter(s => s.kind === kind)
                    .map(s => s.id);
                if (slots.length === 0) {
                    this.renderFallback();
                    return;
                }
                this.panel.getSlotsRenderer().renderSlots(kind, slots, contentArea);
                break;
            }
            default:
                return assertNever(this.currentTab);
        }
    }
    renderFallback() {
        const kinds = this.outfitView.getSlotKinds();
        if (kinds.length > 0) {
            this.currentTab = { type: 'kind', kind: kinds[0] };
        }
        else {
            this.currentTab = { type: 'system', id: 'outfits' };
        }
        this.panel.renderTabsAndActiveContent();
    }
    recreateTabs(tabsContainer) {
        tabsContainer.innerHTML = '';
        const tabEls = [];
        const kindTabEls = [];
        const kinds = this.outfitView.getSlotKinds();
        for (const kind of kinds) {
            const tab = this.createTab({ type: 'kind', kind });
            tabEls.push(tab);
            kindTabEls.push(tab.root);
        }
        const systemTabEls = [];
        const createSystemTabEl = (id) => {
            const el = this.createTab({ type: 'system', id });
            tabEls.push(el);
            systemTabEls.push(el.root);
        };
        createSystemTabEl('outfits');
        createSystemTabEl('cache');
        createSystemTabEl('visibility');
        for (const tabEl of tabEls) {
            const kindTab = this.getKindTabFromElement(tabEl.root);
            let clickListener = () => this.changeTab(tabEl.root);
            if (kindTab) {
                this.addDragCapabilityToTab(tabEl.root);
                if (this.currentTab.type === 'kind' && this.currentTab.kind === kindTab.kind) {
                    clickListener = () => this.tryRenameTab(tabEl.root);
                }
            }
            tabEl.button.addEventListener('click', clickListener);
        }
        const createTabListEl = (token, elements) => {
            const el = createElement('div', token);
            el.tabIndex = 0;
            el.append(...elements);
            return el;
        };
        // Construction
        const expandTabsBtn = this.createExpandTabsBtn();
        const activeTabHeader = el('div', {
            className: 'active-tab-header',
            text: this.currentTab.type === 'kind'
                ? formatKind(this.currentTab.kind)
                : ''
        });
        const addTabBtn = this.createAddTabButton();
        const systemTabListEl = createTabListEl('system-tab-list', [
            expandTabsBtn,
            activeTabHeader,
            ...systemTabEls
        ]);
        const outfitTabListEl = createTabListEl('outfit-tab-list', [
            ...kindTabEls,
            addTabBtn
        ]);
        // Behavior binding
        this.bindExpandTabsBtn(expandTabsBtn, outfitTabListEl);
        // addHorizontalScroll(outfitTabListEl, 0.5);
        tabsContainer.append(systemTabListEl, outfitTabListEl);
        this.bindScroll(outfitTabListEl);
    }
    createExpandTabsBtn() {
        return el('button', {
            className: 'outfit-tab expand-tabs'
        });
    }
    bindExpandTabsBtn(btn, tabListEl) {
        const update = () => {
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
    setupDissipateBehavior(tabList, tabEls) {
        tabList.addEventListener('focusin', () => {
            tabList.classList.remove('collapsed');
            tabList.classList.remove('fading');
            for (const tab of tabEls) {
                tab.style.display = '';
            }
        });
        tabList.addEventListener('focusout', (e) => {
            if (tabList.contains(e.relatedTarget)) {
                return;
            }
            tabList.classList.add('fading');
            const onTransitionEnd = (ev) => {
                if (ev.propertyName !== 'opacity') {
                    return;
                }
                tabList.classList.remove('fading');
                tabList.classList.add('collapsed');
                tabList.removeEventListener('transitionend', onTransitionEnd);
            };
            tabList.addEventListener('transitionend', onTransitionEnd);
        });
    }
    bindScroll(el) {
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
    changeTab(clickedTab) {
        const tab = this.getTabFromElement(clickedTab);
        if (!tab) {
            throw new Error(`Invalid tab: ${clickedTab.outerHTML}`);
        }
        this.setActiveTab(tab);
    }
    tryRenameTab(tabEl) {
        if (!tabEl.classList.contains('active')) {
            // user can only rename current tab
            return;
        }
        const result = this.renameTab(tabEl);
        if (result.status === 'renamed') {
            this.currentTab = {
                type: 'kind',
                kind: result.newName
            };
            this.outfitManager.updateMacros();
            this.panel.saveAndRender();
        }
    }
    renameTab(tabElement) {
        const kind = this.assertKindTab(tabElement).kind;
        const newKind = this.promptKind();
        if (newKind === null) {
            // user cancelled
            return { status: 'cancelled', newName: null };
        }
        const result = this.outfitView.renameKind(kind, newKind);
        switch (result) {
            case "old-kind-not-found":
                throw new Error(`Tab has kind "${kind}" that does not exist for the current outfit.`);
            case "new-kind-already-exists":
                this.panel.sendSystemMessage(`Kind ${newKind} already exists.`);
                return { status: 'rejected', newName: null };
            case "renamed":
                return { status: 'renamed', newName: newKind };
            default: assertNever(result);
        }
    }
    promptKind() {
        const message = `New slot kind name:`;
        const raw = prompt(message)?.trim();
        if (raw === undefined || raw === '') {
            return null;
        }
        return this.normalizeKindInput(raw);
    }
    addDragCapabilityToTab(tab) {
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
            const list = tab.parentElement;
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
    commitTabOrder(tabList) {
        const kindOrder = [];
        for (const child of tabList.children) {
            const el = child;
            const kind = el.dataset.kind;
            if (kind) {
                kindOrder.push(kind);
            }
        }
        this.outfitManager
            .getOutfitView()
            .sortByKind(kindOrder);
        this.panel.saveAndRender();
    }
    createTab(tab) {
        const button = el('button', {
            className: 'outfit-tab-button'
        });
        const root = el('div', {
            className: 'outfit-tab',
            children: [button]
        });
        root.classList.toggle('active', this.tabsEqual(this.currentTab, tab));
        root.dataset.tabType = tab.type;
        switch (tab.type) {
            case 'system':
                this.configureSystemTab(root, button, tab.id);
                break;
            case 'kind':
                root.dataset.kind = tab.kind;
                root.draggable = true;
                button.textContent = formatKind(tab.kind);
                break;
            default:
                assertNever(tab);
        }
        return { root, button };
    }
    configureSystemTab(wrapper, button, tabId) {
        wrapper.dataset.tabId = tabId;
        switch (tabId) {
            case 'outfits':
                button.textContent = 'Presets';
                wrapper.classList.add('outfits-tab');
                break;
            case 'cache':
                button.textContent = 'Cache';
                wrapper.classList.add('cache-tab');
                break;
            case 'visibility':
                button.textContent = 'Visibility';
                wrapper.classList.add('visibility-tab');
                break;
            default:
                assertNever(tabId);
        }
    }
    getTabFromElement(element) {
        const tabType = element.dataset.tabType;
        if (tabType === 'system') {
            const id = this.getSystemTabId(element);
            if (id === undefined) {
                return undefined;
            }
            return { type: 'system', id: id };
        }
        if (tabType === 'kind') {
            const kind = element.dataset.kind;
            if (!kind) {
                return undefined;
            }
            return { type: 'kind', kind };
        }
        return undefined;
    }
    assertTab(element) {
        const tab = this.getTabFromElement(element);
        if (!tab) {
            throw new Error(`Element could not be coerced into a tab: ${element.outerHTML}`);
        }
        return tab;
    }
    getKindTabFromElement(element) {
        const tab = this.getTabFromElement(element);
        if (!tab) {
            return undefined;
        }
        return tab.type === 'kind' ? tab : undefined;
    }
    assertKindTab(element) {
        const tab = this.getKindTabFromElement(element);
        if (!tab) {
            throw new Error(`System tabs cannot be renamed: ${element.outerHTML}`);
        }
        return tab;
    }
    isOutfitSystemTabId(value) {
        return OUTFIT_SYSTEM_TAB_IDS.includes(value);
    }
    getSystemTabId(element) {
        const id = element.dataset.tabId;
        if (id === undefined) {
            return undefined;
        }
        if (!this.isOutfitSystemTabId(id)) {
            return undefined;
        }
        return id;
    }
    tabsEqual(a, b) {
        if (a.type !== b.type) {
            return false;
        }
        switch (a.type) {
            case 'system':
                return b.type === 'system' && a.id === b.id;
            case 'kind':
                return b.type === 'kind' && a.kind === b.kind;
            default: assertNever(a);
        }
    }
    normalizeKindInput(input) {
        return input.trim();
    }
    createAddTabButton() {
        const button = document.createElement('button');
        button.textContent = '+';
        button.classList.add('outfit-tab', 'add-tab');
        button.addEventListener('click', () => this.onAddTabClick());
        return button;
    }
    onAddTabClick() {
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
