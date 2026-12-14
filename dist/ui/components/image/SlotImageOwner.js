export class SlotImageOwner {
    constructor(slot, outfitView) {
        this.slot = slot;
        this.outfitView = outfitView;
    }
    get activeImageTag() {
        return this.slot.activeImageTag;
    }
    getActiveImageState() {
        return this.slot.getActiveImageState();
    }
    getImageStates() {
        return this.slot.getImageStates();
    }
    hasImageState(tag) {
        return this.slot.hasImageState(tag);
    }
    isActiveImageBlobMissing() {
        return this.slot.isActiveImageBlobMissing();
    }
    attachImage(tag, blobKey) {
        return this.outfitView.attachImage(this.slot.id, tag, blobKey);
    }
    setActiveImage(tag) {
        this.outfitView.setActiveImage(this.slot.id, tag);
    }
    toggleImage(tag, hidden) {
        this.outfitView.toggleImage(this.slot.id, tag, hidden);
    }
    resizeImage(tag, width, height) {
        this.outfitView.resizeImage(this.slot.id, tag, width, height);
    }
    deleteImage(tag) {
        return this.outfitView.deleteImage(this.slot.id, tag);
    }
}
