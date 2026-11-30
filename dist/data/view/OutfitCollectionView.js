import { ChatOutfitStorage } from "../../api/chat-metadata.js";
import { DEFAULT_SLOTS } from "../../Constants.js";
import { pruneProperty } from "../../util/object-helper.js";
import { normalizeOutfitCollection } from "../normalize.js";
import { MutableOutfitView } from "./MutableOutfitView.js";
import { OutfitSnapshotsView } from "./OutfitSnapshotsView.js";
import { OutfitView } from "./OutfitView.js";
export class OutfitCollectionView {
    constructor() { }
    withCollection(fn) {
        const collection = this.getOrCreateCollection();
        return fn(collection);
    }
    getOrCreateCurrentOutfit() {
        const c = this.getOrCreateCollection(); // instantiate current outfit
        c.current_outfit ??= this.createDefaultOutfit(); // add default slots
        return new MutableOutfitView('auto', c.current_outfit);
    }
    getCurrentOutfit() {
        if (!this.hasCollection())
            return null;
        const c = this.getOrCreateCollection();
        return new MutableOutfitView('auto', c.current_outfit);
    }
    clearCurrentOutfit() {
        const c = this.getOrCreateCollection();
        c.current_outfit = {
            slots: [],
            groups: {}
        };
    }
    createDefaultOutfit() {
        const slots = [...DEFAULT_SLOTS];
        const groups = {};
        for (const slot of slots) {
            groups[slot.kind] ??= { enabled: true };
        }
        return { slots, groups };
    }
    areDisabledSlotsHidden() {
        return this.withCollection(c => c.hideDisabled);
    }
    hideDisabledSlots(hide) {
        this.withCollection(c => c.hideDisabled = hide);
    }
    areEmptySlotsHidden() {
        return this.withCollection(c => c.hideEmpty);
    }
    hideEmptySlots(hide) {
        this.withCollection(c => c.hideEmpty = hide);
    }
    getCharacterNoteText(character, slotId, type) {
        if (!character)
            return undefined;
        return this.withCollection(c => c.character_notes[character]?.[slotId]?.[type]?.text);
    }
    getSlotCharacterNotes(character, slotId) {
        if (!character)
            return undefined;
        return this.withCollection(c => c.character_notes[character]?.[slotId]);
    }
    setCharacterNote(character, slotId, value, type) {
        this.withCollection(c => {
            if (value === '') {
                this.deleteCharacterNote(character, slotId, type);
                return;
            }
            const notes = (c.character_notes[character] ??= {});
            const slotNotes = (notes[slotId] ??= {});
            slotNotes[type] = { text: value };
        });
    }
    deleteCharacterNote(character, slotId, type) {
        this.withCollection(c => {
            const notes = c.character_notes[character];
            if (!notes)
                return;
            const slotNotes = notes[slotId];
            if (!slotNotes)
                return;
            delete slotNotes[type];
            pruneProperty(notes, slotId);
            pruneProperty(c.character_notes, character);
        });
    }
    moveSlotCharacterNotes(character, oldSlotId, newSlotId) {
        if (oldSlotId === newSlotId)
            return;
        this.withCollection(c => {
            const notes = c.character_notes[character];
            if (!notes?.[oldSlotId])
                return;
            notes[newSlotId] = notes[oldSlotId];
            delete notes[oldSlotId];
        });
    }
    getSnapshotView() {
        const c = this.getOrCreateCollection();
        return new OutfitSnapshotsView(c.snapshots);
    }
}
export class UserOutfitCollectionView extends OutfitCollectionView {
    constructor(collection) {
        super();
        this.collection = collection;
    }
    getOrCreateCollection() {
        return this.collection;
    }
    hasCollection() {
        return true;
    }
    getOutfitNames() {
        return Object.keys(this.collection.saved_outfits);
    }
    getSavedOutfit(outfitName) {
        const outfit = this.collection.saved_outfits[outfitName];
        if (outfit === undefined)
            return undefined;
        return new OutfitView(outfitName, outfit);
    }
    saveOutfit(outfitName, outfit) {
        this.collection.saved_outfits[outfitName] = outfit;
    }
    loadOutfit(outfit) {
        this.collection.current_outfit = outfit;
    }
    deleteSavedOutfit(outfitName) {
        delete this.collection.saved_outfits[outfitName];
    }
}
export class CharacterOutfitCollectionView extends OutfitCollectionView {
    constructor(map, character) {
        super();
        this.map = map;
        this.character = character;
    }
    getOrCreateCollection() {
        const existing = this.getOutfitCollection();
        if (existing)
            return existing;
        const created = normalizeOutfitCollection({});
        this.map[this.character] = created;
        return created;
    }
    hasCollection() {
        return this.map[this.character] !== undefined;
    }
    getOutfitCollection() {
        return this.map[this.character];
    }
    getSavedOutfitNames() {
        const collection = this.getOutfitCollection();
        if (collection === undefined)
            return [];
        return Object.keys(collection.saved_outfits);
    }
    getSavedOutfit(outfitName) {
        if (!this.hasCollection())
            return undefined;
        const collection = this.getOrCreateCollection();
        const outfit = collection.saved_outfits[outfitName];
        if (outfit === undefined)
            return undefined;
        return new OutfitView(outfitName, outfit);
    }
    saveOutfit(outfitName, outfit) {
        this.getOrCreateCollection().saved_outfits[outfitName] = outfit;
    }
    deleteSavedOutfit(outfitName) {
        const outfits = this.getOutfitCollection();
        if (outfits === undefined)
            return;
        delete outfits.saved_outfits[outfitName];
    }
    loadOutfit(outfit) {
        this.getOrCreateCollection().current_outfit = outfit;
    }
    clear() {
        delete this.map[this.character];
    }
    loadCurrentOutfitFromChat() {
        const c = this.getOrCreateCollection();
        c.current_outfit ??= this.createDefaultOutfit();
        ChatOutfitStorage.loadOutfitInto(c.current_outfit, this.character);
    }
    saveCurrentOutfitToChat() {
        const c = this.getOrCreateCollection();
        ChatOutfitStorage.saveOutfitToChat(c.current_outfit, this.character);
    }
}
