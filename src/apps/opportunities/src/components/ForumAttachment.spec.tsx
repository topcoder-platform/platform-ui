/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports */
import { render, screen } from '@testing-library/react'
import useSWR from 'swr'
import '@testing-library/jest-dom'

import { ForumAttachment, FORUM_ATTACHMENT_POLL_MS } from './ForumAttachment'

jest.mock('swr', () => ({ __esModule: true, default: jest.fn() }))
jest.mock('../services/forum-attachments.service', () => ({ getForumAttachmentStatus: jest.fn() }))

const url = 'https://api.topcoder-dev.com/v6/uploads/files/abcdefghijklmnopqrstuvwxyz012345'
const renderAttachment = (): ReturnType<typeof render> => render(
    <ForumAttachment label='design.pdf' url={url}>
        {href => <a href={href}>design.pdf</a>}
    </ForumAttachment>,
)

describe('forum attachment scan indicator', () => {
    it('shows a spinner while the malware scan is pending and polls until it resolves', () => {
        (useSWR as jest.Mock).mockReturnValue({ data: 'pending' })
        renderAttachment()
        expect(screen.getByRole('status'))
            .toHaveTextContent('Scanning design.pdf for malware…')
        expect(screen.queryByRole('link'))
            .toBeNull()
        const options = (useSWR as jest.Mock).mock.calls[0][2]
        expect(options.refreshInterval('pending'))
            .toBe(FORUM_ATTACHMENT_POLL_MS)
        expect(options.refreshInterval('clean'))
            .toBe(0)
    })

    it('replaces infected attachments with a blocked notice', () => {
        (useSWR as jest.Mock).mockReturnValue({ data: 'infected' })
        renderAttachment()
        expect(screen.getByRole('alert'))
            .toHaveTextContent('design.pdf was blocked because it failed the malware scan.')
        expect(screen.queryByRole('link'))
            .toBeNull()
    })

    it('renders the attachment when clean, cache-busting after a pending scan', () => {
        (useSWR as jest.Mock).mockReturnValue({ data: 'clean' })
        const view = renderAttachment()
        expect(screen.getByRole('link'))
            .toHaveAttribute('href', url);
        (useSWR as jest.Mock).mockReturnValue({ data: 'pending' })
        view.rerender(<ForumAttachment label='design.pdf' url={url}>{href => <a href={href}>x</a>}</ForumAttachment>);
        (useSWR as jest.Mock).mockReturnValue({ data: 'clean' })
        view.rerender(<ForumAttachment label='design.pdf' url={url}>{href => <a href={href}>x</a>}</ForumAttachment>)
        expect(screen.getByRole('link'))
            .toHaveAttribute('href', `${url}?scanned=1`)
    })

    it('falls back to the attachment while loading or when status is unavailable', () => {
        (useSWR as jest.Mock).mockReturnValue({ data: undefined, error: new Error('offline') })
        renderAttachment()
        expect(screen.getByRole('link'))
            .toHaveAttribute('href', url)
    })
})
