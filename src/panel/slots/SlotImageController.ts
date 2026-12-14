import { OutfitImage } from "../../data/model/Images.js";
import { ImageRef } from "../../data/model/Outfit.js";
import { OutfitImageState } from "../../data/model/OutfitImageState.js";
import { OutfitTracker } from "../../data/tracker.js";
import { OutfitGalleryView } from "../../data/view/OutfitGalleryView.js";
import { assertNever } from "../../shared.js";
import { PanelType } from "../../types/maps.js";
import { ImageOwner } from "../../ui/components/image/ImageOwner.js";
import { ImageLightbox } from "../../ui/components/ImageLightbox.js";
import { promptImageResize } from "../../ui/components/ResizeImageModal.js";
import { multiConfirm, popupConfirm } from "../../util/adapter/popup-adapter.js";
import { addDoubleTapListener } from "../../util/element/click-actions.js";
import { applyImageSizing, createElement } from "../../util/ElementHelper.js";
import { EventBus, Listener } from "../../util/EventBus.js";
import { promptImageUpload, resizeImage } from "../../util/image-utils.js";
import { OutfitPanelContext } from "../base/OutfitPanelContext.js";
import { OutfitPanel } from "../OutfitPanel.js";
import { showImagePicker } from "./prompt-images.js";


interface ImageContext {
	imgEl: HTMLImageElement;
	imgBlob: ImageRef;
	imgRecord: OutfitImage;
	imgTag: string;
};

type CreateImageFailReason =
	| 'no-image-state'
	| 'image-hidden'
	| 'image-missing-blob';

type CreateImageResult =
	| {
		ok: true;
		value: ImageContext;
	}
	| {
		ok: false;
		reason: CreateImageFailReason;
	};

type RenderImageBundle =
	| {
		imgEl: null;
		appendControls?: undefined;
		singleTap?: (e: PointerEvent) => void;
		noDoubleTap?: true;
		state: Exclude<ImageState, 'shown'>;
	}
	| {
		imgEl: HTMLImageElement;
		singleTap: (e: PointerEvent) => void;
		appendControls: (container: HTMLElement) => void;
		noDoubleTap?: never;
		state: Extract<ImageState, 'shown'>;
	};

export class ImageElementFactory extends OutfitPanelContext {

	public constructor(
		panel: OutfitPanel<PanelType>,
		private boundaryWidth: number
	) {
		super(panel);
	}

	public build(owner: ImageOwner): ImageElement {
		return new ImageElement(this.boundaryWidth, owner, {
			onChange: () => this.panel.saveAndRender(),
			onSave: () => this.outfitManager.saveSettings(),
			onResizeComplete: () => this.panel.renderTabsAndActiveContent(),
			onDeleteBlob: key => { void OutfitTracker.viewGallery().tryDeleteImage(key); }
		});
	}
}

export type ImageState = 'shown' | 'hidden' | 'empty' | 'error';

export interface ImageElementActions {
	onChange: () => void;
	onSave: () => void;
	onResizeComplete: () => void;
	onDeleteBlob?: (key: string) => void;
}

export class ImageElement {

	public readonly imgWrapper: HTMLDivElement;
	private readonly imageContext: OutfitImageState | null;
	private readonly _state: ImageState;

	private readonly doubleTapBus = new EventBus<() => void>();

	/**
	 * Shows a lightbox if the image is visible
	 */
	private singleTap: ((e: PointerEvent) => void) | undefined;
	private doubleTap: (() => void) | undefined;

	public readonly appendControlsTo?: ((parent: HTMLElement) => void) | undefined;

	public constructor(
		private boundaryWidth: number,
		private owner: ImageOwner,
		private actions: ImageElementActions
	) {
		this.imgWrapper = createElement('div', 'slot-image-wrapper');
		this.imageContext = this.owner.getActiveImageState();

		const { singleTap, appendControls, state } = this.renderImageContent(this.imageContext);
		this._state = state;

		if (singleTap) {
			this.imgWrapper.addEventListener('click', singleTap);
			this.singleTap = singleTap;
		}

		this.appendControlsTo = appendControls;
	}

	public appendTo(parent: HTMLElement): this {
		parent.append(this.imgWrapper);

		// give parent context on image scaling when appending
		if (this.imageContext !== null) {
			const { scale } = this.applyImageSizing(this.imageContext.image, this.imageContext.ref);
			parent.style.setProperty('--image-scale', scale);
		}
		return this;
	}

	public onDoubleTap(listener: () => void): this {
		this.doubleTapBus.add(listener);
		this.ensureDoubleTap();

		return this;
	}




	private ensureDoubleTap(): void {
		if (this.doubleTap) return;

		if (this.singleTap) {
			this.imgWrapper.removeEventListener('click', this.singleTap);
		}

		this.doubleTap = addDoubleTapListener(
			this.imgWrapper,
			() => this.doubleTapBus.emit(),
			300,
			this.singleTap
		);
	}

	/**
	 * Updates the container's css classes based on how tall and wide the image is within the container
	 * @throws if there's no shown image to observe
	 */
	// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
	public trackResizeChanges(flexParent: HTMLElement) {
		if (this._state !== 'shown') {
			throw new Error('No shown image to observe');
		}

		const resizeBus = new EventBus<(event: {
			imageRect: DOMRect,
			containerRect: DOMRect;
			imageWide: boolean;
			imageShort: boolean;
		}) => void>();

		const updateLayout = (): void => {
			const imageRect = this.imgWrapper.getBoundingClientRect();
			const containerRect = flexParent.getBoundingClientRect();

			const widthRatio = imageRect.width / containerRect.width;
			const heightRatio = imageRect.height / (containerRect.height);

			const imageWide = widthRatio > 0.4;
			const imageShort = heightRatio < 0.8;

			flexParent.classList.toggle('--image-wider', imageWide);
			flexParent.classList.toggle('--value-taller', imageShort);

			resizeBus.emit({ imageRect, containerRect, imageWide, imageShort });
		};

		const observer = new ResizeObserver(() => {
			updateLayout();
		});

		observer.observe(this.imgWrapper);
		observer.observe(flexParent);

		return {
			disconnect: () => observer.disconnect(),
			onResize: (listener: Listener<typeof resizeBus>) => resizeBus.add(listener),
			update: () => updateLayout()
		};
	}

	private get imagesView(): OutfitGalleryView {
		return OutfitTracker.viewGallery();
	}

	public get state(): ImageState {
		return this._state;
	}

	private renderImageContent(imageState: OutfitImageState | null): RenderImageBundle {
		const result = this.createImage(imageState);
		if (!result.ok) {
			switch (result.reason) {
				case 'no-image-state':
					this.imgWrapper.classList.add('--empty');
					this.imgWrapper.textContent = 'Add Image';
					return {
						imgEl: null,
						noDoubleTap: true,
						singleTap: () => this.changeImage(),
						state: 'empty'
					};

				case 'image-missing-blob':
					this.imgWrapper.classList.add('--error');
					this.imgWrapper.textContent = 'Image Lost';
					return {
						imgEl: null,
						singleTap: () => this.changeImage(),
						state: 'error'
					};

				case 'image-hidden':
					this.imgWrapper.classList.add('--hidden');
					this.imgWrapper.textContent = 'Show Image';
					return {
						imgEl: null,
						singleTap: () => this.toggleImage(),
						state: 'hidden'
					};

				default: assertNever(result.reason);
			}
		}

		const { imgEl, imgBlob, imgTag, imgRecord } = result.value;
		this.imgWrapper.append(imgEl);
		// const resizeHandle = this.createResizeHandle(imgBlob, imgRecord);
		// this.imgWrapper.append(resizeHandle);

		const deleteBtn = this.createDeleteBtn();
		const toggleBtn = this.createToggleBtn();
		const resizeBtn = this.createResizeBtn(imgRecord);

		return {
			imgEl,
			singleTap: () => ImageLightbox.show(imgBlob, imgTag),
			appendControls: (c: HTMLElement) => c.append(deleteBtn, toggleBtn, resizeBtn),
			state: 'shown'
		};
	}

	private createToggleBtn(): HTMLButtonElement {
		const btn = createElement('button', 'slot-button');
		btn.textContent = 'Hide Image';

		btn.addEventListener('click', () => this.toggleImage());

		return btn;
	}

	private createDeleteBtn(): HTMLButtonElement {
		const btn = createElement('button', 'slot-button'); // lazy with css
		btn.textContent = 'Delete Image';

		btn.addEventListener('click', () => this.deleteImage());

		return btn;
	}

	private createResizeBtn(imgRecord: OutfitImage): HTMLButtonElement {
		const btn = createElement('button', 'slot-button');
		btn.textContent = 'Resize Image';

		btn.addEventListener('click', () => promptImageResize({
			owner: this.owner,
			imgWrapper: this.imgWrapper,
			userWidth: imgRecord.width,
			userHeight: imgRecord.height,
			saveImageResize: (width: number, height: number) => this.saveImageResize(width, height),
			completeResize: () => this.actions.onResizeComplete()
		}));

		return btn;
	}



	private async saveImageResize(width: number, height: number): Promise<void> {
		const tag = this.owner.activeImageTag;
		if (!tag) return;

		this.owner.resizeImage(tag, width, height);
		this.actions.onSave();
	}

	private createImage(imageState: OutfitImageState | null): CreateImageResult {
		if (this.owner.isActiveImageBlobMissing()) {
			return { ok: false, reason: 'image-missing-blob' };
		}

		if (imageState === null) {
			return { ok: false, reason: 'no-image-state' };
		}

		const { tag, image, ref: blob } = imageState;
		if (image.hidden) {
			this.imgWrapper.classList.add('--hidden');
			return { ok: false, reason: 'image-hidden' };
		}


		const imgEl = createElement('img', 'slot-image');

		imgEl.src = blob.url;

		this.applyImageSizing(image, blob);

		imgEl.addEventListener('error', () => {
			this.imgWrapper.classList.add('--error');
		});

		const value: ImageContext = {
			imgEl,
			imgBlob: blob,
			imgRecord: image,
			imgTag: tag
		};
		return { ok: true, value };
	}

	private createResizeHandle(
		blob: ImageRef,
		image: OutfitImage
	): HTMLDivElement {
		const handle = createElement(
			'div',
			'outfit-slot-image-resize-handle'
		);

		handle.addEventListener('click', (e) => {
			e.stopPropagation();
		});

		handle.addEventListener('pointerdown', (e) => {
			e.preventDefault();
			handle.setPointerCapture(e.pointerId);

			const startRect = this.imgWrapper.getBoundingClientRect();

			const startX = e.clientX;

			const width = startRect.width;

			const aspectRatio = blob.width / blob.height;

			const startRenderedWidth = startRect.width;
			const startPreferredWidth = image.width;
			const originalAspectRatio =
				blob.width / blob.height;

			let preferredWidth = startPreferredWidth;

			const onMove = (
				moveEvent: PointerEvent
			): void => {
				const dx =
					moveEvent.clientX - startX;

				const renderedWidth = Math.max(
					96,
					startRenderedWidth + dx
				);

				const resizeScale =
					renderedWidth / startRenderedWidth;

				preferredWidth =
					startPreferredWidth * resizeScale;

				applyImageSizing(this.imgWrapper, {
					originalWidth: blob.width,
					originalHeight: blob.height,
					preferredWidth,
					maxWidth: this.boundaryWidth
				});
			};

			const onUp = (): void => {
				const height =
					width / aspectRatio;

				void this.saveImageResize(
					width,
					height
				);

				handle.releasePointerCapture(
					e.pointerId
				);

				window.removeEventListener(
					'pointermove',
					onMove
				);

				window.removeEventListener(
					'pointerup',
					onUp
				);
			};

			window.addEventListener(
				'pointermove',
				onMove
			);

			window.addEventListener(
				'pointerup',
				onUp
			);
		});

		return handle;
	}

	private applyImageSizing(image: OutfitImage, blob: ImageRef): { scale: string; } {
		return applyImageSizing(this.imgWrapper, {
			originalWidth: blob.width,
			originalHeight: blob.height,
			preferredWidth: image.width,
			maxWidth: this.boundaryWidth
		});
	}

	// add a new image or change to a pre-existing image
	// image tag must be kebab-case with no special characters
	// can be cancelled
	public async changeImage(): Promise<void> {
		const uploading = await popupConfirm('Will you be uploading a new image or choosing a stored image?', {
			okText: 'Upload',
			cancelText: 'Choose'
		});

		if (uploading) {
			await this.uploadImage();
		}
		else {
			await this.chooseImage();
		}
	}

	private async uploadImage(): Promise<void> {
		const file = await promptImageUpload();
		if (!file) return;

		const rawTag = prompt('Enter image tag (kebab-case only):');
		if (!rawTag) return;

		const tag = this.toKebabCase(rawTag);

		if (!tag) {
			toastr.error('Invalid tag format');
			return;
		}

		if (this.owner.hasImageState(tag)) {
			const overwrite = await multiConfirm('Tag already used. Overwrite?');
			if (!overwrite) return;
		}

		const { base64, height, width } = await resizeImage(file, 2048);
		const key = await this.imagesView.addImage(base64, width, height);

		if (this.owner.attachImage(tag, key) !== 'attached-image') {
			toastr.error('Failed to add image.');
			return;
		}

		this.owner.setActiveImage(tag);
		this.actions.onChange();
	}

	private async chooseImage(): Promise<void> {
		const imageStates = this.owner.getImageStates();

		const tag = await this.promptImages(imageStates);
		if (tag === null) {
			this.actions.onChange();
			return;
		}

		this.owner.setActiveImage(tag);

		this.actions.onChange();
	}

	private async promptImages(imageStates: OutfitImageState[]): Promise<string | null> {
		return showImagePicker({
			imageStates,
			onDelete: async (tag) => {
				this.owner.deleteImage(tag);
				this.actions.onSave();
			}
		});
	}

	private toKebabCase(input: string): string | null {
		const cleaned = input
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9\s-]/g, '')
			.replace(/\s+/g, '-');

		return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(cleaned)
			? cleaned
			: null;
	}

	private toggleImage(): void {
		const imageState = this.owner.getActiveImageState();
		if (imageState === null) {
			return;
		}

		this.owner.toggleImage(
			imageState.tag,
			!imageState.image.hidden
		);

		this.actions.onChange();
	}

	// delete active image, setting active image key to null
	// requires double confirmation
	private async deleteImage(): Promise<void> {
		const key = this.owner.activeImageTag;

		if (!key) return;

		const confirm1 = await popupConfirm('Delete this image?');
		if (!confirm1) return;

		const confirm2 = await popupConfirm('This cannot be undone. Confirm?');
		if (!confirm2) return;

		const result = this.owner.deleteImage(key);

		if (result.status === 'deleted-image') {
			this.actions.onDeleteBlob?.(result.blobKey);
		}
		else {
			toastr.error('Failed to delete image.');
			return;
		}

		toastr.success('Image deleted');

		this.actions.onChange();
	}
}