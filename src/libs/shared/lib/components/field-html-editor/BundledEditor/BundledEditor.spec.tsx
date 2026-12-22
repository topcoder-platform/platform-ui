/* eslint-disable import/no-extraneous-dependencies */
import { render, screen } from '@testing-library/react'

import { BundledEditor } from './BundledEditor'

jest.mock('./TinyMceEditor', () => ({
    __esModule: true,
    default: (props: { initialValue?: string }) => (
        <div data-testid='tinymce-editor'>{props.initialValue}</div>
    ),
}))

describe('BundledEditor', () => {
    it('reserves the editor height, then renders the lazily loaded TinyMCE editor with its props', async () => {
        const { container }: { container: HTMLElement } = render(
            <BundledEditor className='custom' init={{ height: 400 }} initialValue='<p>Hello</p>' />,
        )

        const placeholder: HTMLElement = container.firstElementChild as HTMLElement
        expect(placeholder.className)
            .toContain('custom')
        expect(placeholder.style.minHeight)
            .toBe('400px')

        expect((await screen.findByTestId('tinymce-editor')).textContent)
            .toBe('<p>Hello</p>')
    })
})
