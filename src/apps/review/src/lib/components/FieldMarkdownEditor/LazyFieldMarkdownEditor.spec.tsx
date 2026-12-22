/* eslint-disable import/no-extraneous-dependencies */
import { render, screen } from '@testing-library/react'

import { FieldMarkdownEditor } from '.'

jest.mock('./FieldMarkdownEditor', () => ({
    __esModule: true,
    default: (props: { initialValue?: string }) => (
        <textarea data-testid='markdown-editor' defaultValue={props.initialValue} />
    ),
}))

describe('LazyFieldMarkdownEditor', () => {
    it('renders the lazily loaded markdown editor with its props', async () => {
        render(<FieldMarkdownEditor initialValue='**bold**' />)

        expect((await screen.findByTestId('markdown-editor') as HTMLTextAreaElement).value)
            .toBe('**bold**')
    })
})
