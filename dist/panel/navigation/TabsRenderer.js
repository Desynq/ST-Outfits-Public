import { OutfitTracker } from "../../data/tracker.js";
import { assertNever } from "../../shared.js";
import { el } from "../../util/ElementHelper.js";
import { CacheTab } from "../content/CacheTab.js";
import { OutfitsTab } from "../content/OutfitsTab.js";
import { VisibilityTab } from "../content/VisibilityTab.js";
import { ContextGroupNavigation } from "./ContextGroups.js";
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
        this.contextGroupNav = new ContextGroupNavigation(this.panel, {
            onSelect: kind => {
                this.setActiveTab({ type: 'kind', kind });
            },
            onRename: kind => {
                this.currentTab = { type: 'kind', kind };
            }
        });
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
        this.contextGroupNav.collapse();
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
        const activeKind = this.currentTab.type === 'kind'
            ? this.currentTab.kind
            : null;
        const { list, expandButton } = this.contextGroupNav.render(activeKind);
        const systemTabList = el('div', {
            className: 'system-tab-list',
            tabIndex: 0,
            children: [
                expandButton,
                el('div', {
                    className: 'active-tab-header',
                    text: activeKind ?? ''
                }),
                ...OUTFIT_SYSTEM_TAB_IDS.map(id => this.createSystemTab(id))
            ]
        });
        tabsContainer.replaceChildren(systemTabList, list);
    }
    createSystemTab(id) {
        const tab = { type: 'system', id };
        const button = el('button', {
            className: 'system-tab',
            classes: [
                this.tabsEqual(this.currentTab, tab) && 'active'
            ],
            type: 'button',
            dataset: {
                tabType: 'system',
                tabId: id
            },
            events: {
                click: () => this.setActiveTab(tab)
            }
        });
        this.configureSystemTab(button, id);
        return button;
    }
    configureSystemTab(button, tabId) {
        button.dataset.tabId = tabId;
        switch (tabId) {
            case 'outfits':
                button.textContent = 'Presets';
                button.classList.add('outfits-tab');
                break;
            case 'cache':
                button.textContent = 'Cache';
                button.classList.add('cache-tab');
                break;
            case 'visibility':
                button.textContent = 'Visibility';
                button.classList.add('visibility-tab');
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
}
