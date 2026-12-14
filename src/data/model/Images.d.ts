import { ImageRef } from "./Outfit.js";



export interface ImageRegistry {
	getImageBlob(key: string): Promise<ImageBlob | undefined>;
	getImageRef(key: string): ImageRef | undefined;
	addImage(base64: string, width: number, height: number): Promise<string>;
	tryDeleteImage(key: string): Promise<boolean>;
}



export interface ImageCollection {
	// list of images associated with the slot that can be quickly chosen when changing the active image
	images: Record<string, OutfitImage>;
	activeImageTag: string | null; // the image to display
}

export interface OutfitImage {
	key: string;
	width: number; // current rendered size
	height: number;
	hidden: boolean;
}