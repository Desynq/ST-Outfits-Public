import { addEvents } from "./element/batch.js";
import { forceArray } from "./list-utils.js";
export function addContextActionListener(element, listener, longPressMs = 550) {
    element.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        listener();
    });
    // mobile support
    let timer = null;
    element.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse')
            return;
        timer = window.setTimeout(() => {
            navigator.vibrate?.(15);
            listener();
        }, longPressMs);
    });
    const cancel = () => {
        if (timer !== null) {
            clearTimeout(timer);
            timer = null;
        }
    };
    element.addEventListener('pointerup', cancel);
    element.addEventListener('pointerleave', cancel);
    element.addEventListener('pointercancel', cancel);
}
export function addLeftClickListener(element, listener) {
    element.addEventListener('click', (e) => {
        if (e.button !== 0)
            return;
        listener();
    });
}
export function addLongPressAction(el, delay, onLongPress, options) {
    let timer = null;
    let longPressTriggered = false;
    let startX = 0;
    let startY = 0;
    const tolerance = options?.jitterTolerance ?? 6; // default 6px
    const getDelay = () => typeof delay === 'function' ? delay() : delay;
    const getPoint = (e) => {
        if ('touches' in e && e.touches.length > 0) {
            return {
                x: e.touches[0].clientX,
                y: e.touches[0].clientY
            };
        }
        else if ('changedTouches' in e && e.changedTouches.length > 0) {
            return {
                x: e.changedTouches[0].clientX,
                y: e.changedTouches[0].clientY
            };
        }
        else {
            const m = e;
            return {
                x: m.clientX,
                y: m.clientY
            };
        }
    };
    const exceededJitter = (e) => {
        const { x, y } = getPoint(e);
        const dx = x - startX;
        const dy = y - startY;
        return (dx * dx + dy * dy) > (tolerance * tolerance);
    };
    const start = (e) => {
        if (timer !== null)
            return;
        if (options?.stopImmediatePropagation)
            e.stopImmediatePropagation();
        longPressTriggered = false;
        const point = getPoint(e);
        startX = point.x;
        startY = point.y;
        timer = window.setTimeout(() => {
            timer = null;
            if (window.getSelection()?.toString())
                return;
            longPressTriggered = true;
            onLongPress(e);
        }, getDelay());
    };
    const move = (e) => {
        if (timer === null)
            return;
        if (exceededJitter(e)) {
            clearTimeout(timer);
            timer = null;
        }
    };
    const cancel = (e) => {
        if (timer !== null) {
            clearTimeout(timer);
            timer = null;
            options?.onReleaseAfterNormalPress?.(e);
            return;
        }
        if (longPressTriggered) {
            options?.onReleaseAfterLongPress?.(e);
            // Delay reset so synthetic click (if any) can be suppressed
            setTimeout(() => {
                longPressTriggered = false;
            }, 0);
        }
    };
    addEvents(el, ['touchstart', start, { passive: true }], ['touchmove', move], ['touchend', cancel], ['touchcancel', cancel], ['mousedown', start], ['mousemove', move], ['mouseup', cancel], ['mouseleave', cancel], ['click', (e) => {
            if (longPressTriggered) {
                e.preventDefault();
                e.stopPropagation();
                longPressTriggered = false;
            }
        }]);
}
export function addHorizontalScroll(el, scale = 1.0) {
    const listener = (e) => {
        if (el.scrollWidth <= el.clientWidth)
            return;
        e.preventDefault();
        el.scrollLeft += e.deltaY * scale;
    };
    el.addEventListener('wheel', listener, { passive: false });
    return () => el.removeEventListener('wheel', listener);
}
export function append(container, factory) {
    const element = factory();
    container.appendChild(element);
    return element;
}
export function pushConfigured(list, element, configure) {
    configure(element);
    list.push(element);
    return element;
}
export function createElementsFun(...creators) {
    const elements = [];
    for (const creator of creators) {
        const element = creator();
        elements.push(element);
    }
    return elements;
}
export function configureSharedElements(configure, ...elements) {
    for (const element of elements) {
        configure(element);
    }
    return elements;
}
export function createSharedElements(configure, ...creators) {
    const elements = createElementsFun(...creators);
    for (const element of elements) {
        configure(element);
    }
    return elements;
}
export function createConfiguredElements(creator, ...configures) {
    const elements = [];
    for (const configure of configures) {
        const element = creator();
        configure(element);
        elements.push(element);
    }
    return elements;
}
export function createElement(tag, className, text) {
    const el = document.createElement(tag);
    if (className)
        el.className = className;
    if (text !== undefined)
        el.textContent = text;
    return el;
}
export function createDiv(className) {
    const el = document.createElement('div');
    if (className !== undefined)
        el.className = className;
    return el;
}
export function el(tag, options) {
    const el = document.createElement(tag);
    if (!options) {
        return el;
    }
    const { className, dataset, events, classes } = options;
    if (className !== undefined) {
        el.className = className;
    }
    if (classes) {
        for (const c of classes) {
            if (c) {
                el.classList.add(c);
            }
        }
    }
    if (dataset) {
        for (const [k, v] of Object.entries(dataset)) {
            el.dataset[k] = v;
        }
    }
    if (events) {
        for (const [type, listener] of Object.entries(events)) {
            el.addEventListener(type, listener);
        }
    }
    if ('text' in options) {
        el.textContent = options.text;
    }
    else if ('children' in options) {
        el.replaceChildren(...options.children);
    }
    if ('parent' in options) {
        options.parent.append(el);
    }
    const knownKeys = new Set([
        'className',
        'dataset',
        'events',
        'classes',
        'parent',
        'text',
        'children'
    ]);
    for (const [key, value] of Object.entries(options)) {
        if (knownKeys.has(key)) {
            continue;
        }
        el[key] = value;
    }
    return el;
}
export function createWithClasses(tag, ...classNames) {
    return classNames.map(className => el(tag, { className }));
}
export function appendElement(container, tag, className, text) {
    const el = document.createElement(tag);
    el.className = className;
    if (text !== undefined)
        el.textContent = text;
    container.appendChild(el);
    return el;
}
function describeContainer(container) {
    if (container instanceof Element) {
        return `<${container.tagName.toLowerCase()}>`;
    }
    if (container instanceof Document) {
        return "Document";
    }
    if (container instanceof DocumentFragment) {
        return "DocumentFragment";
    }
    return "Unknown ParentNode";
}
export function queryOrThrow(container, ctor, selectors) {
    if (container === null || container === undefined) {
        throw new Error(`queryOrThrow: Container does not exist`);
    }
    const element = container.querySelector(selectors);
    if (element == null) {
        throw new Error(`queryOrThrow: No element found for selector "${selectors}" inside ${describeContainer(container)}`);
    }
    if (!(element instanceof ctor)) {
        throw new Error(`queryOrThrow: Element matching "${selectors}" is a ${element.constructor.name}, expected ${ctor.name}`);
    }
    return element;
}
export function addOrRemoveClass(element, condition, positiveTokens, negativeTokens) {
    const positives = forceArray(positiveTokens);
    const negatives = negativeTokens === undefined
        ? undefined
        : forceArray(negativeTokens);
    const add = (tokens) => {
        if (tokens)
            element.classList.add(...tokens);
    };
    const remove = (tokens) => {
        if (tokens)
            element.classList.remove(...tokens);
    };
    if (condition) {
        add(positives);
        remove(negatives);
    }
    else {
        add(negatives);
        remove(positives);
    }
    return condition;
}
export function toggleClasses(element, condition, ...tokens) {
    const method = condition ? 'add' : 'remove';
    element.classList[method](...tokens);
    return condition;
}
export function hasAnyClass(element, ...tokens) {
    for (const token of tokens) {
        if (element.classList.contains(token))
            return true;
    }
    return false;
}
export function onResizeElement(element, cb) {
    let lastWidth = 0;
    let lastHeight = 0;
    const observer = new ResizeObserver(([entry]) => {
        const { width, height } = entry.contentRect;
        if (width !== lastWidth || height !== lastHeight) {
            cb(width, height);
            lastWidth = width;
            lastHeight = height;
        }
    });
    observer.observe(element);
    return () => observer.disconnect();
}
export function setElementSize(element, width, height) {
    for (const dimension of ['width', 'height']) {
        const value = { width, height }[dimension];
        if (value === undefined)
            continue;
        element.style[dimension] = `${value}px`;
    }
}
export function setElementAspectRatio(element, width, height) {
    if (width <= 0 || height <= 0) {
        throw new RangeError('Aspect ratio dimensions must be positive');
    }
    element.style.setProperty('--element-aspect-ratio', `${width} / ${height}`);
}
const USER_WIDTH_REFERENCE = 384;
export function applyImageSizing(element, { originalWidth, originalHeight, preferredWidth, maxWidth }) {
    if (originalWidth <= 0 ||
        originalHeight <= 0 ||
        preferredWidth <= 0 ||
        maxWidth <= 0) {
        throw new RangeError('Image dimensions must be positive');
    }
    const scale = Math.min(preferredWidth / USER_WIDTH_REFERENCE, 1);
    element.style.setProperty('--aspect-ratio', `${originalWidth} / ${originalHeight}`);
    element.style.setProperty('--image-scale', String(scale));
    return {
        scale: String(scale)
    };
}
