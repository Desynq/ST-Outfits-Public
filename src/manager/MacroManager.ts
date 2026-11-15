import { substituteParams } from "../util/adapter/script-adapter.js";
import { toKebabCase } from "../util/StringHelper.js";

const { macros } = SillyTavern.getContext();
const { registry: MacroRegistry, category: MacroCategory } = macros;


export type OutfitOwner = 'user' | 'char' | (string & {});
export type KindScope = '*' | (string & {});

export class MacroManager {

	private registry: Map<KindScope, string> = new Map();

	public constructor(
		private readonly owner: OutfitOwner,
		private readonly suffix: string,
		private domain: string
	) { }

	/**
	 * Clears macros if successful
	 */
	public setDomain(domain: string): boolean {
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
	public toMacroKey(kind: KindScope): string {
		const rest = kind === '*'
			? this.suffix
			: kind + '_' + this.suffix;

		return this.owner + `_${this.domain}_` + rest;
	}

	public set(kind: KindScope, value: string): void {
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

	public clear(): void {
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
	public get(kind: KindScope): string | undefined {
		return this.registry.get(kind);
	}
}