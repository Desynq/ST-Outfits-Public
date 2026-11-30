import { isRecord } from "../../util/narrowing.js";
import { ContextGroup, ContextSlot, SlotKind } from "../model/Outfit.js";

export function normalizeContextGroups(
	value: unknown,
	slots: readonly ContextSlot[]
): Partial<Record<SlotKind, ContextGroup>> {
	const raw = isRecord(value) ? value : {};
	const kinds = new Set(slots.map(slot => slot.kind));

	return Object.fromEntries(
		Array.from(kinds, kind => {
			const group = raw[kind];

			return [kind, {
				enabled: isRecord(group) && typeof group.enabled === 'boolean'
					? group.enabled
					: true
			}];
		})
	);
}