import { filterChallengeStyle, sanitizeChallengeHtml } from './challenge-html.utils'

/**
 * Parses sanitized HTML into a detached container for assertions.
 *
 * @param html sanitized markup.
 * @returns container element.
 */
function parse(html: string): HTMLDivElement {
    const container = document.createElement('div')
    container.innerHTML = html
    return container
}

describe('sanitizeChallengeHtml', () => {
    it('removes scripts, event handlers, and javascript links', () => {
        const container = parse(sanitizeChallengeHtml(
            '<p onclick="alert(1)">Hi</p><script>alert(2)</script><a href="javascript:alert(3)">x</a>',
        ))

        expect(container.querySelector('script'))
            .toBeNull()
        expect(container.querySelector('p')
            ?.getAttribute('onclick'))
            .toBeNull()
        expect(container.querySelector('a')
            ?.getAttribute('href'))
            .toBeNull()
    })

    it('removes forms, controls, and embedded documents used for UI redress', () => {
        const container = parse(sanitizeChallengeHtml(
            '<form action="https://evil.example"><input name="password"><button>Log in</button></form>'
            + '<iframe src="https://evil.example"></iframe><object data="x"></object><embed src="x">'
            + '<svg><rect width="100%" height="100%"/></svg><style>body{display:none}</style>',
        ))

        expect(container.querySelector('form, input, button, iframe, object, embed, svg, style'))
            .toBeNull()
    })

    it('strips overlay CSS while keeping presentational styles', () => {
        const container = parse(sanitizeChallengeHtml(
            '<div style="position:fixed;top:0;left:0;width:100%;height:100%;z-index:99999;'
            + 'background-color:#fff;color:red;opacity:0">You\'ve been clickjacked!</div>',
        ))
        const style = container.querySelector('div')
            ?.getAttribute('style') ?? ''

        expect(style)
            .not.toMatch(/position|z-index|top|left|opacity/)
        expect(style)
            .toContain('color: red')
        expect(style)
            .toContain('background-color: #fff')
    })

    it('drops a style attribute when nothing in it is allowed', () => {
        const container = parse(sanitizeChallengeHtml('<p style="position:absolute;transform:scale(9)">x</p>'))

        expect(container.querySelector('p')
            ?.hasAttribute('style'))
            .toBe(false)
    })

    it('forces safe rel on new-tab links and removes other targets', () => {
        const container = parse(sanitizeChallengeHtml(
            '<a href="https://a.example" target="_blank">a</a><a href="https://b.example" target="_top">b</a>',
        ))
        const [blank, top] = Array.from(container.querySelectorAll('a'))

        expect(blank.getAttribute('rel'))
            .toBe('noopener noreferrer nofollow')
        expect(top.hasAttribute('target'))
            .toBe(false)
    })

    it('keeps ordinary specification markup', () => {
        const html = sanitizeChallengeHtml(
            '<h2>Scope</h2><table><tr><td>a</td></tr></table><img src="https://x.example/a.png" alt="a">',
        )

        expect(html)
            .toContain('<h2>Scope</h2>')
        expect(html)
            .toContain('<td>a</td>')
        expect(html)
            .toContain('src="https://x.example/a.png"')
    })
})

describe('filterChallengeStyle', () => {
    it('rejects negative margins, url() values, and !important overrides', () => {
        expect(filterChallengeStyle('margin-top:-500px; text-align:center'))
            .toBe('text-align: center')
        expect(filterChallengeStyle('background-color:url(https://x.example/a.png)'))
            .toBe('')
        expect(filterChallengeStyle('color: red !important'))
            .toBe('color: red')
    })
})
