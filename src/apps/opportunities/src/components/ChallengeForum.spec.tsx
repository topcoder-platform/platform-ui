/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports, unicorn/no-null */
import '@testing-library/jest-dom'
import { readFileSync } from 'fs'
import { act, PropsWithChildren } from 'react'
import {
    fireEvent,
    render,
    RenderResult,
    screen,
    waitFor,
    within,
} from '@testing-library/react'

import {
    ForumPost,
    ForumTopicCollection,
    ForumTopicDetail,
    ForumTopicSummary,
    MemberProfileSummary,
} from '../models'
import activeUp from '../assets/forums/44ba2.svg'
import up from '../assets/forums/5f27f.svg'
import {
    ChallengeForum,
    ForumTopicView,
    ParticipantGroup,
    continueMarkdownList,
    flattenForumPosts,
    forumRatingClass,
    formatForumDate,
    plainForumExcerpt,
    wrapMarkdownSelection,
} from './ChallengeForum'

const mockCreateForumPost = jest.fn()
const mockCreateForumTopic = jest.fn()
const mockDeleteForumPost = jest.fn()
const mockDeleteForumTopic = jest.fn()
const mockGetForumTopicDetail = jest.fn()
const mockMarkForumTopicRead = jest.fn()
const mockSetForumPostReaction = jest.fn()
const mockSetForumTopicWatching = jest.fn()
const mockSetChallengeForumWatching = jest.fn()
const mockMutateForumWatch = jest.fn()
const mockMutateTopics = jest.fn()
let forumWatching: boolean | undefined
let watchError: Error | undefined
const mockUseSWR = jest.fn()
const mockUpdateForumPost = jest.fn()
const mockUpdateForumTopic = jest.fn()
const mockUploadForumAttachment = jest.fn()
const mockToastError = jest.fn()
const mockToastSuccess = jest.fn()
let listError: Error | undefined
let memberProfiles: MemberProfileSummary[] | undefined
let topicCollection: ForumTopicCollection | undefined
let topicDetail: ForumTopicDetail | undefined

jest.mock('~/config', () => ({
    EnvironmentConfig: { UPLOADS_API_URL: 'https://api.topcoder-dev.com/v6/uploads/files' },
}), { virtual: true })
jest.mock('~/libs/core', () => ({
    getRatingColor: jest.requireActual('../../../../libs/core/lib/profile/profile-functions/rating.functions')
        .getRatingColor,
}), { virtual: true })

jest.mock('react-toastify', () => ({
    toast: {
        error: (...args: unknown[]) => mockToastError(...args),
        success: (...args: unknown[]) => mockToastSuccess(...args),
    },
}))

jest.mock('../services/forum-attachments.service', () => ({
    pickForumAttachments: (...args: unknown[]) => mockUploadForumAttachment(...args),
}))

jest.mock('swr', () => ({
    __esModule: true,
    default: (...args: unknown[]) => mockUseSWR(...args),
}))

jest.mock('~/libs/ui', () => {
    const Icon = (): JSX.Element => <svg />
    return {
        BaseModal: (props: PropsWithChildren<{
            buttons?: JSX.Element
            onClose: () => void
            open: boolean
            title?: JSX.Element
        }>): JSX.Element => (props.open ? (
            <div role='dialog'>
                {props.title}
                {props.children}
                {props.buttons}
                <button aria-label='Close modal' onClick={props.onClose} type='button' />
            </div>
        ) : <></>),
        ConfirmModal: (props: PropsWithChildren<{
            action?: string
            onClose: () => void
            onConfirm: () => void
            open: boolean
            title: string
        }>): JSX.Element => (props.open ? (
            <div aria-label={props.title} role='dialog'>
                {props.children}
                <button onClick={props.onClose} type='button'>Cancel</button>
                <button onClick={props.onConfirm} type='button'>{props.action ?? 'Confirm'}</button>
            </div>
        ) : <></>),
        IconOutline: new Proxy({}, { get: () => Icon }),
        LoadingSpinner: (): JSX.Element => <span>Loading forum</span>,
    }
}, { virtual: true })

jest.mock('../services', () => ({
    createForumPost: (...args: unknown[]) => mockCreateForumPost(...args),
    createForumTopic: (...args: unknown[]) => mockCreateForumTopic(...args),
    deleteForumPost: (...args: unknown[]) => mockDeleteForumPost(...args),
    deleteForumTopic: (...args: unknown[]) => mockDeleteForumTopic(...args),
    getChallengeForumTopics: jest.fn(),
    getChallengeForumWatch: jest.fn(),
    getForumTopicDetail: (...args: unknown[]) => mockGetForumTopicDetail(...args),
    getMemberProfilesByUserIds: jest.fn(),
    markForumTopicRead: (...args: unknown[]) => mockMarkForumTopicRead(...args),
    setChallengeForumWatching: (...args: unknown[]) => mockSetChallengeForumWatching(...args),
    setForumPostReaction: (...args: unknown[]) => mockSetForumPostReaction(...args),
    setForumTopicWatching: (...args: unknown[]) => mockSetForumTopicWatching(...args),
    updateForumPost: (...args: unknown[]) => mockUpdateForumPost(...args),
    updateForumTopic: (...args: unknown[]) => mockUpdateForumTopic(...args),
}))

jest.mock('../utils', () => ({
    challengeForumUrl: (): string => 'https://forum.example/challenge',
    memberProfileUrl: (handle: string): string => `https://profiles.example/${handle}`,
}))

jest.mock('./ChallengeMarkdown', () => ({
    ChallengeMarkdown: (props: { markdown: string }): JSX.Element => <div>{props.markdown}</div>,
}))

const announcement: ForumTopicSummary = {
    authorHandle: 'DaraK',
    authorMemberId: '1',
    challengeId: 'challenge-id',
    createdAt: '2026-06-06T00:05:00.000Z',
    id: 'topic-1',
    isAnnouncement: true,
    latestActivity: {
        authorHandle: 'Yoki',
        authorMemberId: '2',
        createdAt: '2026-06-07T10:15:00.000Z',
        postId: 'post-2',
    },
    locked: false,
    lockedAt: null,
    lockedBy: null,
    parentTopicId: null,
    participants: [
        { handle: 'DaraK', memberId: '1' },
        { handle: 'Yoki', memberId: '2' },
    ],
    participantsCount: 2,
    postsCount: 2,
    roleName: null,
    starterPostExcerpt: 'Welcome to the challenge.',
    title: 'Welcome to React Component Library Development Challenge',
    unread: true,
    updatedAt: '2026-06-07T10:15:00.000Z',
    viewsCount: 48,
    watching: true,
}

const discussion: ForumTopicSummary = {
    ...announcement,
    authorHandle: 'PereViki',
    authorMemberId: '3',
    id: 'topic-2',
    isAnnouncement: false,
    latestActivity: null,
    postsCount: 1,
    title: 'TypeScript Interface Definitions - Need Clarification',
    unread: false,
}

const starterPost: ForumPost = {
    authorHandle: 'DaraK',
    authorIsCopilot: true,
    authorMemberId: '1',
    authorPostsCount: 123,
    content: 'Welcome **competitors**.',
    createdAt: '2026-06-06T00:05:00.000Z',
    deleted: false,
    id: 'post-1',
    parentId: 'topic-1',
    parentType: 'TOPIC',
    replies: [{
        authorHandle: 'Yoki',
        authorIsCopilot: false,
        authorMemberId: '2',
        authorPostsCount: 12,
        content: 'Thanks for the clarification.',
        createdAt: '2026-06-07T10:15:00.000Z',
        deleted: false,
        id: 'post-2',
        parentId: 'post-1',
        parentType: 'POST',
        replies: [],
        thumbsDownCount: 4,
        thumbsUpCount: 3,
        topicId: 'topic-1',
        updatedAt: '2026-06-07T10:15:00.000Z',
        viewerReaction: null,
    }],
    thumbsDownCount: 1,
    thumbsUpCount: 2,
    topicId: 'topic-1',
    updatedAt: '2026-06-06T00:05:00.000Z',
    viewerReaction: 'THUMBS_UP',
}

const forumStyles = readFileSync(`${__dirname}/ChallengeForum.module.scss`, 'utf8')

describe('ChallengeForum', () => {
    it('highlights hovered topic cards without underlining the title or adding a shadow', () => {
        const cardStyles = forumStyles.match(/\.topicCard \{[\s\S]*?\n\}/)?.[0]
        const titleStyles = forumStyles.match(/\.topicTitle \{[\s\S]*?\n\}/)?.[0]

        expect(cardStyles)
            .toMatch(/&:hover\s*\{\s*border-color: #007d79;\s*\}/)
        expect(cardStyles)
            .not.toMatch(/text-decoration|box-shadow/)
        expect(titleStyles)
            .not.toContain('&:hover')
        expect(titleStyles)
            .toMatch(/&:focus-visible\s*\{[^}]*text-decoration: underline;/)
    })

    beforeEach(() => {
        jest.clearAllMocks()
        mockCreateForumPost.mockResolvedValue({ id: 'post-3' })
        mockCreateForumTopic.mockResolvedValue({
            starterPost: { id: 'post-3' },
            topic: { id: 'topic-3' },
        })
        mockMarkForumTopicRead.mockResolvedValue(undefined)
        mockGetForumTopicDetail.mockResolvedValue(topicDetail)
        mockSetForumPostReaction.mockResolvedValue({
            postId: 'post-1',
            thumbsDownCount: 1,
            thumbsUpCount: 1,
            viewerReaction: null,
        })
        mockSetForumTopicWatching.mockResolvedValue({ watching: false })
        listError = undefined
        memberProfiles = [{
            handle: 'DaraK',
            photoURL: 'https://cdn.example/darak.png',
            userId: '1',
        }]
        topicCollection = {
            data: [announcement, discussion],
            sourceTotalCount: 2,
            truncated: false,
        }
        topicDetail = { posts: [starterPost], topic: announcement }
        mockGetForumTopicDetail.mockResolvedValue(topicDetail)
        forumWatching = true
        watchError = undefined
        mockSetChallengeForumWatching.mockReset()
        mockMutateForumWatch.mockReset()
        mockMutateTopics.mockReset()
        mockUseSWR.mockImplementation((key: unknown) => {
            if (Array.isArray(key) && key[0] === 'opportunities:forum-watch') {
                return {
                    data: forumWatching === undefined ? undefined : {
                        challengeId: 'challenge-id', memberId: '10', watching: forumWatching,
                    },
                    error: watchError,
                    isValidating: false,
                    mutate: mockMutateForumWatch,
                }
            }

            if (Array.isArray(key) && key[0] === 'opportunities:forum-topics') {
                return {
                    data: topicCollection,
                    error: listError,
                    isValidating: false,
                    mutate: mockMutateTopics,
                }
            }

            if (Array.isArray(key) && key[0] === 'opportunities:forum-topic') {
                return {
                    data: topicDetail,
                    error: undefined,
                    isValidating: false,
                    mutate: jest.fn(),
                }
            }

            if (Array.isArray(key) && key[0] === 'opportunities:forum-members') {
                return {
                    data: memberProfiles,
                    error: undefined,
                    isValidating: false,
                    mutate: jest.fn(),
                }
            }

            return {
                data: undefined,
                error: undefined,
                isValidating: false,
                mutate: jest.fn(),
            }
        })
    })

    it('shows an approved archive without topic creation controls', () => {
        render(<ChallengeForum
            challenge={{ id: '0b11e0fd-3e2d-46dc-8f7b-27c9f49d63cb', name: 'Marathon Match 167' }}
            memberId='10'
        />)
        expect(screen.getByText('This completed match’s forum is read-only.'))
            .toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Create new topic/ })).not.toBeInTheDocument()
    })

    it('keeps archived posts read-only for their author with administrator delete permission', () => {
        const original = topicDetail as ForumTopicDetail
        const detail = { ...original, topic: { ...original.topic, readOnly: true } }
        render(<ForumTopicView
            canDeletePosts
            detail={detail}
            memberId={detail.posts[0].authorMemberId}
            onBack={jest.fn()}
            onChanged={jest.fn()}
            profilesByMemberId={new Map()}
        />)
        for (const name of ['Reply', 'Quote', 'Edit', 'Delete', 'Post comment']) {
            expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
        }

        expect(screen.getByText('This completed match’s forum is read-only.'))
            .toBeInTheDocument()
        for (const button of screen.getAllByRole('button', { name: /thumbs (up|down)/ })) {
            expect(button)
                .toBeDisabled()
        }
    })

    it('keeps guest threads read-only and routes replies and reactions to sign in', () => {
        const onSignIn = jest.fn()
        render(<ForumTopicView
            canDeletePosts={false}
            contentOnly
            detail={topicDetail as ForumTopicDetail}
            memberId=''
            onBack={jest.fn()}
            onChanged={jest.fn()}
            onSignIn={onSignIn}
            profilesByMemberId={new Map()}
        />)
        expect(screen.queryByRole('button', { name: 'Post comment' })).not.toBeInTheDocument()
        fireEvent.click(screen.getAllByRole('button', { name: 'Reply' })[0])
        fireEvent.click(screen.getAllByRole('button', { name: /Add thumbs up/ })[0])
        expect(onSignIn)
            .toHaveBeenCalledTimes(2)
        expect(mockCreateForumPost).not.toHaveBeenCalled()
        expect(mockSetForumPostReaction).not.toHaveBeenCalled()
    })

    it('renders Figma topic controls, truthful metrics, local search, and filters', () => {
        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)

        expect(screen.getByRole('heading', { name: 'Challenge Forum' }))
            .toBeInTheDocument()
        expect(screen.getByRole('button', { name: /Create new topic/ }))
            .toBeInTheDocument()
        expect(screen.getByRole('button', { name: announcement.title }))
            .toBeInTheDocument()
        expect(screen.getByText('1 new topic'))
            .toBeInTheDocument()

        fireEvent.change(screen.getByPlaceholderText('Search'), { target: { value: 'typescript' } })
        expect(screen.queryByRole('button', { name: announcement.title }))
            .not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: discussion.title }))
            .toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Reset all' }))
        fireEvent.click(screen.getByRole('radio', { name: 'Announcements' }))
        expect(screen.getByRole('button', { name: announcement.title }))
            .toBeInTheDocument()
        expect(screen.queryByRole('button', { name: discussion.title }))
            .not.toBeInTheDocument()
    })

    it('unwatches an empty forum and displays the saved preference', async () => {
        topicCollection = { data: [], sourceTotalCount: 0, truncated: false }
        const saved = { challengeId: 'challenge-id', memberId: '10', watching: false }
        mockSetChallengeForumWatching.mockResolvedValue(saved)
        const view = render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
        const button = screen.getByRole('button', { name: 'Unwatch forum' })
        expect(button)
            .toHaveAttribute('aria-pressed', 'true')
        fireEvent.click(button)
        await waitFor(() => expect(mockMutateForumWatch)
            .toHaveBeenCalledWith(saved, false))
        expect(mockSetChallengeForumWatching)
            .toHaveBeenCalledWith('challenge-id', false)
        forumWatching = false
        view.rerender(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
        expect(screen.getByRole('button', { name: 'Watch forum' }))
            .toHaveAttribute('aria-pressed', 'false')
        fireEvent.click(screen.getByRole('button', { name: 'Watch forum' }))
        await waitFor(() => expect(mockSetChallengeForumWatching)
            .toHaveBeenCalledWith('challenge-id', true))
    })

    it('refreshes topic watches after forum toggles and orders the two overview actions', async () => {
        mockSetChallengeForumWatching.mockResolvedValue({
            challengeId: 'challenge-id', memberId: '10', watching: false,
        })
        const props = {
            canCreateAnnouncements: true, challenge: { id: 'challenge-id', name: 'Challenge' }, memberId: '10',
        }
        const view = render(<ChallengeForum {...props} />)
        const create = screen.getByRole('button', { name: 'Create new topic' })
        const unwatch = screen.getByRole('button', { name: 'Unwatch forum' })
        expect(create.nextElementSibling)
            .toBe(unwatch)
        expect(unwatch.nextElementSibling)
            .toBeNull()
        expect(unwatch.querySelector('img'))
            .toHaveAttribute('src', 'watched.svg')
        expect(screen.queryByRole('button', { name: 'Create announcement' })).not.toBeInTheDocument()
        await act(async () => fireEvent.click(unwatch))
        expect(mockMutateTopics)
            .toHaveBeenCalledTimes(1)
        forumWatching = false
        view.rerender(<ChallengeForum {...props} />)
        const watch = screen.getByRole('button', { name: 'Watch forum' })
        expect(watch.querySelector('img'))
            .toHaveAttribute('src', '74494.svg')
        mockSetChallengeForumWatching.mockResolvedValue({ challengeId: 'challenge-id', memberId: '10', watching: true })
        await act(async () => fireEvent.click(watch))
        expect(mockMutateTopics)
            .toHaveBeenCalledTimes(2)
    })

    it('preserves the watch preference when saving fails', async () => {
        mockSetChallengeForumWatching.mockRejectedValue(new Error('Unable to save preference'))
        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
        fireEvent.click(screen.getByRole('button', { name: 'Unwatch forum' }))
        await screen.findByText('Unable to save preference')
        expect(mockMutateForumWatch).not.toHaveBeenCalled()
        expect(mockMutateTopics).not.toHaveBeenCalled()
        expect(screen.getByRole('button', { name: 'Unwatch forum' }))
            .toBeEnabled()
    })

    it('disables the watch control while its preference is loading or unavailable', () => {
        forumWatching = undefined
        const view = render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
        expect(screen.getByRole('button', { name: 'Watch forum' }))
            .toBeDisabled()
        watchError = new Error('Unavailable')
        view.rerender(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
        expect(screen.getByRole('button', { name: 'Watch forum' }))
            .toBeDisabled()
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        expect(mockMutateForumWatch)
            .toHaveBeenCalled()
    })

    it('uses the API source total for topic counters', () => {
        topicCollection = {
            data: [announcement, discussion],
            sourceTotalCount: 4,
            truncated: true,
        }

        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)

        expect(screen.getByText('4 topics'))
            .toBeInTheDocument()
    })

    it('opens an embedded post tree and keeps replies and comments in-page', async () => {
        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
        await act(async () => fireEvent.click(screen.getByRole('button', { name: announcement.title })))

        expect(screen.getByRole('button', { name: announcement.title }))
            .toBeInTheDocument()
        expect(screen.getByText('Welcome **competitors**.'))
            .toBeInTheDocument()
        expect(screen.getByText('Thanks for the clarification.'))
            .toBeInTheDocument()
        expect(screen.getAllByText('Author'))
            .toHaveLength(2)
        expect(screen.getByText('Copilot'))
            .toBeInTheDocument()
        expect(screen.getAllByRole('button', { name: 'Reply' }))
            .toHaveLength(2)
        fireEvent.change(screen.getByPlaceholderText('Type here'), {
            target: { value: 'A new in-page comment' },
        })
        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Post comment' })))

        await waitFor(() => expect(mockCreateForumPost)
            .toHaveBeenCalledWith('topic-1', { content: 'A new in-page comment' }))
        expect(mockMarkForumTopicRead)
            .toHaveBeenCalledWith('topic-1')
    })

    it('resets the viewport when a topic is opened and closed', async () => {
        const scrollTo = jest.spyOn(window, 'scrollTo')
            .mockImplementation()

        try {
            render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
            expect(scrollTo)
                .not.toHaveBeenCalled()

            await act(async () => fireEvent.click(screen.getByRole('button', { name: announcement.title })))
            expect(scrollTo)
                .toHaveBeenCalledWith({ left: 0, top: 0 })

            scrollTo.mockClear()
            // Inside a discussion the same accessible name belongs to the back control.
            await act(async () => fireEvent.click(screen.getByRole('button', { name: announcement.title })))
            expect(scrollTo)
                .toHaveBeenCalledWith({ left: 0, top: 0 })
            expect(screen.getByRole('button', { name: /Create new topic/ }))
                .toBeInTheDocument()
        } finally {
            scrollTo.mockRestore()
        }
    })

    describe('shared links', () => {
        const writeText = jest.fn()

        beforeEach(() => {
            writeText.mockResolvedValue(undefined)
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
            window.history.replaceState(
                {},
                '',
                '/opportunities/challenge/challenge-id?source=listing&tab=forum#challenge',
            )
        })

        afterEach(() => {
            delete (navigator as { clipboard?: Clipboard }).clipboard
            window.history.replaceState({}, '', '/')
        })

        it('copies topic and message links for the current challenge page', async () => {
            render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
            const card = screen.getByRole('button', { name: announcement.title })
                .closest('article') as HTMLElement
            await act(async () => fireEvent.click(within(card)
                .getByRole('button', { name: 'Copy link' })))

            expect(writeText)
                .toHaveBeenCalledWith(
                    'http://localhost/opportunities/challenge/challenge-id?tab=forum&topicId=topic-1',
                )
            expect(mockToastSuccess)
                .toHaveBeenCalledWith('Topic link copied.')

            await act(async () => fireEvent.click(screen.getByRole('button', { name: announcement.title })))
            const reply = screen.getByText('Thanks for the clarification.')
                .closest('article') as HTMLElement
            await act(async () => fireEvent.click(within(reply)
                .getByRole('button', { name: 'Copy link' })))

            expect(writeText)
                .toHaveBeenLastCalledWith(
                    'http://localhost/opportunities/challenge/challenge-id?tab=forum&topicId=topic-1&postId=post-2',
                )
            expect(mockToastSuccess)
                .toHaveBeenLastCalledWith('Message link copied.')
        })

        it('reports a rejected or unavailable clipboard without leaving the forum', async () => {
            writeText.mockRejectedValue(new Error('Denied'))
            render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
            await act(async () => fireEvent.click(screen.getAllByRole('button', { name: 'Copy link' })[0]))

            expect(mockToastError)
                .toHaveBeenCalledWith('Unable to copy the link.')

            delete (navigator as { clipboard?: Clipboard }).clipboard
            await act(async () => fireEvent.click(screen.getAllByRole('button', { name: 'Copy link' })[0]))

            expect(mockToastError)
                .toHaveBeenLastCalledWith('Clipboard access is unavailable in this browser.')
            expect(mockToastSuccess).not.toHaveBeenCalled()
        })

        it('opens a linked topic, then scrolls to and highlights its linked message', async () => {
            const scrollIntoView = jest.fn()
            Element.prototype.scrollIntoView = scrollIntoView
            const onTopicChange = jest.fn()

            try {
                render(
                    <ChallengeForum
                        challenge={{ id: 'challenge-id', name: 'Challenge' }}
                        memberId='10'
                        onTopicChange={onTopicChange}
                        postId='post-2'
                        topicId='topic-1'
                    />,
                )
                const reply = screen.getByText('Thanks for the clarification.')
                    .closest('article') as HTMLElement

                expect(reply)
                    .toHaveClass('linkedPost')
                expect(screen.getByText('Welcome **competitors**.')
                    .closest('article'))
                    .not.toHaveClass('linkedPost')
                expect(scrollIntoView)
                    .toHaveBeenCalledTimes(1)
                expect(scrollIntoView.mock.instances[0])
                    .toBe(reply)
                expect(mockMarkForumTopicRead)
                    .toHaveBeenCalledWith('topic-1')
                await waitFor(() => expect(mockMutateTopics)
                    .toHaveBeenCalled())
                expect(onTopicChange).not.toHaveBeenCalled()

                // Inside a discussion the topic title belongs to the back control.
                await act(async () => fireEvent.click(screen.getByRole('button', { name: announcement.title })))
                expect(onTopicChange)
                    .toHaveBeenLastCalledWith(undefined)

                await act(async () => fireEvent.click(screen.getByRole('button', { name: announcement.title })))
                expect(onTopicChange)
                    .toHaveBeenLastCalledWith('topic-1')
                expect(screen.getByText('Thanks for the clarification.')
                    .closest('article'))
                    .not.toHaveClass('linkedPost')
                expect(scrollIntoView)
                    .toHaveBeenCalledTimes(1)
            } finally {
                delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
            }
        })
    })

    it('creates a challenge topic without leaving Opportunities', async () => {
        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
        fireEvent.click(screen.getByRole('button', { name: /Create new topic/ }))
        expect(screen.queryByRole('checkbox', { name: /Post as announcement/ }))
            .not.toBeInTheDocument()
        fireEvent.change(screen.getByPlaceholderText(/clear, descriptive title/), {
            target: { value: 'Clarify the API contract' },
        })
        fireEvent.change(screen.getByPlaceholderText(/Describe your question/), {
            target: { value: 'Can the maintainers clarify the response type?' },
        })
        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Create topic' })))

        await waitFor(() => expect(mockCreateForumTopic)
            .toHaveBeenCalledWith({
                challengeId: 'challenge-id',
                content: 'Can the maintainers clarify the response type?',
                title: 'Clarify the API contract',
            }))
    })

    it('includes an uploaded XML download link when creating a topic', async () => {
        const markdown = '[document.xml](<https://cdn.example/document>)'
        mockUploadForumAttachment.mockResolvedValue(markdown)
        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
        fireEvent.click(screen.getByRole('button', { name: /Create new topic/ }))
        fireEvent.change(screen.getByLabelText('Topic Title'), { target: { value: 'XML attachment' } })
        fireEvent.change(screen.getByLabelText('Topic Content'), { target: { value: 'See attached.' } })

        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Attachment' })))
        expect(mockUploadForumAttachment)
            .toHaveBeenCalledWith()
        expect(screen.getByLabelText('Topic Content'))
            .toHaveValue(`See attached.\n${markdown}`)
        expect(screen.queryByRole('alert'))
            .not.toBeInTheDocument()
        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Create topic' })))
        expect(mockCreateForumTopic)
            .toHaveBeenCalledWith({
                challengeId: 'challenge-id',
                content: `See attached.\n${markdown}`,
                title: 'XML attachment',
            })
    })

    it('edits topic titles and starter content in an in-app modal', async () => {
        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='1' />)

        await act(async () => fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0]))
        await waitFor(() => expect(screen.getByRole('heading', { name: 'Edit topic' }))
            .toBeInTheDocument())
        fireEvent.change(screen.getByLabelText('Topic Title'), {
            target: { value: 'Updated announcement' },
        })
        fireEvent.change(screen.getByLabelText('Topic Content'), {
            target: { value: 'Updated **formatted** content.' },
        })
        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save changes' })))

        expect(mockUpdateForumTopic)
            .toHaveBeenCalledWith('topic-1', 'Updated announcement')
        expect(mockUpdateForumPost)
            .toHaveBeenCalledWith('post-1', 'Updated **formatted** content.')
    })

    it('allows only an administrator to delete a topic inside the application', async () => {
        const ownerView = render(
            <ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='1' />,
        )
        expect(screen.queryByRole('button', { name: 'Delete' }))
            .not.toBeInTheDocument()
        ownerView.unmount()

        render(
            <ChallengeForum
                canDeleteTopics
                challenge={{ id: 'challenge-id', name: 'Challenge' }}
                memberId='10'
            />,
        )

        fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
        expect(screen.getByRole('dialog', { name: 'Delete topic?' }))
            .toBeInTheDocument()
        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Delete topic' })))

        expect(mockDeleteForumTopic)
            .toHaveBeenCalledWith('topic-1')
    })

    it('allows only an administrator to delete a post while preserving author editing', async () => {
        const ownerView = render(
            <ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='1' />,
        )
        await act(async () => fireEvent.click(screen.getByRole('button', { name: announcement.title })))
        expect(screen.getByRole('button', { name: 'Edit' }))
            .toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Delete' }))
            .not.toBeInTheDocument()
        ownerView.unmount()

        render(
            <ChallengeForum
                canDeleteTopics
                challenge={{ id: 'challenge-id', name: 'Challenge' }}
                memberId='10'
            />,
        )
        await act(async () => fireEvent.click(screen.getByRole('button', { name: announcement.title })))
        fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
        expect(screen.getByRole('dialog', { name: 'Delete comment?' }))
            .toBeInTheDocument()
        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Delete comment' })))

        expect(mockDeleteForumPost)
            .toHaveBeenCalledWith('post-1')
    })

    it('lets an administrator create a challenge announcement', async () => {
        render(
            <ChallengeForum
                canCreateAnnouncements
                challenge={{ id: 'challenge-id', name: 'Challenge' }}
                memberId='10'
            />,
        )
        expect(screen.queryByRole('button', { name: /Create announcement/ })).not.toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', { name: /Create new topic/ }))
        expect(screen.getByRole('checkbox', { name: /Post as announcement/ }))
            .not.toBeChecked()
        fireEvent.click(screen.getByRole('checkbox', { name: /Post as announcement/ }))
        fireEvent.change(screen.getByPlaceholderText(/clear, descriptive title/), {
            target: { value: 'Submission deadline extended' },
        })
        fireEvent.change(screen.getByPlaceholderText(/Describe your question/), {
            target: { value: 'The submission deadline is now Friday at 18:00 UTC.' },
        })
        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Create topic' })))

        await waitFor(() => expect(mockCreateForumTopic)
            .toHaveBeenCalledWith({
                challengeId: 'challenge-id',
                content: 'The submission deadline is now Friday at 18:00 UTC.',
                isAnnouncement: true,
                title: 'Submission deadline extended',
            }))
    })

    it('shows comment validation next to the editor', async () => {
        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
        await act(async () => fireEvent.click(screen.getByRole('button', { name: announcement.title })))

        fireEvent.click(screen.getByRole('button', { name: 'Post comment' }))

        const alert = await screen.findByRole('alert')
        expect(alert)
            .toHaveTextContent('Write a comment before posting.')
        expect(screen.getByPlaceholderText('Type here')
            .closest('form')
            ?.contains(alert))
            .toBe(true)
    })

    it('offers the Figma comment toolbar for size, alignment, files, tables, mentions and expand', async () => {
        mockUploadForumAttachment.mockResolvedValue('[brief.pdf](<https://cdn.example/brief.pdf>)')
        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
        await act(async () => fireEvent.click(screen.getByRole('button', { name: announcement.title })))

        const textarea = screen.getByPlaceholderText('Type here') as HTMLTextAreaElement
        const toolbar = within(screen.getByRole('toolbar', { name: 'Markdown formatting' }))
        const applyToDraft = (value: string, caret: number, apply: () => void): string => {
            fireEvent.change(textarea, { target: { value } })
            textarea.setSelectionRange(caret, value.length)
            apply()
            return textarea.value
        }

        const clickTool = (name: string) => (): void => {
            fireEvent.click(toolbar.getByRole('button', { name }))
        }

        expect(applyToDraft('Big', 0, () => fireEvent.change(
            toolbar.getByRole('combobox', { name: 'Text size' }),
            { target: { value: '20' } },
        )))
            .toBe('<span data-forum-size="20">Big</span>')
        expect(toolbar.getAllByRole('button', { name: /^Align (left|center|right)$/ }))
            .toHaveLength(3)
        expect(applyToDraft('Centered', 0, clickTool('Align center')))
            .toBe('<p align="center">Centered</p>')
        expect(applyToDraft('Results', 7, clickTool('Table')))
            .toBe('Results\n| Column | Column |\n| --- | --- |\n|  |  |\n')
        expect(applyToDraft('Thanks ', 7, clickTool('Mention member')))
            .toBe('Thanks @')

        await act(async () => clickTool('Attachment')())
        await waitFor(() => expect(textarea.value)
            .toBe('Thanks @\n[brief.pdf](<https://cdn.example/brief.pdf>)'))
        expect(mockUploadForumAttachment)
            .toHaveBeenCalledWith()

        const expand = toolbar.getByRole('button', { name: 'Expand editor' })
        fireEvent.click(expand)
        expect(expand)
            .toHaveAttribute('aria-pressed', 'true')
        expect(textarea.closest('.expandedEditor'))
            .not.toBeNull()
    })

    it('groups the shared comment toolbar like the Figma editor outside the public forums app', () => {
        const sharedStyles = forumStyles.split(':global(.forums-app)')[0]
        expect(sharedStyles)
            .toContain('button:nth-of-type(5), button:nth-of-type(11), button:nth-of-type(13), button:nth-of-type(20)')
        expect(sharedStyles)
            .toContain("url('../assets/forums/1e461.svg')")
    })

    it('toggles topic watches through forums-api-v6', async () => {
        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
        await act(async () => fireEvent.click(screen.getAllByRole('button', { name: 'Watched' })[0]))

        await waitFor(() => expect(mockSetForumTopicWatching)
            .toHaveBeenCalledWith('topic-1', false))
    })

    it('keeps selected reactions transparent without changing button spacing', () => {
        const activeStyles = forumStyles.match(/\.postActions button\.reactionActive\s*\{[^}]*\}/)?.[0]

        expect(activeStyles)
            .toBeDefined()
        expect(activeStyles)
            .not.toMatch(/background|border-radius|padding/)
    })

    it('shows shared reaction counts and toggles or switches the current member reaction', async () => {
        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
        await act(async () => fireEvent.click(screen.getByRole('button', { name: announcement.title })))

        const selectedThumbsUp = screen.getByRole('button', { name: 'Remove thumbs up (2)' })
        expect(selectedThumbsUp)
            .toHaveAttribute('aria-pressed', 'true')
        expect(selectedThumbsUp)
            .toHaveClass('reactionActive')
        expect(selectedThumbsUp.querySelector('img'))
            .toHaveAttribute('src', activeUp)
        expect(screen.getByRole('button', { name: 'Add thumbs down (1)' }))
            .toHaveAttribute('aria-pressed', 'false')
        expect(screen.getByRole('button', { name: 'Add thumbs up (3)' }))
            .toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Add thumbs up (3)' })
            .querySelector('img'))
            .toHaveAttribute('src', up)
        expect(screen.getByRole('button', { name: 'Add thumbs down (4)' }))
            .toBeInTheDocument()

        await act(async () => fireEvent.click(selectedThumbsUp))
        await waitFor(() => expect(mockSetForumPostReaction)
            .toHaveBeenCalledWith('post-1', undefined))

        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Add thumbs down (1)' })))
        await waitFor(() => expect(mockSetForumPostReaction)
            .toHaveBeenCalledWith('post-1', 'THUMBS_DOWN'))
    })

    it('keeps legacy topic summaries usable while the enriched API rolls out', () => {
        topicCollection = {
            data: [{
                ...announcement,
                participants: undefined,
                participantsCount: undefined,
                viewsCount: undefined,
                watching: undefined,
            } as unknown as ForumTopicSummary],
            sourceTotalCount: 1,
            truncated: false,
        }

        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)

        expect(screen.getByRole('button', { name: announcement.title }))
            .toBeInTheDocument()
        expect(screen.getByLabelText('Participants: DaraK, Yoki'))
            .toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Watch' }))
            .toBeInTheDocument()
    })

    it('uses public member photos with an initials fallback when an image fails', () => {
        const { container }: RenderResult = render(
            <ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />,
        )
        const profileImage = container.querySelector<HTMLImageElement>(
            'img[src="https://cdn.example/darak.png"]',
        )

        expect(profileImage)
            .toBeInTheDocument()
        const avatar = profileImage?.parentElement
        fireEvent.error(profileImage as HTMLImageElement)
        expect(avatar)
            .toHaveTextContent('D')
        expect(mockUseSWR.mock.calls.some(call => (
            Array.isArray(call[0]) && call[0][0] === 'opportunities:forum-members'
        )))
            .toBe(true)
    })

    it('preserves the external forum when authenticated reads fail or are unavailable', () => {
        listError = new Error('unavailable')
        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)

        expect(screen.getByRole('heading', { name: 'Forum temporarily unavailable' }))
            .toBeInTheDocument()
        expect(screen.getByRole('link', { name: /Open legacy forum/ }))
            .toHaveAttribute('href', 'https://forum.example/challenge')
    })

    it('does not attempt an authenticated embed for signed-out members', () => {
        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} />)

        expect(screen.getByText(/Sign in to read and join this challenge discussion/))
            .toBeInTheDocument()
        expect(mockUseSWR.mock.calls[0][0])
            .toBeUndefined()
    })

    it('shows an edit timestamp for changed starter posts and replies only', async () => {
        const editedAt = '2026-06-08T12:30:00.000Z'
        topicDetail = {
            posts: [{
                ...starterPost,
                replies: [{ ...starterPost.replies[0], updatedAt: editedAt }],
                updatedAt: editedAt,
            }],
            topic: announcement,
        }
        const { container }: RenderResult = render(
            <ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />,
        )
        await act(async () => fireEvent.click(container.querySelector('.topicOverlay') as HTMLButtonElement))
        expect(screen.getAllByText(/^Edited:/))
            .toHaveLength(2)
        screen.getAllByText(/^Edited:/)
            .forEach(label => {
                const timestamp = label.closest('time')
                expect(timestamp)
                    .toHaveAttribute('datetime', editedAt)
                expect(timestamp)
                    .toHaveTextContent(formatForumDate(editedAt))
            })
    })

    it('does not mark unchanged posts as edited', async () => {
        const { container }: RenderResult = render(
            <ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />,
        )
        await act(async () => fireEvent.click(container.querySelector('.topicOverlay') as HTMLButtonElement))
        expect(screen.queryByText(/^Edited:/))
            .not.toBeInTheDocument()
    })

    it('opens the topic when the upper card is clicked, keeping the footer for actions', async () => {
        const { container }: RenderResult = render(
            <ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />,
        )

        const overlay = container.querySelector('.topicOverlay') as HTMLButtonElement
        expect(overlay)
            .toBeInTheDocument()
        expect(overlay)
            .toHaveAttribute('aria-hidden', 'true')
        expect(overlay)
            .toHaveAttribute('tabindex', '-1')

        await act(async () => fireEvent.click(overlay))

        expect(screen.getByText('Welcome **competitors**.'))
            .toBeInTheDocument()
    })

    it('keeps the footer actions and member links above the topic card overlay', () => {
        const overlayBlock = (forumStyles.match(/\.topicOverlay\s*\{[\s\S]*?\n\}/) ?? [''])[0]
        const footerBlock = (forumStyles.match(/\.topicFooter\s*\{[\s\S]*?\n\}/) ?? [''])[0]
        expect(overlayBlock)
            .toContain('z-index: 1')
        expect(footerBlock)
            .toContain('z-index: 2')
    })

    it('shows unread new topics as the Figma red chip and read ones as a neutral chip', () => {
        const { unmount }: RenderResult = render(
            <ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />,
        )

        expect(screen.getByText('1 new topic'))
            .toHaveClass('newCount', 'hasUnread')

        unmount()
        topicCollection = {
            data: [{ ...announcement, unread: false }, discussion],
            sourceTotalCount: 2,
            truncated: false,
        }
        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)

        expect(screen.getByText('0 new topics'))
            .not.toHaveClass('hasUnread')

        const unreadBlock = (forumStyles.match(/\.newCount\.hasUnread\s*\{[^}]*\}/) ?? [''])[0]
        expect(unreadBlock)
            .toContain('background: #c1294f;')
        expect(unreadBlock)
            .toContain('border: 1px solid #a21035;')
        expect(unreadBlock)
            .toContain('color: #fff;')
        expect(forumStyles)
            .not.toMatch(/\.newCount[^{]*::after/)
    })

    it('matches the Figma desktop forum geometry and core tokens', () => {
        expect(forumStyles)
            .toContain('grid-template-columns: 281px minmax(0, 895px);')
        expect(forumStyles)
            .toContain('gap: 24px;')
        expect(forumStyles)
            .toContain('color: #161616;')
        expect(forumStyles)
            .toContain('background: #007d79;')
        expect(forumStyles)
            .toContain('color: #f2c900;')
        expect(forumStyles)
            .not.toContain('#8d8d8d')
    })

    it('omits the empty tag row so an untagged title starts the card', () => {
        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)

        const taggedCard = screen.getByRole('button', { name: announcement.title })
            .closest('article') as HTMLElement
        const untaggedCard = screen.getByRole('button', { name: discussion.title })
            .closest('article') as HTMLElement

        expect(taggedCard.querySelector('.tags'))
            .toBeInTheDocument()
        expect(untaggedCard.querySelector('.tags'))
            .not.toBeInTheDocument()
        expect(untaggedCard.querySelector('.topicMain')?.firstElementChild)
            .toHaveClass('topicTitle')
        expect(forumStyles)
            .not.toMatch(/\.tags \{[^}]*min-height/)
    })

    it('stacks earlier participant avatars above later ones', () => {
        render(
            <ParticipantGroup
                participants={[
                    { handle: 'DaraK', memberId: '1' },
                    { handle: 'Yoki', memberId: '2' },
                    { handle: 'PereViki', memberId: '3' },
                ]}
                profilesByMemberId={new Map()}
                total={3}
            />,
        )

        expect(screen.getAllByRole('link')
            .map(link => [link.getAttribute('title'), Number(link.style.zIndex)]))
            .toEqual([['DaraK', 4], ['Yoki', 3], ['PereViki', 2]])
    })

    it('renders Topic info with bold metric labels and Material icons', async () => {
        render(<ChallengeForum challenge={{ id: 'challenge-id', name: 'Challenge' }} memberId='10' />)
        await act(async () => fireEvent.click(screen.getByRole('button', { name: announcement.title })))

        const topicInfo = screen.getByRole('heading', { name: 'Topic info' })
            .closest('aside') as HTMLElement
        const author = topicInfo.querySelector('.topicInfoAuthor') as HTMLElement

        expect(['Posts:', 'Views:', 'Participants'].map(label => within(topicInfo)
            .getByText(label).tagName))
            .toEqual(['STRONG', 'STRONG', 'STRONG'])
        expect(topicInfo.querySelector('h2 img'))
            .toHaveAttribute('src', '3faa9.svg')
        expect(author.querySelector('.authorBadge img'))
            .toHaveAttribute('src', '1bd8b.svg')
        expect(forumStyles)
            .toMatch(/\.topicInfoAuthor \{[^}]*margin-top: 24px;/)
    })

    it('shows the reaction divider only when post actions follow it', () => {
        const renderThread = (locked: boolean): RenderResult => render(
            <ForumTopicView
                canDeletePosts={false}
                detail={{
                    posts: [{ ...starterPost, authorMemberId: '9', replies: [] }],
                    topic: { ...announcement, locked },
                }}
                memberId='10'
                onBack={jest.fn()}
                onChanged={jest.fn()}
                profilesByMemberId={new Map()}
            />,
        )

        const openThread = renderThread(false)
        expect(openThread.container.querySelector('.postActionDivider'))
            .toBeInTheDocument()
        openThread.unmount()

        expect(renderThread(true).container.querySelector('.postActionDivider'))
            .not.toBeInTheDocument()
    })

    it('keeps thread tags readable and the left rail borderless', () => {
        expect(forumStyles)
            .toMatch(/> span\.newPost \{\s*background: #ffe5ec;\s*color: #c1294f;/)
        expect(forumStyles)
            .toMatch(/\.postIdentity \{[\s\S]*?> span:not\(\.member\) \{[^}]*color: #161616;/)
        expect(forumStyles)
            .toMatch(/\.overview,\s*\.filters,\s*\.discussionInfo,\s*\.topicInfo \{\s*border: 0;/)
    })
})

describe('forum presentation helpers', () => {
    it('flattens nested replies without losing their depth', () => {
        expect(flattenForumPosts([starterPost])
            .map(item => [item.post.id, item.depth]))
            .toEqual([['post-1', 0], ['post-2', 1]])
    })

    it('orders comments and replies from oldest to newest without mutating API data', () => {
        const newest = {
            ...starterPost,
            createdAt: '2026-06-08T00:00:00.000Z',
            id: 'post-newest',
            replies: [
                {
                    ...starterPost.replies[0],
                    createdAt: '2026-06-10T00:00:00.000Z',
                    id: 'reply-newest',
                },
                {
                    ...starterPost.replies[0],
                    createdAt: '2026-06-09T00:00:00.000Z',
                    id: 'reply-oldest',
                },
            ],
        }
        const oldest = {
            ...starterPost,
            createdAt: '2026-06-07T00:00:00.000Z',
            id: 'post-oldest',
            replies: [],
        }
        const apiPosts = [newest, oldest]

        expect(flattenForumPosts(apiPosts)
            .map(item => [item.post.id, item.depth]))
            .toEqual([
                ['post-oldest', 0],
                ['post-newest', 0],
                ['reply-oldest', 1],
                ['reply-newest', 1],
            ])
        expect(apiPosts.map(post => post.id))
            .toEqual(['post-newest', 'post-oldest'])
    })

    it('handles absent and invalid forum dates safely', () => {
        expect(formatForumDate())
            .toBe('—')
        expect(formatForumDate('not-a-date'))
            .toBe('—')
    })

    it('normalizes list excerpts and wraps editor selections', () => {
        expect(plainForumExcerpt('Use **strong** [guidance](https://example.com).'))
            .toBe('Use strong guidance.')
        expect(wrapMarkdownSelection('hello world', 6, 11, '**', '**'))
            .toEqual({
                selectionEnd: 13,
                selectionStart: 8,
                value: 'hello **world**',
            })
    })

    it('continues ordered and unordered Markdown lists and exits an empty marker', () => {
        expect(continueMarkdownList('- first', 7, 7))
            .toEqual({
                selectionEnd: 10,
                selectionStart: 10,
                value: '- first\n- ',
            })
        expect(continueMarkdownList('3. third', 8, 8))
            .toEqual({
                selectionEnd: 12,
                selectionStart: 12,
                value: '3. third\n4. ',
            })
        expect(continueMarkdownList('intro\n- ', 8, 8))
            .toEqual({
                selectionEnd: 6,
                selectionStart: 6,
                value: 'intro\n',
            })
        expect(continueMarkdownList('plain text', 10, 10))
            .toBeUndefined()
    })

    it('maps public ratings to the August 2026 handle palette', () => {
        expect(forumRatingClass())
            .toBe('ratingGray')
        expect(forumRatingClass(1000))
            .toBe('ratingGreen')
        expect(forumRatingClass(1300))
            .toBe('ratingBlue')
        expect(forumRatingClass(1800))
            .toBe('ratingYellow')
        expect(forumRatingClass(2400))
            .toBe('ratingRed')
    })
})
