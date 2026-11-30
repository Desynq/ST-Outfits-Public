import { isRecord } from "../../util/narrowing.js";
export function normalizeContextGroups(value, slots) {
    const raw = isRecord(value) ? value : {};
    const kinds = new Set(slots.map(slot => slot.kind));
    return Object.fromEntries(Array.from(kinds, kind => {
        const group = raw[kind];
        return [kind, {
                enabled: isRecord(group) && typeof group.enabled === 'boolean'
                    ? group.enabled
                    : true
            }];
    }));
}
