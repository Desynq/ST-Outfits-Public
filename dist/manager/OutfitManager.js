import { getCurrentCharacterKey } from "../api/character-provider.js";
import { ChatOutfitStorage } from "../api/chat-metadata.js";
import * as SlotPresetsApi from "../api/internal/slot-preset.js";
import { CHARACTER_NOTE_OPTIONS } from "../Constants.js";
import { areOutfitSnapshotsEqual } from "../data/model/OutfitSnapshots.js";
import { OutfitTracker } from "../data/tracker.js";
import { assertNever, formatAccessorySlotName, toSlotName } from "../shared.js";
import { promptOptions } from "../ui/prompt/prompt-options.js";
import { ifPresent } from "../util/logic.js";
import { typedEntries } from "../util/narrowing.js";
import { isSlotBlocked, resolveKindMacros } from "../util/slot.js";
import { indentString, plural, toKebabCase } from "../util/StringHelper.js";
import { toSummaryKey } from "../util/SummaryHelper.js";
import { deleteGlobalVariable, getGlobalVariable, setGlobalVariable } from "./GlobalVarManager.js";
import { MacroManager } from "./MacroManager.js";
export class OutfitManager {
    constructor(saveSettings, macroOwner) {
        this.saveSettings = saveSettings;
        this.updateContextTimeout = null;
        this.summaryMacros = new MacroManager(macroOwner, 'summary', 'outfit');
    }
    get outfit() {
        return this.getOutfitView();
    }
    exportPreset(outfitName, character) {
        // Create preset data for all slots
        const outfit = this.getOutfitView().snapshot();
        OutfitTracker.characterOutfits(character).saveOutfit(outfitName, outfit);
        if (OutfitTracker.areSystemMessagesEnabled()) {
            return `Exported "${outfitName}" outfit to ${character}.`;
        }
        return '';
    }
    getSnapshotsView() {
        return this.getOutfitCollection().getSnapshotView();
    }
    getValue(slotId) {
        return this.getOutfitView().values[slotId];
    }
    loadSavedOutfit(outfitName) {
        const collection = this.getOutfitCollection();
        const newOutfit = collection.getSavedOutfit(outfitName)?.snapshot();
        if (newOutfit === undefined) {
            return 'not-found';
        }
        const view = this.getOutfitView();
        const oldOutfit = view.snapshot();
        if (areOutfitSnapshotsEqual(oldOutfit, newOutfit)) {
            return 'already-wearing';
        }
        collection.loadOutfit(newOutfit);
        this.onActiveOutfitChanged();
        return 'success';
    }
    buildSlotSummariesFromKind(kind) {
        const outfitView = this.getOutfitView();
        return outfitView.mapSlots(s => this.formatSlotSummary(s), (s, arr) => s.kind === kind
            && s.enabled
            && outfitView.isKindEnabled(kind)
            && !isSlotBlocked(s, arr));
    }
    formatSlotSummary(s) {
        const chatNote = ChatOutfitStorage.getNote(this.getName(), s.id);
        const charNotes = this.getOutfitCollection().getSlotCharacterNotes(getCurrentCharacterKey(), s.id);
        const parts = [];
        if (!s.equipped) {
            parts.push('Status: REMOVED');
        }
        parts.push(this.outfit.getValue(s));
        for (const [key, { context_label }] of typedEntries(CHARACTER_NOTE_OPTIONS)) {
            ifPresent(charNotes?.[key]?.text, text => {
                parts.push(`${context_label}:\n${text}`);
            });
        }
        if (chatNote) {
            parts.push(`Chat context:\n${chatNote}`);
        }
        return resolveKindMacros(parts.join(`\n\n`), s.kind);
    }
    getVisibleSlotMap() {
        const outfitView = this.getOutfitView();
        return outfitView.getSlotValueMap((s, arr) => s.enabled
            && outfitView.isKindEnabled(s.kind)
            && !isSlotBlocked(s, arr));
    }
    clearSummaries() {
        this.summaryMacros.clear();
    }
    updateMacrosDebounced() {
        if (this.updateContextTimeout !== null) {
            clearTimeout(this.updateContextTimeout);
        }
        this.updateContextTimeout = window.setTimeout(() => {
            this.updateContextTimeout = null;
            this.updateMacros();
        }, 100);
    }
    updateMacros() {
        const domain = this.getFullSummaryTag().domain;
        const domainChanged = this.summaryMacros.setDomain(domain);
        const kindSummaries = new Map();
        const fullSummary = this.createOutfitSummary(kindSummaries);
        const namespace = 'summary';
        const oldSummary = this.getSummary(namespace);
        if (!domainChanged && fullSummary === oldSummary)
            return;
        console.log('Updating summaries for', this.getName());
        if (!domainChanged) {
            this.summaryMacros.clear();
        }
        for (const [k, v] of kindSummaries) {
            this.updateKindSummary(k, v);
        }
        this.setSummary('*', fullSummary);
    }
    updateKindSummary(kind, value) {
        const namespace = toSummaryKey(kind);
        const oldValue = this.getSummary(namespace);
        if (value === oldValue)
            return;
        this.setSummary(namespace, value);
    }
    getFullSummaryTag() {
        return {
            domain: 'outfit',
            openingTag: `<outfit character="${this.getNameMacro()}">`,
            closingTag: '</outfit>'
        };
    }
    buildSlotKindSummary(record, openingTag, closingTag) {
        return Object.entries(record)
            .map(([k, v]) => {
            const ot = openingTag(k, v);
            const tc = indentString(v);
            const ct = closingTag(k, v);
            return `${ot}\n${tc}\n${ct}`;
        })
            .join("\n\n");
    }
    createOutfitSummary(out) {
        const { openingTag, closingTag } = this.getFullSummaryTag();
        let fullSummary = openingTag;
        let isFirst = true;
        for (const kind of this.outfit.getSlotKinds()) {
            const tag = toKebabCase(kind);
            const toType = (k) => toKebabCase(kind === 'accessory'
                ? formatAccessorySlotName(k)
                : toSlotName(k));
            const openingTag = (k) => {
                const s = this.outfit.getSlotById(k);
                if (s === undefined)
                    throw new Error();
                const state = s.equipped ? 'present' : 'absent';
                return `<${tag} name="${toType(k)}" state="${state}">`;
            };
            const kindSummary = this.buildSlotKindSummary(this.buildSlotSummariesFromKind(kind), openingTag, () => `</${tag}>`);
            out?.set(kind, kindSummary);
            if (kindSummary !== '') {
                fullSummary += isFirst
                    ? `\n${indentString(kindSummary)}`
                    : `\n\n${indentString(kindSummary)}`;
                isFirst = false;
            }
        }
        fullSummary += `\n${closingTag}`;
        return fullSummary;
    }
    getSummaryKey(scope) {
        return this.summaryMacros.toMacroKey(scope);
    }
    getSummary(scope) {
        return this.summaryMacros.get(scope);
    }
    setSummary(scope, value) {
        this.summaryMacros.set(scope, value);
    }
    initializeOutfit() {
        const view = this.getOutfitView();
        this.onActiveOutfitChanged();
        for (const slotId of view.getSlotIds()) {
            const varName = this.getVarName(slotId);
            const slotValue = getGlobalVariable(varName);
            if (slotValue === 'None') {
                // optimization to avoid deeper querying/defaults when global variable does not exist
                setGlobalVariable(varName, 'None');
            }
        }
    }
    onActiveOutfitChanged() {
        this.reconcileSyncedSlots();
        this.updateMacros();
    }
    reconcileSyncedSlots() {
        const view = this.getOutfitView();
        let changed = 0;
        for (const slot of view.slots) {
            if (slot.type !== 'text')
                continue;
            if (!slot.synced)
                continue;
            const resolved = view.resolveSlot(slot.id);
            if (!resolved.resolved)
                continue;
            if (resolved.type !== 'text')
                continue;
            if (resolved.value === slot.value)
                continue;
            view.setValue(slot.id, resolved.value);
            changed++;
        }
        if (changed > 0) {
            toastr.info(`Synced ${changed} outfit slot${plural(changed)}.`);
            this.saveSettings();
        }
    }
    deleteOutfitSlot(slotId) {
        const view = this.getOutfitView();
        if (!view.hasSlotId(slotId))
            return false;
        deleteGlobalVariable(this.getVarName(slotId));
        view.deleteSlot(slotId);
        this.updateMacros();
        return true;
    }
    setSlotValue(slotId, value) {
        const view = this.getOutfitView();
        const slot = view.getSlotById(slotId);
        if (slot === undefined)
            return;
        view.setValue(slot.id, value);
        this.updateSlotContext(slotId);
    }
    /**
     * Should be followed with a settings save and rerender before returning control to the user
     */
    async setSlotSync(slotId, synced) {
        const view = this.getOutfitView();
        const slot = view.getSlotById(slotId);
        if (!slot)
            return;
        if (slot.type !== 'text') {
            return;
        }
        if (!synced) {
            view.manipulate().setSync(slotId, false);
            return;
        }
        const before = view.resolveSlot(slotId);
        if (!before.resolved || before.type !== 'text') {
            return;
        }
        const step = SlotPresetsApi.beginSaveSlotAsPresetAuto({
            slot: before
        });
        if (!step.oldPreset) {
            step.save();
        }
        else if (step.oldPreset.value !== before.value) {
            const choice = await promptOptions('This image already has a different synced preset. What should happen?', ['load-preset', 'use-current'], option => ({
                'load-preset': `Load preset: ${step.oldPreset.value}`,
                'use-current': `Replace preset with:\n${before.value}`
            }[option]));
            switch (choice) {
                case null:
                    return;
                case 'load-preset':
                    this.loadSlotPreset(slotId, step.oldPreset);
                    break;
                case 'use-current':
                    step.save();
                    break;
                default: assertNever(choice);
            }
        }
        view.manipulate().setSync(slotId, true);
        const after = view.resolveSlot(slotId);
        if (after.resolved &&
            after.type === 'text' &&
            before.value !== after.value) {
            view.setValue(slotId, after.value);
            this.updateSlotContext(slotId);
        }
    }
    /**
     * Updates summaries and global variables tied to slot id
     */
    updateSlotContext(slotId, { debounceMacros = false, skipMacros = false } = {}) {
        const view = this.getOutfitView();
        const slot = view.resolveSlot(slotId);
        if (!slot.resolved)
            return;
        const varName = this.getVarName(slot.id);
        const prompt = this.formatSlotSummary(slot.raw);
        setGlobalVariable(varName, prompt);
        if (skipMacros)
            return;
        if (debounceMacros) {
            this.updateMacrosDebounced();
        }
        else {
            this.updateMacros();
        }
    }
    recontextualize(filter = () => true) {
        for (const slot of this.getOutfitView().slots) {
            if (!filter(slot))
                continue;
            this.updateSlotContext(slot.id, {
                skipMacros: true
            });
        }
        this.updateMacros();
    }
    getSlots() {
        return this.getOutfitView().getSlotIds();
    }
    getValues() {
        return this.getOutfitView().values;
    }
    getOutfitView() {
        return this.getOutfitCollection().getOrCreateCurrentOutfit();
    }
    renameSlot(oldSlotId, newSlotId) {
        const view = this.getOutfitView();
        const oldSlot = view.getSlotById(oldSlotId);
        if (!oldSlot)
            return 'slot-not-found';
        if (view.getSlotById(newSlotId))
            return 'slot-already-exists';
        deleteGlobalVariable(this.getVarName(oldSlotId));
        view.renameSlot(oldSlotId, newSlotId);
        this.passCharacterNote(oldSlotId, newSlotId);
        this.passChatNote(oldSlotId, newSlotId);
        this.updateSlotContext(newSlotId);
        return 'slot-renamed';
    }
    passCharacterNote(oldSlotId, newSlotId) {
        const character = getCurrentCharacterKey();
        if (!character)
            return;
        this.getOutfitCollection().moveSlotCharacterNotes(character, oldSlotId, newSlotId);
    }
    passChatNote(oldSlotId, newSlotId) {
        const character = getCurrentCharacterKey();
        if (!character)
            return;
        const note = ChatOutfitStorage.getNote(character, oldSlotId);
        if (note === null)
            return;
        ChatOutfitStorage.deleteNote(character, oldSlotId);
        ChatOutfitStorage.setNote(character, newSlotId, note);
    }
    loadSlotPreset(slotId, preset) {
        if (SlotPresetsApi.hasImage(preset)) {
            this.setSlotImageFromSlotPreset(slotId, preset);
        }
        this.updateSlotValue(slotId, preset.value);
    }
    setSlotImageFromSlotPreset(slotId, preset) {
        const attachImageResult = this.outfit.attachImage(slotId, preset.key, preset.image.key);
        switch (attachImageResult) {
            case 'slot-not-found':
            case 'blob-does-not-exist':
                throw new Error();
            case 'attached-image':
                break;
            default: assertNever(attachImageResult);
        }
        const resizeImageResult = this.outfit.resizeImage(slotId, preset.key, preset.image.width, preset.image.height);
        switch (resizeImageResult) {
            case 'slot-not-found':
            case 'tag-does-not-exist':
                throw new Error();
            case 'noop':
            case 'resized':
                break;
            default: assertNever(resizeImageResult);
        }
        const setActiveImageResult = this.outfit.setActiveImage(slotId, preset.key);
        switch (setActiveImageResult) {
            case 'slot-not-found':
            case 'image-does-not-exist':
                throw new Error();
            case 'image-already-active':
            case 'set-active-image':
                break;
            default: assertNever(setActiveImageResult);
        }
        return true;
    }
}
