import { toKebabCase } from "../util/StringHelper.js";
const { macros } = SillyTavern.getContext();
const { registry: MacroRegistry, category: MacroCategory } = macros;
export class MacroManager {
    constructor(owner, suffix, domain) {
        this.owner = owner;
        this.suffix = suffix;
        this.domain = domain;
        this.registry = new Map();
    }
    /**
     * Clears macros if successful
     */
    setDomain(domain) {
        const norm = toKebabCase(domain);
        if (norm === this.domain) {
            return false;
        }
        this.clear();
        this.domain = norm;
        return true;
    }
    /**
     * Generates the fully qualified macro key for the specified kind.
     *
     * The key combines the owner, domain, optional kind, and suffix.
     * The wildcard kind ('*') omits the kind segment.
     *
     * @example asKey('*') => '<owner>_<domain>_<suffix>'
     * @example asKey('head') => '<owner>_<domain>_head_<suffix>'
     */
    toMacroKey(kind) {
        const rest = kind === '*'
            ? this.suffix
            : kind + '_' + this.suffix;
        return this.owner + `_${this.domain}_` + rest;
    }
    set(kind, value) {
        const key = this.toMacroKey(kind);
        if (this.registry.get(kind) === value) {
            return;
        }
        MacroRegistry.unregisterMacro(key);
        this.registry.set(kind, value);
        MacroRegistry.registerMacro(key, {
            category: MacroCategory.CHARACTER,
            description: 'Returns the summary for this section of the outfit',
            returns: 'This section\'s summary of the character\'s outfit',
            returnType: 'string',
            handler: () => value
        });
    }
    clear() {
        for (const kind of this.registry.keys()) {
            MacroRegistry.unregisterMacro(this.toMacroKey(kind));
        }
        this.registry.clear();
    }
    /**
     * Retrieves the locally stored macro value for the specified kind
     *
     * @returns The registered value, or undefined if the kind is not registered
     */
    get(kind) {
        return this.registry.get(kind);
    }
}
