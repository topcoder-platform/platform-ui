import DOMPurify, { Config } from 'dompurify'

/**
 * Elements a challenge specification never needs. Forms and controls could imitate
 * Topcoder UI (credential or action phishing), and embedded documents could layer a
 * foreign page over the challenge view (clickjacking / UI redress).
 */
const FORBIDDEN_TAGS = [
    'base',
    'button',
    'dialog',
    'embed',
    'fieldset',
    'form',
    'frame',
    'frameset',
    'iframe',
    'input',
    'link',
    'math',
    'meta',
    'object',
    'option',
    'select',
    'style',
    'svg',
    'textarea',
]

const FORBIDDEN_ATTRIBUTES = ['action', 'formaction', 'popover', 'srcdoc']

/**
 * Inline CSS properties that legacy HTML specifications use for presentation.
 * Positioning, stacking, transforms, opacity, and pointer handling are excluded so
 * authored content cannot cover or disguise the surrounding page.
 */
const ALLOWED_STYLE_PROPERTIES = new Set([
    'background-color',
    'border',
    'border-bottom',
    'border-collapse',
    'border-color',
    'border-left',
    'border-right',
    'border-spacing',
    'border-style',
    'border-top',
    'border-width',
    'color',
    'font-family',
    'font-size',
    'font-style',
    'font-weight',
    'height',
    'line-height',
    'list-style-type',
    'margin',
    'margin-bottom',
    'margin-left',
    'margin-right',
    'margin-top',
    'max-width',
    'padding',
    'padding-bottom',
    'padding-left',
    'padding-right',
    'padding-top',
    'text-align',
    'text-decoration',
    'text-indent',
    'vertical-align',
    'white-space',
    'width',
])

/** Margins and indents may not be negative, which would pull content over its neighbours. */
const NON_NEGATIVE_STYLE_PROPERTIES = new Set([
    'margin',
    'margin-bottom',
    'margin-left',
    'margin-right',
    'margin-top',
    'text-indent',
])

const UNSAFE_STYLE_VALUE = /url\s*\(|expression\s*\(|image-set\s*\(|var\s*\(|attr\s*\(|[\\<>@]|javascript:/i

const SANITIZE_CONFIG: Config = {
    ADD_ATTR: ['target'],
    FORBID_ATTR: FORBIDDEN_ATTRIBUTES,
    FORBID_TAGS: FORBIDDEN_TAGS,
    USE_PROFILES: { html: true },
}

/**
 * Keeps only allowlisted presentational declarations from an inline style attribute.
 *
 * @param style raw `style` attribute value from untrusted specification HTML.
 * @returns a normalized declaration list, or an empty string when nothing is safe.
 * @throws Does not throw.
 */
export function filterChallengeStyle(style: string): string {
    return style
        .split(';')
        .map(declaration => {
            const separator = declaration.indexOf(':')
            if (separator < 0) return ''

            const property = declaration.slice(0, separator)
                .trim()
                .toLowerCase()
            const value = declaration.slice(separator + 1)
                .replace(/!\s*important/gi, '')
                .trim()

            if (!value || !ALLOWED_STYLE_PROPERTIES.has(property) || UNSAFE_STYLE_VALUE.test(value)) {
                return ''
            }

            if (NON_NEGATIVE_STYLE_PROPERTIES.has(property) && /(^|[\s(,])-/.test(value)) {
                return ''
            }

            return `${property}: ${value}`
        })
        .filter(Boolean)
        .join('; ')
}

let purifier: ReturnType<typeof DOMPurify> | undefined

/**
 * Creates the dedicated DOMPurify instance once, so its hooks never affect other
 * sanitizers in the application.
 *
 * @returns DOMPurify instance with style filtering and safe link handling.
 * @throws Does not throw.
 */
function getPurifier(): ReturnType<typeof DOMPurify> {
    if (purifier) return purifier

    purifier = DOMPurify(window)
    purifier.addHook('uponSanitizeAttribute', (_node, data) => {
        if (data.attrName !== 'style') return

        const filtered = filterChallengeStyle(data.attrValue)
        if (filtered) {
            data.attrValue = filtered
        } else {
            data.keepAttr = false
        }
    })
    purifier.addHook('afterSanitizeAttributes', node => {
        if (node.tagName !== 'A') return

        if (node.hasAttribute('target') && node.getAttribute('target') !== '_blank') {
            node.removeAttribute('target')
        }

        if (node.getAttribute('target') === '_blank') {
            node.setAttribute('rel', 'noopener noreferrer nofollow')
        }
    })

    return purifier
}

/**
 * Sanitizes a legacy HTML challenge specification for display.
 * Scripts and event handlers are removed by DOMPurify; this also removes forms,
 * embedded documents, and any inline CSS that could position content over the page.
 *
 * @param html untrusted specification HTML from Challenge API.
 * @returns HTML that is safe to assign to `innerHTML`.
 * @throws Does not throw.
 */
export function sanitizeChallengeHtml(html: string): string {
    return String(getPurifier()
        .sanitize(html, SANITIZE_CONFIG))
}
