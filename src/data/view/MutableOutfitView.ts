import { ContextSlot, SlotKind, TraitAssignment } from "../model/Outfit.js";
import { AddSlotResult, AttachImageResult, DeleteImageResponse, ISlotManipulator, MoveSlotResult, MoveToKindResult, RenameKindResult, RenameSlotResult, ResizeImageResult, SetActiveImageResult, ToggleImageResult } from "./MutableSlotView.js";
import { OutfitView } from "./OutfitView.js";

export class MutableOutfitView extends OutfitView {

	public manipulate(): ISlotManipulator {
		return this.slotView as ISlotManipulator;
	}

	public setValue(slotId: string, value: string): boolean {
		return this.slotView.setValue(slotId, value);
	}

	public setTraits(
		slotId: string,
		traits: readonly TraitAssignment[]
	): boolean {
		return this.slotView.setTraits(slotId, traits);
	}



	public toggleSlot(slotId: string): boolean {
		const slot = this.getSlotById(slotId);
		if (!slot) return false;

		this.slotView.setEnabled(slot.id, !slot.enabled);
		return true;
	}

	public setEquipped(slotId: string, equipped: boolean): boolean {
		return this.slotView.setEquipped(slotId, equipped);
	}

	public shiftSlotByIndex(sourceIndex: number, targetIndex: number): MoveSlotResult {
		return this.slotView.moveIndex(sourceIndex, targetIndex);
	}

	public addSlot(id: string, kind: SlotKind, type?: ContextSlot['type']): AddSlotResult {
		return this.slotView.addSlot(id, kind, type);
	}

	public deleteSlot(slotId: string): boolean {
		return this.slotView.deleteSlot(slotId);
	}

	public renameSlot(slotId: string, newSlotId: string): RenameSlotResult {
		return this.slotView.renameSlot(slotId, newSlotId);
	}



	public sortByKind(kindOrder?: readonly SlotKind[]): void {
		this.slotView.sortByKind(kindOrder);
	}

	public renameKind(kind: SlotKind, newKind: SlotKind): RenameKindResult {
		return this.slotView.renameKind(kind, newKind);
	}

	public moveToKind(id: string, kind: SlotKind): MoveToKindResult {
		return this.slotView.moveToKind(id, kind);
	}



	// Kind Group
	public setKindEnabled(kind: SlotKind, enabled: boolean): void {
		const group = this.groups[kind] ??= { enabled: true };
		group.enabled = enabled;
	}

	public toggleKind(kind: SlotKind): void {
		this.setKindEnabled(kind, !this.isKindEnabled(kind));
	}




	public attachImage(id: string, tag: string, blobKey: string): AttachImageResult {
		return this.slotView.attachImage(id, tag, blobKey);
	}

	public deleteImage(id: string, tag: string): DeleteImageResponse {
		return this.slotView.deleteImage(id, tag);
	}

	public setActiveImage(id: string, tag: string): SetActiveImageResult {
		return this.slotView.setActiveImage(id, tag);
	}

	public toggleImage(id: string, tag: string, hidden: boolean): ToggleImageResult {
		return this.slotView.toggleImage(id, tag, hidden);
	}

	public resizeImage(id: string, tag: string, width: number, height: number): ResizeImageResult {
		return this.slotView.resizeImage(id, tag, width, height);
	}
}
