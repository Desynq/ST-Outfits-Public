import { OutfitImageState } from "../../../data/model/OutfitImageState.js";
import { AttachImageResult, DeleteImageResult } from "../../../data/view/MutableSlotView.js";

export interface ImageOwner {
	readonly activeImageTag: string | null;

	getActiveImageState(): OutfitImageState | null;
	getImageStates(): OutfitImageState[];
	hasImageState(tag: string): boolean;
	isActiveImageBlobMissing(): boolean;

	attachImage(tag: string, blobKey: string): AttachImageResult;
	setActiveImage(tag: string): void;
	toggleImage(tag: string, hidden: boolean): void;
	resizeImage(tag: string, width: number, height: number): void;
	deleteImage(tag: string): DeleteImageResult;
}