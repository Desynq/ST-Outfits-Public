import { OutfitImageState } from "../../../data/model/OutfitImageState.js";
export class TraitImageOwner {
    constructor(traitId, resolveTrait, resolveImage) {
        this.traitId = traitId;
        this.resolveTrait = resolveTrait;
        this.resolveImage = resolveImage;
    }
    get trait() {
        const trait = this.resolveTrait(this.traitId);
        if (!trait) {
            throw new Error(`Trait "${this.traitId}" no longer exists.`);
        }
        return trait;
    }
    get activeImageTag() {
        return this.trait.activeImageTag;
    }
    getImageState(tag) {
        if (!this.hasImageState(tag))
            return null;
        const image = this.trait.images[tag];
        const ref = this.resolveImage(image.key);
        return ref ? new OutfitImageState(tag, image, ref) : null;
    }
    getActiveImageState() {
        const tag = this.activeImageTag;
        return tag === null ? null : this.getImageState(tag);
    }
    getImageStates() {
        return Object.keys(this.trait.images)
            .map(tag => this.getImageState(tag))
            .filter((state) => state !== null);
    }
    hasImageState(tag) {
        return Object.prototype.hasOwnProperty.call(this.trait.images, tag);
    }
    isActiveImageBlobMissing() {
        const tag = this.activeImageTag;
        if (tag === null || !this.hasImageState(tag))
            return false;
        return !this.resolveImage(this.trait.images[tag].key);
    }
    attachImage(tag, blobKey) {
        const ref = this.resolveImage(blobKey);
        if (!ref)
            return 'blob-does-not-exist';
        this.trait.images[tag] = {
            key: blobKey,
            width: ref.width,
            height: ref.height,
            hidden: false
        };
        return 'attached-image';
    }
    setActiveImage(tag) {
        if (this.hasImageState(tag)) {
            this.trait.activeImageTag = tag;
        }
    }
    toggleImage(tag, hidden) {
        if (!this.hasImageState(tag))
            return;
        this.trait.images[tag].hidden = hidden;
    }
    resizeImage(tag, width, height) {
        if (!this.hasImageState(tag))
            return;
        const image = this.trait.images[tag];
        image.width = width;
        image.height = height;
    }
    deleteImage(tag) {
        if (!this.hasImageState(tag))
            return { status: 'image-does-not-exist' };
        const trait = this.trait;
        const blobKey = trait.images[tag].key;
        delete trait.images[tag];
        if (trait.activeImageTag === tag) {
            trait.activeImageTag = null;
        }
        return { status: 'deleted-image', blobKey };
    }
}
