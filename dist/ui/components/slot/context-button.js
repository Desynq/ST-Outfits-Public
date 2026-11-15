import { el } from "../../../util/ElementHelper.js";
import { promptPreview } from "../../prompt/prompt-preview.js";
export function createContextButton({ getSummary }) {
    const button = el('button', {
        className: 'slot-button context-button'
    });
    button.addEventListener('click', () => {
        promptPreview({
            title: 'What the AI Sees: Slot Context',
            sections: [{
                    title: 'Formatted Summary',
                    content: getSummary()
                }]
        });
    });
    return button;
}
