import { OutfitImageState } from "../../../data/model/OutfitImageState.js";
import { ContextSlotState } from "../../../data/model/OutfitSnapshots.js";
import { MutableOutfitView } from "../../../data/view/MutableOutfitView.js";
import { AttachImageResult, DeleteImageResult } from "../../../data/view/MutableSlotView.js";
import { ImageOwner } from "./ImageOwner.js";

export class SlotImageOwner implements ImageOwner {
	public constructor(
		private slot: ContextSlotState,
		private outfitView: MutableOutfitView
	) { }

	public get activeImageTag(): string | null {
		return this.slot.activeImageTag;
	}

	public getActiveImageState(): OutfitImageState | null {
		return this.slot.getActiveImageState();
	}

	public getImageStates(): OutfitImageState[] {
		return this.slot.getImageStates();
	}

	public hasImageState(tag: string): boolean {
		return this.slot.hasImageState(tag);
	}

	public isActiveImageBlobMissing(): boolean {
		return this.slot.isActiveImageBlobMissing();
	}

	public attachImage(tag: string, blobKey: string): AttachImageResult {
		return this.outfitView.attachImage(this.slot.id, tag, blobKey);
	}

	public setActiveImage(tag: string): void {
		this.outfitView.setActiveImage(this.slot.id, tag);
	}

	public toggleImage(tag: string, hidden: boolean): void {
		this.outfitView.toggleImage(this.slot.id, tag, hidden);
	}

	public resizeImage(tag: string, width: number, height: number): void {
		this.outfitView.resizeImage(this.slot.id, tag, width, height);
	}

	public deleteImage(tag: string): DeleteImageResult {
		return this.outfitView.deleteImage(this.slot.id, tag);
	}
}