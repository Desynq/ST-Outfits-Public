import { isRecord } from "../../util/narrowing.js";
export function normalizeTraitAssignments(value) {
    if (!Array.isArray(value))
        return [];
    const result = [];
    const seen = new Set();
    for (const entry of value) {
        if (!isRecord(entry))
            continue;
        const traitId = entry.traitId;
        if (typeof traitId !== 'string' || !traitId.trim()) {
            continue;
        }
        if (seen.has(traitId))
            continue;
        seen.add(traitId);
        result.push({
            traitId,
            addendum: typeof entry.addendum === 'string' ? entry.addendum : null,
            contextualizeInline: entry.contextualizeInline === true
        });
    }
    return result;
}
export function normalizeTraits(holder) {
    const registry = holder.traits;
    const source = isRecord(registry) && isRecord(registry.definitions)
        ? registry.definitions
        : {};
    const definitions = {};
    for (const [key, value] of Object.entries(source)) {
        if (!isRecord(value))
            continue;
        const id = key.trim();
        if (!id)
            continue;
        const name = typeof value.name === 'string'
            ? value.name.trim() || 'Trait'
            : 'Trait';
        const group = typeof value.group === 'string'
            ? value.group.trim()
            : '';
        const description = typeof value.description === 'string'
            ? value.description.trim()
            : '';
        const contextInline = value.contextInline === true;
        const icon = normalizeTraitVisual(value.icon);
        definitions[id] = {
            id,
            name,
            group,
            description,
            contextInline,
            icon,
            ...normalizeTraitImages(value)
        };
    }
    holder.traits = { definitions };
}
function normalizeTraitVisual(icon) {
    if (!isRecord(icon))
        return null;
    switch (icon.type) {
        case 'font-awesome': {
            if (typeof icon.className !== 'string' || !icon.className.trim()) {
                return null;
            }
            return {
                type: 'font-awesome',
                className: icon.className.trim(),
                color: typeof icon.color === 'string'
                    ? icon.color.trim() || null
                    : null
            };
        }
        case 'image': {
            const image = normalizeTraitImage(icon.image);
            return image ? { type: 'image', image } : null;
        }
        default:
            return null;
    }
}
function normalizeTraitImage(value) {
    if (!isRecord(value))
        return null;
    const { key, width, height } = value;
    if (typeof key !== 'string' || !key.trim() ||
        typeof width !== 'number' || !Number.isFinite(width) || width <= 0 ||
        typeof height !== 'number' || !Number.isFinite(height) || height <= 0)
        return null;
    return { key, width, height, hidden: value.hidden === true };
}
export function normalizeTraitImages(value) {
    const entries = [];
    if (isRecord(value) && isRecord(value.images)) {
        for (const [tag, raw] of Object.entries(value.images)) {
            if (!tag.trim())
                continue;
            const image = normalizeTraitImage(raw);
            if (image)
                entries.push([tag, image]);
        }
    }
    const images = Object.fromEntries(entries);
    const active = isRecord(value) ? value.activeImageTag : null;
    const activeImageTag = typeof active === 'string'
        && Object.prototype.hasOwnProperty.call(images, active)
        ? active : null;
    return { images, activeImageTag };
}
