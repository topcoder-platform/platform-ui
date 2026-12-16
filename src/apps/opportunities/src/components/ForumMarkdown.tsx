import { FC, ReactNode } from 'react'
import type { Components } from 'react-markdown'
import useSWR, { SWRResponse } from 'swr'

import { EnvironmentConfig } from '~/config'
import { getRatingColor } from '~/libs/core'

import { MemberProfileSummary } from '../models'
import { getMemberProfileByHandle } from '../services'
import { isScannedAttachmentUrl } from '../services/forum-attachments.service'
import { memberProfileUrl } from '../utils'
import { remarkEscapeForumHtml } from '../utils/forum-html.utils'
import { rehypeForumMentions } from '../utils/forum-mention.utils'

import { ChallengeMarkdown } from './ChallengeMarkdown'
import { ForumAttachment } from './ForumAttachment'

/**
 * Renders a profile link with the mentioned member's current maximum-rating color.
 * @param props authored handle; lookup requests are shared by SWR across repeated mentions.
 * @returns accessible profile link, including when profile enrichment is unavailable.
 * @throws Does not throw.
 */
export const ForumMention: FC<{ handle: string }> = props => {
    const { data: profile }: SWRResponse<MemberProfileSummary | undefined, Error> = useSWR(
        ['opportunities:forum-mention', props.handle.toLowerCase()],
        () => getMemberProfileByHandle(props.handle),
        { revalidateOnFocus: false, shouldRetryOnError: false },
    )
    const handle = profile?.handle ?? props.handle
    return (
        <a href={memberProfileUrl(handle)} style={{ color: getRatingColor(profile?.maxRating) }}>
            {`@${handle}`}
        </a>
    )
}

function linkElement(href: string | undefined, title: string | undefined, children: ReactNode): JSX.Element {
    return (
        <a href={href} rel='nofollow noopener noreferrer' title={title}>
            {children}
        </a>
    )
}

/**
 * Renders an authored link; scanned Files API attachments show scan progress.
 * @returns plain link, or a link gated by its malware-scan state.
 */
function renderLink(href: string | undefined, title: string | undefined, children: ReactNode): JSX.Element {
    if (!isScannedAttachmentUrl(href, EnvironmentConfig.UPLOADS_API_URL)) return linkElement(href, title, children)
    return (
        <ForumAttachment label={markdownText(children) || 'attachment'} url={href as string}>
            {url => linkElement(url, title, children)}
        </ForumAttachment>
    )
}

function markdownText(children: ReactNode): string {
    if (typeof children === 'string' || typeof children === 'number') return String(children)
    return Array.isArray(children) ? children.map(markdownText)
        .join('') : ''
}

const FORUM_COMPONENTS: Components = {
    a: props => {
        const handle = props.node.properties?.['data-forum-mention']
        return typeof handle === 'string'
            ? <ForumMention handle={handle} />
            : renderLink(props.href, props.title, props.children)
    },
    img: props => (isScannedAttachmentUrl(props.src, EnvironmentConfig.UPLOADS_API_URL)
        ? (
            <ForumAttachment label={props.alt || 'image'} url={props.src as string}>
                {url => <img alt={props.alt} src={url} title={props.title} />}
            </ForumAttachment>
        )
        : <img alt={props.alt} src={props.src} title={props.title} />),
    p: props => (
        <p style={{ textAlign: props.node.properties?.align as 'left' | 'center' | 'right' }}>
            {props.children}
        </p>
    ),
    span: props => (
        <span style={{ fontSize: `${props.node.properties?.dataForumSize ?? 16}px` }}>
            {props.children}
        </span>
    ),
}

/**
 * Renders safe forum Markdown with rating-colored mentions in posts, excerpts, and previews.
 * Authored raw HTML other than the editor's formatting tags is displayed as text.
 * @param props authored Markdown content.
 * @returns sanitized Markdown with mention links outside code and existing links.
 * @throws Does not throw.
 */
export const ForumMarkdown: FC<{ markdown: string }> = props => (
    <ChallengeMarkdown
        components={FORUM_COMPONENTS}
        markdown={props.markdown}
        rehypePlugins={[rehypeForumMentions]}
        remarkPlugins={[remarkEscapeForumHtml]}
    />
)
