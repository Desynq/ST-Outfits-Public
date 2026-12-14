import type { ImageRef, TraitDefinition } from "../../../data/model/Outfit.js";
import { OutfitImageState } from "../../../data/model/OutfitImageState.js";
import type { AttachImageResult, DeleteImageResult } from "../../../data/view/MutableSlotView.js";
import type { ImageOwner } from "./ImageOwner.js";

export class TraitImageOwner implements ImageOwner {
	public constructor(
		private readonly traitId: string,
		private readonly resolveTrait: (id: string) => Pick<TraitDefinition, 'images' | 'activeImageTag'> | undefined,
		private readonly resolveImage: (key: string) => ImageRef | null | undefined
	) { }

	private get trait(): Pick<TraitDefinition, 'images' | 'activeImageTag'> {
		const trait = this.resolveTrait(this.traitId);
		if (!trait) {
			throw new Error(`Trait "${this.traitId}" no longer exists.`);
		}
		return trait;
	}

	public get activeImageTag(): string | null {
		return this.trait.activeImageTag;
	}

	private getImageState(tag: string): OutfitImageState | null {
		if (!this.hasImageState(tag)) return null;
		const image = this.trait.images[tag];
		const ref = this.resolveImage(image.key);
		return ref ? new OutfitImageState(tag, image, ref) : null;
	}

	public getActiveImageState(): OutfitImageState | null {
		const tag = this.activeImageTag;
		return tag === null ? null : this.getImageState(tag);
	}

	public getImageStates(): OutfitImageState[] {
		return Object.keys(this.trait.images)
			.map(tag => this.getImageState(tag))
			.filter((state): state is OutfitImageState => state !== null);
	}

	public hasImageState(tag: string): boolean {
		return Object.prototype.hasOwnProperty.call(this.trait.images, tag);
	}

	public isActiveImageBlobMissing(): boolean {
		const tag = this.activeImageTag;
		if (tag === null || !this.hasImageState(tag)) return false;
		return !this.resolveImage(this.trait.images[tag].key);
	}

	public attachImage(tag: string, blobKey: string): AttachImageResult {
		const ref = this.resolveImage(blobKey);
		if (!ref) return 'blob-does-not-exist';

		this.trait.images[tag] = {
			key: blobKey,
			width: ref.width,
			height: ref.height,
			hidden: false
		};

		return 'attached-image';
	}

	public setActiveImage(tag: string): void {
		if (this.hasImageState(tag)) {
			this.trait.activeImageTag = tag;
		}
	}

	public toggleImage(tag: string, hidden: boolean): void {
		if (!this.hasImageState(tag)) return;
		this.trait.images[tag].hidden = hidden;
	}

	public resizeImage(tag: string, width: number, height: number): void {
		if (!this.hasImageState(tag)) return;
		const image = this.trait.images[tag];
		image.width = width;
		image.height = height;
	}

	public deleteImage(tag: string): DeleteImageResult {
		if (!this.hasImageState(tag)) return { status: 'image-does-not-exist' };

		const trait = this.trait;
		const blobKey = trait.images[tag].key;
		delete trait.images[tag];

		if (trait.activeImageTag === tag) {
			trait.activeImageTag = null;
		}

		return { status: 'deleted-image', blobKey };
	}
}
