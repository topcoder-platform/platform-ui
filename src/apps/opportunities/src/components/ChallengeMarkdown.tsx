/* eslint-disable ordered-imports/ordered-imports */
import {
    FC,
    isValidElement,
    ReactNode,
    useEffect,
    useMemo,
} from 'react'
import ReactMarkdown, { Components, Options as ReactMarkdownOptions } from 'react-markdown'
import type { HeadingProps } from 'react-markdown/lib/ast-to-react'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import remarkBreaks from 'remark-breaks'
import remarkGfm from 'remark-gfm'

import { sanitizeChallengeHtml } from '../utils/challenge-html.utils'

import styles from './ChallengeMarkdown.module.scss'

const Markdown = ReactMarkdown as unknown as FC<ReactMarkdownOptions>

export interface ChallengeTocItem {
    id: string
    label: string
    level: 1
}

interface ChallengeMarkdownProps {
    components?: Components
    rehypePlugins?: ReactMarkdownOptions['rehypePlugins']
    remarkPlugins?: ReactMarkdownOptions['remarkPlugins']
    markdown: string
    onTableOfContents?: (items: ChallengeTocItem[]) => void
}

interface ChallengeDescriptionProps {
    content: string
    format?: string
    privateDescription?: string
}

/**
 * Detects the legacy Challenge API HTML description format.
 *
 * @param format Challenge API description format.
 * @returns true only for a case-insensitive `html` value.
 * @throws Does not throw.
 */
export function isHtmlDescriptionFormat(format?: string): boolean {
    return format?.trim()
        .toLowerCase() === 'html'
}

/**
 * Creates a stable fragment identifier from a Markdown heading.
 *
 * @param value heading text.
 * @returns URL-safe lowercase fragment.
 * @throws Does not throw.
 */
export function headingSlug(value: string): string {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        || 'section'
}

/**
 * Extracts only first-level Markdown headings for the challenge table of contents.
 * Source line numbers keep duplicate heading fragments stable and unique.
 *
 * @param markdown challenge specification Markdown.
 * @returns ordered table-of-contents entries.
 * @throws Does not throw.
 */
export function extractTableOfContents(markdown: string): ChallengeTocItem[] {
    return markdown.split('\n')
        .map((line, index) => ({
            line: index + 1,
            match: /^(#)\s+(.+?)\s*#*$/.exec(line.trim()),
        }))
        .filter((entry): entry is { line: number, match: RegExpExecArray } => !!entry.match)
        .map(entry => {
            const label = entry.match[2]
                .replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
                .replace(/[*_`~]/g, '')
                .trim()
            return {
                id: `${headingSlug(label)}-${entry.line}`,
                label,
                level: 1,
            }
        })
}

/**
 * Converts nested Markdown children to plain text for heading fragment generation.
 *
 * @param children rendered heading children.
 * @returns concatenated plain text.
 * @throws Does not throw.
 */
export function markdownHeadingText(children: ReactNode): string {
    if (typeof children === 'string' || typeof children === 'number') return String(children)
    if (Array.isArray(children)) {
        return children.map(markdownHeadingText)
            .join('')
    }

    if (isValidElement<{ children?: ReactNode }>(children)) {
        return markdownHeadingText(children.props.children)
    }

    return ''
}

/**
 * Renders a Markdown heading whose stable fragment matches the generated TOC.
 *
 * @param props heading level, source location, and rendered children from React Markdown.
 * @returns an H1, H2, H3, or H4 with a stable source-line fragment identifier.
 * @throws Does not throw.
 */
const MarkdownHeading: FC<HeadingProps> = props => {
    const label = markdownHeadingText(props.children)
    const line = props.node?.position?.start.line ?? 0
    const id = `${headingSlug(label)}-${line}`
    if (props.level === 1) return <h1 id={id}>{props.children}</h1>
    if (props.level === 4) return <h4 id={id}>{props.children}</h4>
    return props.level === 3 ? <h3 id={id}>{props.children}</h3> : <h2 id={id}>{props.children}</h2>
}

const MARKDOWN_COMPONENTS: Components = {
    h1: MarkdownHeading,
    h2: MarkdownHeading,
    h3: MarkdownHeading,
    h4: MarkdownHeading,
}

const MARKDOWN_SANITIZE_SCHEMA = {
    ...defaultSchema,
    attributes: {
        ...defaultSchema.attributes,
        p: [...(defaultSchema.attributes?.p ?? []), ['align', 'left', 'center', 'right']],
        span: [...(defaultSchema.attributes?.span ?? []), ['dataForumSize', '12', '14', '16', '18', '20', '24']],
    },
    tagNames: [...(defaultSchema.tagNames ?? []), 'u'],
}

/**
 * Renders a challenge Markdown specification with fragment-addressable headings.
 *
 * @param props specification Markdown, optional TOC observer, and trusted renderer extensions.
 * @returns safe Markdown presentation supporting GFM tables and hard breaks.
 * @throws Does not throw.
 */
export const ChallengeMarkdown: FC<ChallengeMarkdownProps> = props => {
    const tableOfContents = useMemo(() => extractTableOfContents(props.markdown), [props.markdown])
    const onTableOfContents = props.onTableOfContents

    useEffect(() => {
        onTableOfContents?.(tableOfContents)
    }, [onTableOfContents, tableOfContents])

    return (
        <article className={styles.markdown}>
            <Markdown
                components={{ ...MARKDOWN_COMPONENTS, ...props.components }}
                rehypePlugins={[
                    rehypeRaw as any,
                    [rehypeSanitize, MARKDOWN_SANITIZE_SCHEMA] as any,
                    ...(props.rehypePlugins ?? []),
                ]}
                remarkPlugins={[
                    [remarkGfm, { singleTilde: false }],
                    remarkBreaks,
                    ...(props.remarkPlugins ?? []),
                ]}
            >
                {props.markdown}
            </Markdown>
        </article>
    )
}

/**
 * Renders Challenge API description fields using their declared format.
 * HTML is sanitized after receipt (no forms, embeds, or positioning CSS) and
 * painted inside a contained box; every other format uses safe Markdown.
 * When the API returns private details, they are appended without applying a
 * second UI authorization check because Challenge API is authoritative for
 * field visibility.
 *
 * @param props public content, optional private content, and description format.
 * @returns safe formatted challenge requirements.
 * @throws Does not throw.
 */
export const ChallengeDescription: FC<ChallengeDescriptionProps> = props => {
    const htmlFormat = isHtmlDescriptionFormat(props.format)
    const privateDescription = props.privateDescription?.trim()
    /**
     * Selects the safe renderer matching the challenge's declared format.
     *
     * @param content public or API-authorized private description content.
     * @returns sanitized HTML or safe Markdown React content.
     * @throws Does not throw.
     */
    const renderContent = (content: string): ReactNode => (htmlFormat ? (
        <article
            className={`${styles.markdown} ${styles.htmlDescription}`}
            dangerouslySetInnerHTML={{ __html: sanitizeChallengeHtml(content) }}
        />
    ) : <ChallengeMarkdown markdown={content} />)

    return (
        <>
            {renderContent(props.content)}
            {privateDescription && (
                <section className={styles.privateDetails}>
                    <h2>Registered User Additional Information</h2>
                    {renderContent(privateDescription)}
                </section>
            )}
        </>
    )
}
