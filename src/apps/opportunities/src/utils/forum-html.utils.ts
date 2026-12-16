/** Minimal Markdown syntax tree node visited before raw HTML is parsed. */
export interface ForumMarkdownNode {
    children?: ForumMarkdownNode[]
    type: string
    value?: string
}

/**
 * Raw HTML the forum editor toolbar emits. Every other tag, comment, or
 * declaration authored in a post is shown as literal text rather than markup.
 */
const ALLOWED_FORUM_TAGS: readonly RegExp[] = [
    /^<\/?u>$/i,
    /^<p(?: align="(?:left|center|right)")?>$/i,
    /^<\/p>$/i,
    /^<span data-forum-size="(?:12|14|16|18|20|24)">$/i,
    /^<\/span>$/i,
    /^<br ?\/?>$/i,
]

const HTML_ESCAPES: Record<string, string> = {
    '"': '&quot;',
    '&': '&amp;',
    "'": '&#39;',
    '<': '&lt;',
    '>': '&gt;',
}

/**
 * Escapes every raw HTML token that is not an exact forum editor tag.
 * Each `<` starts a token, so the result contains no markup except allowlisted
 * attribute-constrained tags; rehype-raw then renders escaped tokens as text.
 * @param html raw HTML from one Markdown `html` node.
 * @returns HTML containing only allowlisted forum formatting tags.
 * @throws Does not throw.
 */
export function escapeForumHtml(html: string): string {
    return html.replace(/<[^<>]*>?/g, token => (
        ALLOWED_FORUM_TAGS.some(pattern => pattern.test(token))
            ? token
            : token.replace(/[&<>"']/g, character => HTML_ESCAPES[character])
    ))
}

/**
 * Remark plugin that neutralizes authored raw HTML in forum posts (HTML
 * injection / stored XSS). Markdown syntax, code spans, and code blocks are
 * unaffected because they are not `html` nodes.
 * @returns transformer escaping non-editor HTML in place.
 * @throws Does not throw.
 */
export function remarkEscapeForumHtml(): (tree: ForumMarkdownNode) => void {
    const visit = (node: ForumMarkdownNode): void => {
        if (node.type === 'html' && typeof node.value === 'string') {
            node.value = escapeForumHtml(node.value)
        }

        node.children?.forEach(visit)
    }

    return visit
}
