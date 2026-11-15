import { TraitManager } from "../../manager/TraitManager.js";
import { promptPreview } from "./prompt-preview.js";
export function promptTraitPreview() {
    promptPreview({
        title: 'What the AI Sees: Traits',
        sections: [{
                title: 'Trait Definitions',
                key: `{{${TraitManager.getSummaryKey('*')}}}`,
                content: TraitManager.getSummary('*') ?? 'None',
                collapsible: true
            }]
    });
}
