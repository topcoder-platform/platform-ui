import { FC, ReactNode, useRef } from 'react'
import useSWR, { SWRResponse } from 'swr'

import { ForumAttachmentStatus, getForumAttachmentStatus } from '../services/forum-attachments.service'

import styles from './ForumAttachment.module.scss'

/** Poll cadence while the AV scanner is still processing an attachment. */
export const FORUM_ATTACHMENT_POLL_MS = 5000

interface ForumAttachmentProps {
    /** Rendered link or image once the attachment is servable. */
    children: (url: string) => ReactNode
    /** Accessible file description used in progress and blocked messages. */
    label: string
    url: string
}

/**
 * Wraps a scanned Files API attachment with its malware-scan state: a spinner
 * while pending (polling until it resolves), a blocked notice when infected,
 * and the normal link or image otherwise. Status failures fall back to the
 * original element so attachments never disappear because of the indicator.
 * @param props attachment URL, label, and renderer for the servable element.
 * @returns indicator or attachment element.
 * @throws Does not throw.
 */
export const ForumAttachment: FC<ForumAttachmentProps> = props => {
    const sawPending = useRef(false)
    const { data: status }: SWRResponse<ForumAttachmentStatus, Error> = useSWR(
        ['opportunities:forum-attachment-status', props.url],
        () => getForumAttachmentStatus(props.url),
        {
            refreshInterval: latest => (latest === 'pending' ? FORUM_ATTACHMENT_POLL_MS : 0),
            revalidateOnFocus: false,
            shouldRetryOnError: false,
        },
    )

    if (status === 'pending') {
        sawPending.current = true
        return (
            <span className={styles.scanning} role='status'>
                <span aria-hidden='true' className={styles.spinner} />
                {`Scanning ${props.label} for malware…`}
            </span>
        )
    }

    if (status === 'infected') {
        return (
            <span className={styles.blocked} role='alert'>
                {`${props.label} was blocked because it failed the malware scan.`}
            </span>
        )
    }

    // A file that was pending re-requests its clean copy instead of reusing the
    // browser's failed (409) image request; the API ignores the query string.
    return <>{props.children(sawPending.current ? `${props.url}?scanned=1` : props.url)}</>
}
