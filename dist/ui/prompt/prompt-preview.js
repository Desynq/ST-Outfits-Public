import { el } from "../../util/ElementHelper.js";
export function promptPreview({ title, sections }) {
    const overlay = el('div', {
        className: 'outfit-preview-overlay'
    });
    const modal = el('div', {
        className: 'outfit-preview-modal',
        parent: overlay
    });
    const header = el('div', {
        className: 'outfit-preview-header',
        parent: modal
    });
    el('h3', {
        text: title,
        parent: header
    });
    const close = () => overlay.remove();
    el('button', {
        className: 'outfit-preview-close-btn',
        text: '✕',
        parent: header,
        events: { click: close }
    });
    const body = el('div', {
        className: 'outfit-preview-body',
        parent: modal
    });
    for (const section of sections) {
        const container = el('div', {
            className: 'outfit-preview-section',
            parent: body
        });
        el('h4', {
            text: section.title,
            parent: container
        });
        if (section.key) {
            el('code', {
                text: section.key,
                parent: container
            });
        }
        const contentParent = section.collapsible
            ? el('details', {
                className: 'outfit-preview-details',
                parent: container
            })
            : container;
        if (section.collapsible) {
            el('summary', {
                text: 'Show summary',
                parent: contentParent
            });
        }
        el('pre', {
            className: 'outfit-preview-section-text',
            text: section.content || 'None',
            parent: contentParent
        });
    }
    overlay.addEventListener('click', event => {
        if (event.target === overlay) {
            close();
        }
    });
    document.body.append(overlay);
}
