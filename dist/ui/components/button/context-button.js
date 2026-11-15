import { el } from "../../../util/ElementHelper.js";
import { promptPreview } from "../../prompt/prompt-preview.js";
export function createContextButton({ getSummary }) {
    const button = el('button', {
        type: 'button',
        className: 'slot-button context-button',
        title: 'Preview slot context',
        children: [
            el('i', {
                className: 'fa-solid fa-book-atlas'
            })
        ]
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
