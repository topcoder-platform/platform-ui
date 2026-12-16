import { escapeForumHtml, ForumMarkdownNode, remarkEscapeForumHtml } from './forum-html.utils'

describe('forum raw HTML escaping', () => {
    it('keeps only the exact formatting tags emitted by the forum editor', () => {
        expect(escapeForumHtml('<u>'))
            .toBe('<u>')
        expect(escapeForumHtml('<p align="center">centered</p>'))
            .toBe('<p align="center">centered</p>')
        expect(escapeForumHtml('<span data-forum-size="24">'))
            .toBe('<span data-forum-size="24">')
        expect(escapeForumHtml('<br/>'))
            .toBe('<br/>')
    })

    it('escapes VAPT HTML injection and stored XSS payloads as literal text', () => {
        expect(escapeForumHtml('<a href="javascript:alert(1)">Click Here</a>'))
            .toBe('&lt;a href=&quot;javascript:alert(1)&quot;&gt;Click Here&lt;/a&gt;')
        expect(escapeForumHtml('<img src=x onerror=alert(1)>'))
            .toBe('&lt;img src=x onerror=alert(1)&gt;')
        expect(escapeForumHtml('<div onmouseover="alert(1)">Hover Here</div>'))
            .toBe('&lt;div onmouseover=&quot;alert(1)&quot;&gt;Hover Here&lt;/div&gt;')
        expect(escapeForumHtml('<iframe srcdoc="<svg/onload=alert(1)>"></iframe>'))
            .not.toMatch(/</)
    })

    it('escapes editor tags carrying unexpected attributes, comments, and unterminated tags', () => {
        expect(escapeForumHtml('<u onclick="alert(1)">'))
            .toBe('&lt;u onclick=&quot;alert(1)&quot;&gt;')
        expect(escapeForumHtml('<span data-forum-size="16" style="position:fixed">'))
            .not.toMatch(/</)
        expect(escapeForumHtml('<p align="center" onclick="x">'))
            .not.toMatch(/</)
        expect(escapeForumHtml('<!-- hidden --><img src=x onerror=alert(1)'))
            .toBe('&lt;!-- hidden --&gt;&lt;img src=x onerror=alert(1)')
    })

    it('rewrites html nodes at any Markdown depth and leaves code untouched', () => {
        const tree: ForumMarkdownNode = {
            children: [
                { children: [{ type: 'html', value: '<button onclick="alert(1)">' }], type: 'paragraph' },
                {
                    children: [{ children: [{ type: 'html', value: '<svg onload=alert(1)>' }], type: 'listItem' }],
                    type: 'list',
                },
                { type: 'code', value: '<script>alert(1)</script>' },
                { type: 'inlineCode', value: '<b>' },
            ],
            type: 'root',
        }
        remarkEscapeForumHtml()(tree)

        expect(tree.children?.[0].children?.[0].value)
            .toBe('&lt;button onclick=&quot;alert(1)&quot;&gt;')
        expect(tree.children?.[1].children?.[0].children?.[0].value)
            .toBe('&lt;svg onload=alert(1)&gt;')
        expect(tree.children?.[2].value)
            .toBe('<script>alert(1)</script>')
        expect(tree.children?.[3].value)
            .toBe('<b>')
    })
})
