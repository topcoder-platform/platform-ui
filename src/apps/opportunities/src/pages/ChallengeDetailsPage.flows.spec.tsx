/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports, react/jsx-no-bind */
import { PropsWithChildren } from 'react'
import { readFileSync } from 'fs'
import '@testing-library/jest-dom'
import {
    fireEvent,
    render,
    screen,
    within,
    waitFor,
} from '@testing-library/react'
import {
    Link,
    MemoryRouter,
    Route,
    Routes,
    useLocation,
} from 'react-router-dom'
import { toast } from 'react-toastify'

import { ChallengeDetailsPage } from './ChallengeDetailsPage'
import { submissionAiWorkflowRunResult } from '../components/SubmissionAiReviewDetails'
import { getAllChallengeSubmissions, getChallengeSubmissions } from '../services'

const mockUseSWR = jest.fn()
const mockDeleteSubmission = jest.fn()
const mockGetSubmissionDownloadUrl = jest.fn()
const mockChallengeMutate = jest.fn()
const mockChallengeForumRender = jest.fn()
const mockMySubmissionCountMutate = jest.fn()
const mockSubmissionsMutate = jest.fn()
const mockRegister = jest.fn()
const mockRegistrationMutate = jest.fn()
const mockUnregister = jest.fn()
let mockProfile: { handle: string; roles?: string[]; userId: number } | undefined
let mockProfileInitialized: boolean
let mockRegistration: { id: string } | undefined
let mockTabAccessLoading: boolean
let mockRegistrationRemoved: boolean
let mockChallengeError: { message: string; status: number } | undefined
let mockChallenge: Record<string, unknown>
let mockAiWorkflowRuns: Record<string, Record<string, unknown>[]>
let mockAiWorkflowRunErrors: Record<string, Error>
let mockMemberProfiles: Record<string, unknown>[]
let mockMemberResource: { id: string; roleName?: string } | undefined
let mockMySubmissionCount: number | undefined
let mockForumTopics: {
    data: Array<{ unread: boolean }>
    sourceTotalCount: number
    truncated: boolean
} | undefined
let mockProjectResults: Record<string, unknown>[]
let mockPreviewSubmissions: Record<string, unknown>[]
let mockRegistrants: Record<string, unknown>[]
let mockReviewSummations: Record<string, unknown>[]
let mockSubmissions: Record<string, unknown>[]
let mockSubmissionsError: Error | undefined
let mockSubmissionsLoaded: boolean
let mockWinnerStats: Record<string, unknown>[]
const challengeDetailStyles = readFileSync(`${__dirname}/ChallengeDetailsPage.module.scss`, 'utf8')

jest.mock('../assets/winner-card-medal-1.svg', () => 'winner-card-medal-1')
jest.mock('../assets/winner-card-medal-2.svg', () => 'winner-card-medal-2')
jest.mock('../assets/winner-card-medal-3.svg', () => 'winner-card-medal-3')
jest.mock('./ChallengeDetailsPage.module.scss', () => ({
    __esModule: true,
    default: new Proxy({}, {
        get: (_target, property: string): string => property,
    }),
}))

jest.mock('swr', () => ({
    __esModule: true,
    default: (...args: unknown[]) => mockUseSWR(...args),
}))

jest.mock('react-toastify', () => ({
    toast: { error: jest.fn(), success: jest.fn() },
}))

jest.mock('~/libs/core', () => ({
    authUrlLogin: (url: string): string => `/login?retUrl=${encodeURIComponent(url)}`,
    getMemberStatsAsync: jest.fn(),
    recordAnalyticsEvent: jest.fn(),
    useProfileContext: () => ({
        initialized: mockProfileInitialized,
        isLoggedIn: !!mockProfile,
        profile: mockProfile,
    }),
}), { virtual: true })

jest.mock('~/libs/ui', () => {
    const Icon = (): JSX.Element => <svg />
    return {
        ConfirmModal: (props: PropsWithChildren<{
            action?: string
            onClose?: () => void
            onConfirm: () => void
            open: boolean
            title: string
        }>): JSX.Element => (
            props.open ? (
                <div aria-label={props.title} role='dialog'>
                    <div>{props.children}</div>
                    <button onClick={props.onClose} type='button'>Cancel</button>
                    <button onClick={props.onConfirm} type='button'>{props.action || 'Confirm'}</button>
                </div>
            ) : <></>
        ),
        IconOutline: new Proxy({}, { get: () => Icon }),
        LoadingSpinner: (): JSX.Element => <span>Loading</span>,
        Tooltip: jest.requireActual('../../../../libs/ui/lib/components/tooltip/Tooltip').default,
    }
}, { virtual: true })

jest.mock('../components', () => ({
    ChallengeDescription: (): JSX.Element => <div>Requirements content</div>,
    ChallengeDetailHeader: (props: {
        busy: boolean
        challenge: { task?: { isTask?: boolean }; type?: string | { name?: string } }
        hasSubmitted?: boolean
        isRegistered: boolean
        onRegister: () => void
        onSubmit: () => void
        onUnregister: () => Promise<void>
    }): JSX.Element => {
        const typeName = typeof props.challenge.type === 'string'
            ? props.challenge.type
            : props.challenge.type?.name
        const taskChallenge = typeName === 'Task' || props.challenge.task?.isTask === true
        return (
            <header>
                Challenge header
                {!taskChallenge && !props.isRegistered && (
                    <button onClick={props.onRegister} type='button'>Register</button>
                )}
                {!taskChallenge && props.isRegistered && (
                    <>
                        <button
                            disabled={props.busy || props.hasSubmitted}
                            onClick={props.onUnregister}
                            type='button'
                        >
                            Unregister
                        </button>
                        <button disabled={props.busy} onClick={props.onSubmit} type='button'>Submit a solution</button>
                    </>
                )}
            </header>
        )
    },
    ChallengeForum: (props: {
        canCreateAnnouncements?: boolean
        canDeleteTopics?: boolean
        onTopicChange?: (topicId?: string) => void
        postId?: string
        topicId?: string
    }): JSX.Element => {
        mockChallengeForumRender()
        return (
            <div>
                {props.canCreateAnnouncements ? 'Announcement forum content' : 'Forum content'}
                {props.canDeleteTopics ? ' with topic deletion' : ''}
                <span>{`Forum link: ${props.topicId ?? 'none'} / ${props.postId ?? 'none'}`}</span>
                <button onClick={() => props.onTopicChange?.('topic-2')} type='button'>Open forum topic-2</button>
                <button onClick={() => props.onTopicChange?.()} type='button'>Show forum topics</button>
            </div>
        )
    },
    ChallengeSidebar: (): JSX.Element => <aside />,
    ChallengeSubmissionUpload: (props: {
        onBack: () => void
        onSubmitted: () => void
        onUploadingChange: (uploading: boolean) => void
    }): JSX.Element => {
        const startUpload = (): void => props.onUploadingChange(true)
        const finishUpload = (): void => {
            props.onUploadingChange(false)
            props.onSubmitted()
        }

        return (
            <div>
                Submission upload form
                <button onClick={props.onBack} type='button'>Back to submissions</button>
                {/* eslint-disable-next-line react/jsx-no-bind */}
                <button onClick={startUpload} type='button'>Start mock upload</button>
                {/* eslint-disable-next-line react/jsx-no-bind */}
                <button onClick={finishUpload} type='button'>Finish mock upload</button>
            </div>
        )
    },
    ChallengeTermsModal: (props: {
        onClose: () => void
        onComplete: () => Promise<void>
        open: boolean
    }): JSX.Element => (
        props.open ? (
            <div aria-label='Challenge terms' role='dialog'>
                <button onClick={props.onComplete} type='button'>Complete terms</button>
                <button onClick={props.onClose} type='button'>Close terms</button>
            </div>
        ) : <></>
    ),
    extractTableOfContents: (): [] => [],
    isHtmlDescriptionFormat: (): boolean => false,
    MarathonDashboard: (): JSX.Element => <div>Challenge Activity</div>,
    OpportunityPagination: jest.requireActual('../components/OpportunityPagination').OpportunityPagination,
    ReportIssueModal: (): JSX.Element => <></>,
    SubmissionArtifactsModal: (props: {
        allowInternalArtifacts?: boolean
        completed?: boolean
        handle?: string
        onClose: () => void
        open: boolean
        submissionId?: string
    }): JSX.Element => (props.open ? (
        <div
            data-testid='artifacts-modal'
            data-completed={props.completed}
            data-internal={props.allowInternalArtifacts}
        >
            <span>{`Artifacts modal ${props.submissionId}`}</span>
            <span>{props.handle}</span>
            <button onClick={props.onClose} type='button'>Close artifacts</button>
        </div>
    ) : <></>),
    SubmissionHistoryModal: (props: {
        onOpenArtifacts?: (id: string) => void
        open: boolean
        submission?: { id: string }
    }): JSX.Element => (props.open ? (
        <div>
            <span>{`History modal ${props.submission?.id}`}</span>
            {props.onOpenArtifacts && (
                <button onClick={() => props.onOpenArtifacts?.('older-attempt')} type='button'>
                    View older artifacts
                </button>
            )}
        </div>
    ) : <></>),
}))

jest.mock('../components/challenge-card.utils', () => ({
    ...jest.requireActual('../components/challenge-card.utils'),
    challengeCatalogKey: (value?: string | { name?: string }): string => (
        typeof value === 'string' ? value : value?.name ?? ''
    )
        .toLowerCase()
        .replace(/[^a-z]/g, ''),
    challengePlacementPrizes: (challenge: {
        prizeSets?: Array<{ prizes?: Array<{ type?: string; value?: number }> }>
    }): Array<{ placement: number; type?: string; value?: number }> => (
        challenge.prizeSets?.[0]?.prizes?.map((prize, index) => ({
            ...prize,
            placement: index + 1,
        })) ?? []
    ),
}))

jest.mock('../services', () => ({
    deleteChallengeSubmission: (...args: unknown[]) => mockDeleteSubmission(...args),
    getAllChallengeSubmissions: jest.fn(),
    getChallengeAiReviewConfig: jest.fn(),
    getChallengeOpportunity: jest.fn(),
    getChallengeProjectResults: jest.fn(),
    getChallengeRegistration: jest.fn(),
    getChallengeReviewSummations: jest.fn(),
    getChallengeSubmissionAiWorkflowRuns: jest.fn(),
    getChallengeSubmissionDownloadUrl: (...args: unknown[]) => mockGetSubmissionDownloadUrl(...args),
    getChallengeSubmissionPreviews: jest.fn(),
    getChallengeSubmissions: jest.fn(),
    getChallengeSubmitters: jest.fn(),
    getMemberProfilesByUserIds: jest.fn(),
    registerForChallenge: (...args: unknown[]) => mockRegister(...args),
    unregisterFromChallenge: (...args: unknown[]) => mockUnregister(...args),
}))

jest.mock('../utils', () => ({
    ...(jest.requireActual('../utils/marathon-match.utils') as typeof import('../utils/marathon-match.utils')),
    attachMarathonReviewSummations: (
        submissions: Array<Record<string, unknown>>,
        summations: Array<Record<string, unknown>>,
    ): Array<Record<string, unknown>> => submissions.map(submission => ({
        ...submission,
        reviewSummation: [
            ...((submission.reviewSummation as Array<Record<string, unknown>> | undefined) ?? []),
            ...summations.filter(summation => summation.submissionId === submission.id),
        ],
    })),
    challengeReviewAppUrl: (challengeId: string): string => (
        `https://review.topcoder-dev.com/active-challenges/${challengeId}/challenge-details`
    ),
    challengeTrackLabel: (track?: string): string => (
        track?.replace(/[^a-z]/gi, '')
            .toLowerCase() === 'qualityassurance' ? 'QA' : track ?? 'challenge'
    ),
    challengeTrackWins: (stats?: {
        DEVELOP?: { wins?: number }
        QA?: { wins?: number }
        wins?: number
    }, track?: string): number | undefined => (
        track?.replace(/[^a-z]/gi, '')
            .toLowerCase() === 'qualityassurance'
            ? stats?.QA?.wins ?? stats?.wins
            : stats?.DEVELOP?.wins ?? stats?.wins
    ),
    isMarathonMatchChallenge: (challenge: { type?: string }): boolean => challenge.type === 'Marathon Match',
    isTaskChallenge: (challenge?: {
        legacy?: { pureV5Task?: boolean }
        task?: { isTask?: boolean }
        taskIsTask?: boolean
        type?: string | { name?: string }
    }): boolean => {
        const typeName = typeof challenge?.type === 'string'
            ? challenge.type
            : challenge?.type?.name
        return typeName?.trim()
            .toLowerCase() === 'task'
            || challenge?.task?.isTask === true
            || challenge?.taskIsTask === true
            || challenge?.legacy?.pureV5Task === true
    },
    isTopgearChallenge: (): boolean => false,
    marathonDashboardIsEnabled: (challenge: {
        metadata?: { name: string; value: unknown }[]
        type?: string
    }): boolean => challenge.type === 'Marathon Match'
        && challenge.metadata?.some(item => item.name === 'show_data_dashboard' && item.value === true) === true,
    marathonLeaderboardIsPublic: (challenge: { type?: string }): boolean => challenge.type === 'Marathon Match',
    marathonSubmissionScores: (submission: {
        aiDecisionScore?: number
        finalScore?: number
        provisionalScore?: number
        reviewSummation?: Array<{
            aggregateScore?: number
            isFinal?: boolean
            isProvisional?: boolean
        }>
    }): { finalScore?: number; provisionalScore?: number } => ({
        finalScore: submission.reviewSummation?.find(item => item.isFinal)?.aggregateScore
            ?? submission.finalScore
            ?? submission.aiDecisionScore,
        provisionalScore: submission.reviewSummation?.find(item => item.isProvisional)?.aggregateScore
            ?? submission.provisionalScore,
    }),
    marathonSubmissionTestProgress: (): {
        process: string
        progress: number
        status: string
    } => ({ process: 'System', progress: 50, status: 'In progress' }),
    memberProfileUrl: (handle: string): string => `https://profiles.topcoder-dev.com/${handle}`,
    shouldShowFinalSubmissionScores: (
        challenge: {
            phases?: Array<{ isOpen?: boolean; name: string; scheduledStartDate?: string }>
            status?: string
            type?: string
        },
        submissions: Array<{
            finalScore?: number
            reviewSummation?: Array<{ aggregateScore?: number; isFinal?: boolean }>
        }>,
        additionalScores: unknown[] = [],
    ): boolean => {
        if (challenge.type !== 'Marathon Match') return challenge.status === 'COMPLETED'
        if (challenge.phases?.some(phase => [
            'Submission',
            'Checkpoint Submission',
            'Topgear Submission',
        ].includes(phase.name) && phase.isOpen)) return false
        return challenge.phases?.some(phase => phase.name === 'Review'
            && !phase.isOpen
            && !!phase.scheduledStartDate) === true
            || submissions.some(submission => submission.finalScore !== undefined
                || submission.reviewSummation?.some(summation => (
                    summation.isFinal && summation.aggregateScore !== undefined
                )))
            || additionalScores.some(score => Number.isFinite(Number(score)))
    },
    submissionAiReviewAppUrl: (
        challengeId: string,
        submissionId: string,
        workflowId: string,
    ): string => `https://review.topcoder-dev.com/active-challenges/${challengeId}`
        + `/reviews/${submissionId}?workflowId=${workflowId}`,
    winnerFinalScore: (
        winner: { placement?: number; userId?: string },
        projectResults: Array<{ finalScore?: number; placement?: number; userId?: string }>,
        reviewSummations: Array<{
            aggregateScore?: number
            isFinal?: boolean
            memberId?: string
            submitterId?: string
        }> = [],
    ): number | undefined => reviewSummations.find(summation => (
        summation.isFinal
        && [summation.memberId, summation.submitterId].includes(winner.userId)
    ))?.aggregateScore ?? projectResults.find(result => (
        result.userId === winner.userId && result.placement === winner.placement
    ))?.finalScore,
}))

function swrResponse(data: unknown): Record<string, unknown> {
    return {
        data,
        error: undefined,
        isValidating: false,
        mutate: jest.fn()
            .mockResolvedValue(data),
    }
}

/** Shows the full router location so tab-query preservation can be asserted. */
const LocationProbe = (): JSX.Element => {
    const location = useLocation()
    return (
        <output aria-label='Current route'>
            {`${location.pathname}${location.search}${location.hash}`}
        </output>
    )
}

/** Renders challenge details at an optional deep-linked location. */
function renderPage(
    initialEntry: string = '/opportunities/challenge/challenge-id',
): void {
    render(
        <MemoryRouter initialEntries={[initialEntry]}>
            <Routes>
                <Route
                    element={(
                        <>
                            <ChallengeDetailsPage />
                            <LocationProbe />
                        </>
                    )}
                    path='/opportunities/challenge/:challengeId'
                />
            </Routes>
        </MemoryRouter>,
    )
}

/**
 * Builds submission responses for the page fixtures, including full-collection sorts.
 * @param items complete fixture collection.
 * @param page requested page, or 'all' when sorting client-side.
 * @param perPage requested page size, or 'all' when sorting client-side.
 * @returns matching rows and pagination metadata for the mocked SWR response.
 * @throws Does not throw.
 */
function submissionPage(
    items: Record<string, unknown>[],
    page: number | 'all' = 1,
    perPage: number | 'all' = 10,
): Record<string, unknown> {
    const currentPage = page === 'all' ? 1 : page
    const pageSize = perPage === 'all' ? Math.max(1, items.length) : perPage
    return {
        items: items.slice((currentPage - 1) * pageSize, currentPage * pageSize),
        page: currentPage,
        perPage: pageSize,
        total: items.length,
        totalPages: Math.ceil(items.length / pageSize),
    }
}

describe('ChallengeDetailsPage member flows', () => {
    const originalResizeObserver = window.ResizeObserver

    afterAll(() => {
        window.ResizeObserver = originalResizeObserver
    })

    beforeEach(() => {
        jest.restoreAllMocks()
        jest.clearAllMocks()
        // JSDOM has no layout observer; tooltip visibility still uses the real hover events.
        window.ResizeObserver = jest.fn()
            .mockImplementation(() => ({
                disconnect: jest.fn(),
                observe: jest.fn(),
                unobserve: jest.fn(),
            }))
        jest.spyOn(window, 'scrollTo')
            .mockImplementation(() => undefined)
        mockProfile = undefined
        mockProfileInitialized = true
        mockRegistration = undefined
        mockRegistrationRemoved = false
        mockTabAccessLoading = false
        mockMemberProfiles = []
        mockMemberResource = undefined
        mockMySubmissionCount = undefined
        mockForumTopics = undefined
        mockProjectResults = []
        mockPreviewSubmissions = []
        mockRegistrants = []
        mockReviewSummations = []
        mockSubmissions = []
        mockSubmissionsError = undefined
        mockSubmissionsLoaded = true
        mockWinnerStats = []
        mockChallengeError = undefined
        mockChallenge = {
            description: 'Challenge requirements',
            id: 'challenge-id',
            name: 'Challenge',
            numOfPosts: 3,
            numOfRegistrants: 8,
            numOfSubmissions: 3,
            numOfSubmitters: 3,
            phases: [{ isOpen: true, name: 'Submission' }],
            status: 'ACTIVE',
            totalSubmissions: 5,
            track: 'Development',
            type: 'Challenge',
        }
        mockAiWorkflowRuns = {}
        mockAiWorkflowRunErrors = {}
        mockUnregister.mockResolvedValue(undefined)
        mockRegister.mockResolvedValue({ id: 'new-resource-id', memberId: 123 })
        mockDeleteSubmission.mockResolvedValue(undefined)
        mockGetSubmissionDownloadUrl.mockResolvedValue(
            'https://clean-storage.example/submission-1.zip',
        )
        mockChallengeMutate.mockImplementation(async update => (
            typeof update === 'function' ? update(mockChallenge) : update
        ))
        mockMySubmissionCountMutate.mockResolvedValue(mockMySubmissionCount)
        mockSubmissionsMutate.mockResolvedValue(undefined)
        mockRegistrationMutate.mockImplementation(async () => (
            mockRegistrationRemoved ? undefined : mockRegistration
        ))
        mockUseSWR.mockImplementation((key: unknown) => {
            if (Array.isArray(key) && key[0] === 'opportunities:challenge') {
                return {
                    ...swrResponse(mockChallengeError ? undefined : mockChallenge),
                    error: mockChallengeError,
                    mutate: mockChallengeMutate,
                }
            }

            if (Array.isArray(key) && key[0] === 'opportunities:registration') {
                return {
                    ...swrResponse(mockRegistration),
                    isValidating: mockTabAccessLoading,
                    mutate: mockRegistrationMutate,
                }
            }

            if (Array.isArray(key) && key[0] === 'opportunities:challenge-member-resource') {
                return {
                    ...swrResponse(mockMemberResource),
                    isValidating: mockTabAccessLoading,
                }
            }

            if (Array.isArray(key) && key[0] === 'opportunities:submissions') {
                return {
                    ...swrResponse(mockSubmissionsLoaded
                        ? submissionPage(mockSubmissions, key[3], key[4])
                        : undefined),
                    error: mockSubmissionsError,
                    mutate: mockSubmissionsMutate,
                }
            }

            if (Array.isArray(key) && key[0] === 'opportunities:submission-ai-workflow-runs') {
                const submissionId = String(key[1])
                return {
                    ...swrResponse(mockAiWorkflowRuns[submissionId] ?? []),
                    error: mockAiWorkflowRunErrors[submissionId],
                }
            }

            if (Array.isArray(key) && key[0] === 'opportunities:forum-topics') {
                return swrResponse(mockForumTopics)
            }

            if (Array.isArray(key) && key[0] === 'opportunities:my-submission-count') {
                return {
                    ...swrResponse(mockMySubmissionCount),
                    mutate: mockMySubmissionCountMutate,
                }
            }

            if (Array.isArray(key) && key[0] === 'opportunities:submission-previews') {
                return swrResponse(submissionPage(mockPreviewSubmissions))
            }

            if (Array.isArray(key) && key[0] === 'opportunities:mm-review-summations') {
                return swrResponse(mockReviewSummations)
            }

            if (Array.isArray(key) && key[0] === 'opportunities:winner-review-summations') {
                return swrResponse(mockReviewSummations)
            }

            if (Array.isArray(key) && key[0] === 'opportunities:registrants') {
                return swrResponse(submissionPage(mockRegistrants, key[2], key[3]))
            }

            if (Array.isArray(key) && key[0] === 'opportunities:member-profiles') {
                return swrResponse(mockMemberProfiles)
            }

            if (Array.isArray(key) && key[0] === 'opportunities:winner-member-profiles') {
                return swrResponse(mockMemberProfiles)
            }

            if (Array.isArray(key) && key[0] === 'opportunities:winner-member-stats') {
                return swrResponse(mockWinnerStats)
            }

            if (Array.isArray(key) && key[0] === 'opportunities:winner-project-results') {
                return swrResponse(mockProjectResults)
            }

            return swrResponse(undefined)
        })
    })

    it('shows only public tabs until the member is registered', () => {
        renderPage()

        expect(screen.getAllByRole('tab')
            .map(tab => tab.textContent))
            .toEqual(['Requirements', 'Registrants8', 'Winners'])
        expect(screen.queryByRole('tab', { name: /^Submissions/ }))
            .not.toBeInTheDocument()
        expect(screen.queryByRole('tab', { name: 'Forum' }))
            .not.toBeInTheDocument()
    })

    it('publishes the Marathon Match leaderboard to signed out visitors', () => {
        mockChallenge = {
            ...mockChallenge,
            type: 'Marathon Match',
        }
        mockSubmissions = [{
            id: 'submission-1',
            submittedDate: '2026-06-03T09:30:00.000Z',
            submitterHandle: 'coder',
            submitterMaxRating: 1500,
        }]
        mockReviewSummations = [{
            aggregateScore: 88.5,
            id: 'summation-1',
            isProvisional: true,
            submissionId: 'submission-1',
        }]

        renderPage()

        expect(screen.getAllByRole('tab')
            .map(tab => tab.textContent))
            .toEqual(['Requirements', 'Registrants8', 'Submissions5', 'Winners'])

        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
        expect(screen.getByRole('columnheader', { name: 'Provisional Score' }))
            .toBeInTheDocument()
        expect(screen.getByRole('columnheader', { name: 'Provisional Score' }))
            .toHaveAttribute('aria-sort', 'descending')
        expect(screen.getByText('3 members competing · 5 submissions in total'))
            .toBeInTheDocument()
        expect(screen.getByText('88.5'))
            .toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: /Sign in/ }))
            .not.toBeInTheDocument()
    })

    it.each([
        ['Marathon Match', false, 200],
        ['Marathon Match', true, 200],
        ['Challenge', false, 10],
        ['Challenge', true, 10],
        ['First2Finish', false, 10],
    ])('defaults %s submissions (mine: %s) to %s rows per page', (type, mine, perPage) => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = { ...mockChallenge, type }
        mockSubmissions = Array.from({ length: 12 }, (_value, index) => ({
            id: `submission-${index}`,
            memberId: '123',
            submitterHandle: `coder${index}`,
        }))
        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: mine ? /^My Submissions/ : /^Submissions/ }))

        const selector = screen.getByRole('combobox', { name: 'Items per page:' })
        expect(selector)
            .toHaveValue(String(perPage))
        expect(within(selector)
            .getAllByRole('option')
            .map(option => option.textContent))
            .toEqual(type === 'Marathon Match' ? ['10', '20', '50', '200'] : ['10', '20', '50'])
        expect(screen.getAllByRole('row'))
            .toHaveLength(type === 'Marathon Match' ? 13 : 11)

        const submissionRequest = mockUseSWR.mock.calls.filter(([key]) => (
            Array.isArray(key) && key[0] === 'opportunities:submissions'
        ))
            .at(-1)
        submissionRequest?.[1]()
        if (type === 'Marathon Match' && !mine) {
            expect(getAllChallengeSubmissions)
                .toHaveBeenLastCalledWith('challenge-id')
        } else {
            expect(getChallengeSubmissions)
                .toHaveBeenLastCalledWith('challenge-id', 1, perPage, mine ? '123' : undefined, !mine, 'desc')
        }
    })

    it.each([false, true])('shows the full history count for a Marathon viewer signed in: %s', signedIn => {
        mockProfile = signedIn ? { handle: 'viewer', userId: 456 } : undefined
        mockChallenge = { ...mockChallenge, type: 'Marathon Match' }
        mockSubmissions = [{
            id: 'latest-attempt',
            memberId: '123',
            submissionCount: 8,
            submitterHandle: 'coder',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
        fireEvent.click(screen.getByRole('button', { name: 'History (8 submissions)' }))

        expect(screen.getByText('History modal latest-attempt'))
            .toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Download submission artifacts/ }))
            .not.toBeInTheDocument()
    })

    it.each([
        [8, 'History (8 submissions)', '8'],
        [1, 'History (1 submission)', '1'],
        [0, 'History (0 submissions)', '0'],
        [undefined, 'History', ''],
    ])('keeps MM actions compact and describes history count %s on hover', async (count, label, visibleCount) => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockChallenge = { ...mockChallenge, type: 'Marathon Match' }
        mockSubmissions = [{ id: 'latest-attempt', memberId: '123', submissionCount: count }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))

        const artifacts = screen.getByRole('button', { name: 'Download submission artifacts latest-attempt' })
        const history = screen.getByRole('button', { name: label as string })
        expect(artifacts.children)
            .toHaveLength(1)
        expect(artifacts.querySelector('img'))
            .toHaveAttribute('aria-hidden', 'true')
        expect(history.textContent)
            .toBe(visibleCount)
        expect(artifacts.querySelector('img'))
            .toHaveAttribute('src', 'submission-artifacts.svg')
        expect(history.querySelector('img'))
            .toHaveAttribute('src', 'submission-history.svg')
        expect(screen.queryByRole('tooltip'))
            .not.toBeInTheDocument()

        fireEvent.mouseOver(artifacts)
        expect(await screen.findByRole('tooltip', { name: 'View Artifacts' }))
            .toBeInTheDocument()
        fireEvent.mouseOut(artifacts)
        fireEvent.click(artifacts)
        expect(screen.getByText('Artifacts modal latest-attempt'))
            .toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Close artifacts' }))
        fireEvent.mouseOver(history)
        expect(await screen.findByRole('tooltip', { name: label as string }))
            .toBeInTheDocument()
        fireEvent.click(history)
        expect(screen.getByText('History modal latest-attempt'))
            .toBeInTheDocument()
    })

    it.each(['ACTIVE', 'CANCELLED', 'COMPLETED'])(
        'passes exact completion and owner metadata to artifacts and restores history for %s MMs',
        status => {
            mockProfile = { handle: 'coder', userId: 123 }
            mockChallenge = { ...mockChallenge, status, type: 'Marathon Match' }
            mockSubmissions = [{ id: 'latest-attempt', memberId: '123', submitterHandle: 'coder' }]
            renderPage()
            fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
            fireEvent.click(screen.getByRole('button', { name: 'Download submission artifacts latest-attempt' }))
            expect(screen.getByTestId('artifacts-modal'))
                .toHaveAttribute('data-completed', String(status === 'COMPLETED'))
            expect(screen.getByTestId('artifacts-modal'))
                .toHaveAttribute('data-internal', String(status === 'COMPLETED'))
            expect(within(screen.getByTestId('artifacts-modal'))
                .getByText('coder'))
                .toBeInTheDocument()
            fireEvent.click(screen.getByRole('button', { name: 'Close artifacts' }))
            fireEvent.click(screen.getByRole('button', { name: 'History' }))
            fireEvent.click(screen.getByRole('button', { name: 'View older artifacts' }))
            expect(screen.getByText('Artifacts modal older-attempt'))
                .toBeInTheDocument()
            expect(within(screen.getByTestId('artifacts-modal'))
                .getByText('coder'))
                .toBeInTheDocument()
            expect(screen.queryByText('History modal latest-attempt')).not.toBeInTheDocument()
            fireEvent.click(screen.getByRole('button', { name: 'Close artifacts' }))
            expect(screen.getByText('History modal latest-attempt'))
                .toBeInTheDocument()
        },
    )

    it('publishes the gated Marathon Match dashboard to signed out visitors', () => {
        mockChallenge = {
            ...mockChallenge,
            metadata: [{ name: 'show_data_dashboard', value: true }],
            type: 'Marathon Match',
        }
        mockReviewSummations = [{
            aggregateScore: 88.5,
            createdAt: '2026-06-03T09:30:00.000Z',
            id: 'summation-1',
            isProvisional: true,
            reviewedDate: '2026-06-03T09:30:00.000Z',
            submissionId: 'submission-1',
            submitterHandle: 'coder',
        }]

        renderPage('/opportunities/challenge/challenge-id?tab=dashboard')

        expect(screen.getAllByRole('tab')
            .map(tab => tab.textContent))
            .toEqual(['Requirements', 'Registrants8', 'Submissions5', 'Dashboard', 'Winners'])
        expect(screen.getByText('Challenge Activity'))
            .toBeInTheDocument()
    })

    it('keeps non-Marathon submissions behind sign in for signed out visitors', () => {
        renderPage('/opportunities/challenge/challenge-id?tab=submissions')

        expect(screen.queryByRole('tab', { name: /^Submissions/ }))
            .not.toBeInTheDocument()
        expect(screen.queryByRole('tab', { name: 'Dashboard' }))
            .not.toBeInTheDocument()
    })

    it.each(['', 'submissions', 'mine', 'forum', 'dashboard'])(
        'keeps assigned Task challenges read-only with the requested tab "%s"',
        async requestedTab => {
            mockProfile = { handle: 'assigned-member', roles: ['Administrator'], userId: 123 }
            mockRegistration = { id: 'assigned-submitter-resource' }
            mockMemberResource = { id: 'assigned-member-resource' }
            mockMySubmissionCount = 1
            mockChallenge = {
                ...mockChallenge,
                task: { isAssigned: true, isTask: true, memberId: '123' },
                type: { name: 'Task' },
            }

            renderPage(`/opportunities/challenge/challenge-id?source=listing&tab=${requestedTab}#challenge`)

            await waitFor(() => expect(screen.getByRole('status', { name: 'Current route' }))
                .toHaveTextContent('/opportunities/challenge/challenge-id?source=listing#challenge'))
            expect(screen.getByRole('tab', { name: 'Requirements' }))
                .toHaveAttribute('aria-selected', 'true')

            expect(screen.getAllByRole('tab')
                .map(tab => tab.textContent))
                .toEqual(['Requirements', 'Registrants8', 'Winners'])
            expect(screen.queryByRole('tab', { name: /^Submissions/ }))
                .not.toBeInTheDocument()
            expect(screen.queryByRole('tab', { name: 'My Submissions' }))
                .not.toBeInTheDocument()
            expect(screen.queryByRole('tab', { name: /^Forum/ }))
                .not.toBeInTheDocument()
            expect(screen.queryByRole('button', { name: /Register|Unregister|Submit a solution/ }))
                .not.toBeInTheDocument()
            expect(mockUseSWR.mock.calls.some(([key]) => Array.isArray(key) && [
                'opportunities:registration',
                'opportunities:challenge-member-resource',
                'opportunities:my-submission-count',
                'opportunities:forum-topics',
            ].includes(String(key[0]))))
                .toBe(false)
        },
    )

    it('resets a stale Forum panel when client-side navigation opens a Task challenge', async () => {
        mockProfile = { handle: 'administrator', roles: ['Administrator'], userId: 123 }
        mockRegistration = { id: 'resource-id' }

        render(
            <MemoryRouter initialEntries={['/opportunities/challenge/competition-id']}>
                <Link to='/opportunities/challenge/task-id?tab=forum'>Open Task challenge</Link>
                <Routes>
                    <Route path='/opportunities/challenge/:challengeId' element={<ChallengeDetailsPage />} />
                </Routes>
            </MemoryRouter>,
        )
        fireEvent.click(screen.getByRole('tab', { name: /^Forum/ }))
        expect(screen.getByText('Announcement forum content with topic deletion'))
            .toBeInTheDocument()
        mockChallengeForumRender.mockClear()

        mockChallenge = {
            ...mockChallenge,
            id: 'task-id',
            task: { isAssigned: true, isTask: true, memberId: '123' },
            type: { name: 'Task' },
        }
        fireEvent.click(screen.getByRole('link', { name: 'Open Task challenge' }))

        expect(mockChallengeForumRender)
            .not.toHaveBeenCalled()
        await waitFor(() => expect(screen.getByRole('tab', { name: 'Requirements' }))
            .toHaveAttribute('aria-selected', 'true'))
        expect(screen.queryByText('Announcement forum content with topic deletion'))
            .not.toBeInTheDocument()
        expect(screen.queryByRole('tab', { name: /^Forum/ }))
            .not.toBeInTheDocument()
    })

    it('resets the viewport when a challenge details route opens', () => {
        renderPage()

        expect(window.scrollTo)
            .toHaveBeenCalledWith({ left: 0, top: 0 })
    })

    it.each<[string, boolean]>([
        ['registrants', false],
        ['submissions', true],
        ['forum', true],
        ['winners', false],
    ])('opens the visible %s tab from a listing deep link', (tab, authenticated) => {
        if (authenticated) {
            mockProfile = { handle: 'coder', userId: 123 }
            mockRegistration = { id: 'resource-id' }
        }

        renderPage(`/opportunities/challenge/challenge-id?source=listing&tab=${tab}#challenge`)

        expect(screen.getByRole('tab', {
            name: tab === 'forum'
                ? /^Forum/
                : new RegExp(`^${tab.charAt(0)
                    .toUpperCase()}${tab.slice(1)}`),
        }))
            .toHaveAttribute('aria-selected', 'true')
        expect(screen.getByRole('status', { name: 'Current route' }))
            .toHaveTextContent(
                `/opportunities/challenge/challenge-id?source=listing&tab=${tab}#challenge`,
            )
    })

    it.each(['unknown', 'forum'])(
        'normalizes an invalid or inaccessible %s tab while preserving route context',
        async tab => {
            renderPage(`/opportunities/challenge/challenge-id?source=listing&tab=${tab}#challenge`)

            await waitFor(() => expect(screen.getByRole('status', { name: 'Current route' }))
                .toHaveTextContent('/opportunities/challenge/challenge-id?source=listing#challenge'))
            expect(screen.getByRole('tab', { name: 'Requirements' }))
                .toHaveAttribute('aria-selected', 'true')
        },
    )

    it('writes tab clicks into the route without losing other query or hash values', () => {
        renderPage('/opportunities/challenge/challenge-id?source=listing#challenge')

        fireEvent.click(screen.getByRole('tab', { name: /^Registrants/ }))

        expect(screen.getByRole('status', { name: 'Current route' }))
            .toHaveTextContent(
                '/opportunities/challenge/challenge-id?source=listing&tab=registrants#challenge',
            )
        expect(screen.getByRole('tab', { name: /^Registrants/ }))
            .toHaveAttribute('aria-selected', 'true')
    })

    it('opens a shared forum topic link and keeps the open topic in the URL until Forum is left', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        const route = (): string | null => screen.getByRole('status', { name: 'Current route' }).textContent

        renderPage('/opportunities/challenge/challenge-id?tab=forum&topicId=topic-1&postId=post-2')

        expect(screen.getByText('Forum link: topic-1 / post-2'))
            .toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Open forum topic-2' }))
        expect(route())
            .toBe('/opportunities/challenge/challenge-id?tab=forum&topicId=topic-2')

        fireEvent.click(screen.getByRole('button', { name: 'Show forum topics' }))
        expect(route())
            .toBe('/opportunities/challenge/challenge-id?tab=forum')

        fireEvent.click(screen.getByRole('button', { name: 'Open forum topic-2' }))
        fireEvent.click(screen.getByRole('tab', { name: /^Registrants/ }))
        expect(route())
            .toBe('/opportunities/challenge/challenge-id?tab=registrants')
    })

    describe('group challenge access', () => {
        const path = '/opportunities/challenge/challenge-id?tab=forum&topicId=12#post'
        const href = `https://www.topcoder.com${path}`
        const groupDenial = { message: "You don't have access to this group!", status: 403 }
        const originalLocation = window.location
        const replace = jest.fn()

        beforeAll(() => {
            Object.defineProperty(window, 'location', { configurable: true, value: { href, replace } })
        })
        afterAll(() => {
            Object.defineProperty(window, 'location', { configurable: true, value: originalLocation })
        })

        it.each(['group denial', 'grouped payload'])('sends a guest to login on a %s', response => {
            if (response === 'group denial') mockChallengeError = groupDenial
            else mockChallenge.groups = ['group-id']

            renderPage(path)

            expect(replace)
                .toHaveBeenCalledWith(`/login?retUrl=${encodeURIComponent(href)}`)
            expect(screen.queryByText('Challenge header')).not.toBeInTheDocument()
            expect(screen.queryByText('Competition not found')).not.toBeInTheDocument()
            expect(screen.getByRole('status', { name: 'Current route' }))
                .toHaveTextContent(path)
        })

        it('shows the grouped challenge when the API grants the signed-in member access', () => {
            mockProfile = { handle: 'coder', userId: 123 }
            mockChallenge.groups = ['group-id']
            renderPage()

            expect(screen.getByText('Challenge header'))
                .toBeInTheDocument()
            expect(replace).not.toHaveBeenCalled()
        })

        it('shows the access error to a signed-in nonmember', () => {
            mockProfile = { handle: 'coder', userId: 123 }
            mockChallengeError = groupDenial
            renderPage()

            expect(screen.getByText('Competition not found'))
                .toBeInTheDocument()
            expect(replace).not.toHaveBeenCalled()
        })

        it.each([
            { message: 'Challenge not found', status: 404 },
            { message: "You don't have access to view this challenge", status: 403 },
        ])('keeps unrelated guest errors on the challenge page ($status)', error => {
            mockChallengeError = error
            renderPage()

            expect(screen.getByText('Competition not found'))
                .toBeInTheDocument()
            expect(replace).not.toHaveBeenCalled()
        })
    })

    it.each([false, true])('retains a gated deep link while checking access (initialized: %s)', initialized => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockProfileInitialized = initialized
        mockTabAccessLoading = true

        renderPage('/opportunities/challenge/challenge-id?source=listing&tab=forum#challenge')

        expect(screen.getByRole('status', { name: 'Current route' }))
            .toHaveTextContent(
                '/opportunities/challenge/challenge-id?source=listing&tab=forum#challenge',
            )
        if (initialized) {
            expect(screen.getByRole('tab', { name: 'Requirements' }))
                .toHaveAttribute('aria-selected', 'true')
        } else {
            expect(screen.getByText('Loading'))
                .toBeInTheDocument()
        }
    })

    it('closes challenge terms immediately while registration is pending', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegister.mockReturnValue(new Promise<void>(() => {
            // Keep the request pending so the modal state can be asserted independently.
        }))

        renderPage()
        fireEvent.click(screen.getByRole('button', { name: 'Register' }))
        expect(screen.getByRole('dialog', { name: 'Challenge terms' }))
            .toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Complete terms' }))

        expect(screen.queryByRole('dialog', { name: 'Challenge terms' }))
            .not.toBeInTheDocument()
    })

    it('updates the count optimistically and refreshes registrants after registration', async () => {
        mockProfile = { handle: 'coder', userId: 123 }

        renderPage()
        fireEvent.click(screen.getByRole('button', { name: 'Register' }))
        fireEvent.click(screen.getByRole('button', { name: 'Complete terms' }))

        await waitFor(() => expect(mockRegister)
            .toHaveBeenCalledWith('challenge-id', 'coder'))
        await waitFor(() => expect(mockRegistrationMutate)
            .toHaveBeenCalledWith(
                { id: 'new-resource-id', memberId: 123 },
                { revalidate: false },
            ))
        const countUpdate = mockChallengeMutate.mock.calls[0][0] as (
            challenge: Record<string, unknown>
        ) => Record<string, unknown>
        expect(countUpdate(mockChallenge).numOfRegistrants)
            .toBe(9)

        fireEvent.click(screen.getByRole('tab', { name: /^Registrants/ }))
        expect(mockUseSWR)
            .toHaveBeenCalledWith(
                ['opportunities:registrants', 'challenge-id', 1, 50, 'desc', 1],
                expect.any(Function),
                { revalidateOnFocus: false },
            )
    })

    it('gives an unregistered administrator member tabs without the submission flow', () => {
        mockProfile = { handle: 'admin', roles: ['Administrator'], userId: 123 }
        mockChallenge = {
            ...mockChallenge,
            metadata: [{ name: 'show_data_dashboard', value: true }],
            type: 'Marathon Match',
        }

        renderPage()

        expect(screen.getAllByRole('tab')
            .map(tab => tab.textContent))
            .toEqual([
                'Requirements',
                'Registrants8',
                'Submissions5',
                'Dashboard',
                'Forum3',
                'Winners',
            ])
        expect(screen.queryByRole('tab', { name: 'My Submissions' }))
            .not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Submit a solution' }))
            .not.toBeInTheDocument()

        fireEvent.click(screen.getByRole('tab', { name: 'Forum 3' }))
        expect(screen.getByText('Announcement forum content with topic deletion'))
            .toBeInTheDocument()
    })

    it.each([
        ['0b11e0fd-3e2d-46dc-8f7b-27c9f49d63cb', 'COMPLETED', true, true],
        ['0b11e0fd-3e2d-46dc-8f7b-27c9f49d63cb', 'ACTIVE', true, false],
        ['0b11e0fd-3e2d-46dc-8f7b-27c9f49d63cb', 'COMPLETED', false, false],
        ['eab5c386-3f0e-46c2-a4a8-475b72104f89', 'COMPLETED', true, false],
        ['0f483320-428b-4891-83e8-9caa80c7d931', 'COMPLETED', true, false],
        ['future-match', 'COMPLETED', true, false],
    ])('gates archive Forum tab for %s, %s, signed in=%s', (id, status, signedIn, visible) => {
        mockProfile = signedIn ? { handle: 'viewer', userId: 123 } : undefined
        mockChallenge = { ...mockChallenge, id, name: 'Marathon Match 167', status, type: 'Marathon Match' }
        renderPage(`/opportunities/challenge/${id}`)
        expect(!!screen.queryByRole('tab', { name: /^Forum/ }))
            .toBe(visible)
    })

    it('matches community-app by showing all submissions to a signed-in unregistered member', () => {
        mockProfile = { handle: 'viewer', userId: 123 }

        renderPage()

        expect(screen.getByRole('tab', { name: /^Submissions/ }))
            .toBeInTheDocument()
        expect(screen.queryByRole('tab', { name: 'My Submissions' }))
            .not.toBeInTheDocument()
        expect(screen.queryByRole('tab', { name: 'Forum' }))
            .not.toBeInTheDocument()
    })

    it('shows the member forum to a copilot resource without treating it as registration', () => {
        mockProfile = { handle: 'copilot', roles: ['Copilot'], userId: 123 }
        mockMemberResource = { id: 'copilot-resource', roleName: 'Copilot' }

        renderPage()

        expect(screen.getByRole('tab', { name: 'Forum 3' }))
            .toBeInTheDocument()
        expect(screen.queryByRole('tab', { name: 'My Submissions' }))
            .not.toBeInTheDocument()
        fireEvent.click(screen.getByRole('tab', { name: 'Forum 3' }))
        expect(screen.getByText('Announcement forum content'))
            .toBeInTheDocument()
        expect(screen.queryByText(/topic deletion/))
            .not.toBeInTheDocument()
    })

    it('marks the Forum tab count while topics are unread', () => {
        mockProfile = { handle: 'copilot', roles: ['Copilot'], userId: 123 }
        mockMemberResource = { id: 'copilot-resource', roleName: 'Copilot' }
        mockForumTopics = {
            data: [{ unread: false }, { unread: true }],
            sourceTotalCount: 14,
            truncated: false,
        }

        renderPage()

        expect(within(screen.getByRole('tab', { name: 'Forum 14' }))
            .getByText('14'))
            .toHaveClass('unreadBadge')
    })

    it('leaves the Forum tab count unmarked when every topic has been read', () => {
        mockProfile = { handle: 'copilot', roles: ['Copilot'], userId: 123 }
        mockMemberResource = { id: 'copilot-resource', roleName: 'Copilot' }
        mockForumTopics = {
            data: [{ unread: false }],
            sourceTotalCount: 14,
            truncated: false,
        }

        renderPage()

        expect(within(screen.getByRole('tab', { name: 'Forum 14' }))
            .getByText('14'))
            .not.toHaveClass('unreadBadge')
    })

    it('gives the unread tab badge a red dot over the teal count', () => {
        const tabsBlock = (challengeDetailStyles.match(/\.tabs\s*\{[\s\S]*?\n\}/) ?? [''])[0]
        expect(tabsBlock)
            .toContain('span.unreadBadge')
        expect(tabsBlock)
            .toContain('background: #c1294f')
    })

    it('keeps the metadata-gated Design submissions gallery public', () => {
        mockChallenge = {
            ...mockChallenge,
            metadata: [{ name: 'submissionsViewable', value: 'true' }],
            track: 'Design',
        }
        mockPreviewSubmissions = [{
            id: 'released-preview',
            previewUrl: 'https://images.example/released-preview.png',
            submitterHandle: 'designer',
        }]

        renderPage()

        expect(screen.getByRole('tab', { name: /^Submissions/ }))
            .toBeInTheDocument()
        expect(screen.queryByRole('tab', { name: 'My Submissions' }))
            .not.toBeInTheDocument()
        expect(screen.queryByRole('tab', { name: 'Forum' }))
            .not.toBeInTheDocument()

        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
        expect(screen.getByRole('img', { name: 'Submission preview by designer' }))
            .toHaveAttribute('src', 'https://images.example/released-preview.png')
        expect(screen.queryByRole('table'))
            .not.toBeInTheDocument()
    })

    it('keeps Design submissions private unless released previews are enabled', () => {
        mockChallenge = { ...mockChallenge, track: 'Design' }
        mockSubmissions = [{
            id: 'submission-1',
            submittedDate: '2026-06-03T09:30:00.000Z',
            submitterHandle: 'designer',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))

        expect(screen.getByText('Submissions are private'))
            .toBeInTheDocument()
        expect(screen.queryByRole('table'))
            .not.toBeInTheDocument()
    })

    it('toggles server-backed registration and submission date ordering', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockRegistrants = [{
            created: '2026-06-03T09:30:00.000Z',
            id: 'resource-1',
            memberHandle: 'registrant',
            memberId: '456',
        }]
        mockSubmissions = [{
            createdAt: '2026-06-03T09:30:00.000Z',
            id: 'submission-1',
            memberId: '456',
            submitterHandle: 'registrant',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Registrants/ }))
        expect(screen.getByRole('columnheader', { name: 'Registration Date' }))
            .toHaveAttribute('aria-sort', 'descending')
        fireEvent.click(screen.getByRole('button', { name: 'Registration Date' }))
        expect(screen.getByRole('columnheader', { name: 'Registration Date' }))
            .toHaveAttribute('aria-sort', 'ascending')
        expect(mockUseSWR.mock.calls.some(([key]) => (
            Array.isArray(key)
            && key[0] === 'opportunities:registrants'
            && key[4] === 'asc'
        )))
            .toBe(true)

        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
        expect(screen.getByRole('columnheader', { name: 'Submission Date' }))
            .toHaveAttribute('aria-sort', 'descending')
        fireEvent.click(screen.getByRole('button', { name: 'Submission Date' }))
        expect(screen.getByRole('columnheader', { name: 'Submission Date' }))
            .toHaveAttribute('aria-sort', 'ascending')
        expect(mockUseSWR.mock.calls.some(([key]) => (
            Array.isArray(key)
            && key[0] === 'opportunities:submissions'
            && key[5] === 'asc'
        )))
            .toBe(true)
    })

    it('renders registrants as labeled records for the mobile Figma card', () => {
        mockRegistrants = [{
            created: '2026-06-03T09:30:00.000Z',
            id: 'resource-1',
            memberHandle: 'registrant',
            memberId: '456',
            rating: 1450,
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Registrants/ }))

        expect(screen.getByRole('button', { name: 'Sort by Registration Date' }))
            .toBeInTheDocument()
        const cells = screen.getAllByRole('cell')
        expect(cells.map(cell => cell.getAttribute('data-mobile-label')))
            .toEqual(['Handle', 'Rating', 'Country', 'Registration Date'])
        expect(screen.getByRole('table'))
            .toHaveClass('mobileRecordTable')
        expect(challengeDetailStyles)
            .toMatch(/\.mobileRecordTable\s*\{[\s\S]*?thead\s*\{[\s\S]*?button\s*\{\s*display: none;/)
    })

    it('sorts the full registrant list by displayed country, rating, and handle before paging', () => {
        mockRegistrants = Array.from({ length: 51 }, (_, i) => ({
            id: `resource-${i}`, memberHandle: `coder${i}`, memberId: String(i), rating: 1000 + i,
        }))
        mockMemberProfiles = [
            { countryCode: 'CAN', handle: 'Zed', userId: '0' },
            { countryCode: 'BR', handle: 'Ace', maxRating: 900, userId: '50' },
        ]
        renderPage('/opportunities/challenge/challenge-id?tab=registrants')
        expect(screen.getByRole('combobox', { name: 'Items per page:' }))
            .toHaveValue('50')
        fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
        fireEvent.change(screen.getByRole('combobox', { name: 'Sort registrants by' }), {
            target: { value: 'country' },
        })
        const firstRow = (): HTMLElement => screen.getAllByRole('row')[1]
        expect(firstRow())
            .toHaveTextContent('Ace900Brazil')
        expect(firstRow()
            .querySelector('img[src="/static/country-flags/br.svg"]'))
            .toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', { name: 'Country' }))
        expect(firstRow())
            .toHaveTextContent('Canada')
        fireEvent.click(screen.getByRole('button', { name: 'Rating' }))
        expect(firstRow())
            .toHaveTextContent('Ace900')
        fireEvent.click(screen.getByRole('button', { name: 'Handle' }))
        expect(firstRow())
            .toHaveTextContent('Ace')
    })

    it('renders public and authored submissions as labeled mobile records', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockSubmissions = [{
            createdAt: '2026-06-03T09:30:00.000Z',
            id: 'submission-1',
            rating: 1450,
            status: 'ACTIVE',
            submitterHandle: 'coder',
            type: 'CONTEST_SUBMISSION',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))

        expect(screen.getByRole('button', { name: 'Sort by Submission Date' }))
            .toBeInTheDocument()
        expect(screen.getAllByRole('cell')
            .map(cell => cell.getAttribute('data-mobile-label')))
            .toEqual(['Handle', 'Rating', 'Submission Date', 'Action'])
        expect(screen.getByRole('table'))
            .toHaveClass('mobileRecordTable')

        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))
        expect(screen.getAllByRole('cell')
            .map(cell => cell.getAttribute('data-mobile-label')))
            .toEqual([
                'Submission ID',
                'Type',
                'Submission Date',
                'Current Status',
                'Score',
                'Actions',
            ])
        expect(screen.getByRole('table'))
            .toHaveClass('mobileRecordTable')
    })

    it('stacks the My Submissions action below its copy on phone viewports', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        const heading = screen.getByRole('heading', { name: 'My Submissions' })
        expect(heading.parentElement?.parentElement)
            .toHaveClass('mySubmissionHeading')
        expect(within(heading.parentElement?.parentElement as HTMLElement)
            .getByRole('link', { name: 'Open Review App' }))
            .toBeInTheDocument()
        expect(challengeDetailStyles)
            .toContain('.mySubmissionHeading {')
        expect(challengeDetailStyles)
            .toContain('flex-direction: column;')
    })

    it.each([
        ['Design', 'Challenge', 'COMPLETED'],
        ['Development', 'Challenge', 'Completed'],
        ['Quality Assurance', 'Challenge', 'completed'],
        ['Data Science', 'Marathon Match', 'COMPLETED'],
        ['Development', 'First2Finish', 'COMPLETED'],
        ['Design', 'Challenge', 'Cancelled - Zero Submissions'],
    ])('shows the ended empty state for %s %s (%s)', (track, type, status) => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockMySubmissionCount = 0
        mockChallenge = { ...mockChallenge, status, track, type }

        renderPage('/opportunities/challenge/challenge-id?tab=mine')

        const panel = within(screen.getByRole('tabpanel'))
        expect(panel.getByText('Submission phase has ended'))
            .toBeInTheDocument()
        expect(panel.getByText('This challenge is no longer accepting submissions.'))
            .toBeInTheDocument()
        expect(panel.queryByRole('button', { name: 'Submit a solution' }))
            .not.toBeInTheDocument()
        expect(panel.getByRole('link', { name: 'Open Review App' }))
            .toHaveAttribute('href', 'https://review.topcoder-dev.com/active-challenges/challenge-id/challenge-details')
        expect(screen.getByRole('tab', { name: 'My Submissions' }))
            .toHaveTextContent(/^My Submissions$/)
    })

    it.each(['Submission', 'Checkpoint Submission', 'Final Fix', 'Open'])(
        'offers the empty-state upload action while %s is open',
        async phase => {
            mockProfile = { handle: 'coder', userId: 123 }
            mockRegistration = { id: 'resource-id' }
            mockChallenge = { ...mockChallenge, currentPhaseNames: ['Registration', phase], phases: [] }

            renderPage('/opportunities/challenge/challenge-id?tab=mine')

            const panel = within(screen.getByRole('tabpanel'))
            expect(panel.getByText('You have no submissions yet'))
                .toBeInTheDocument()
            fireEvent.click(panel.getByRole('button', { name: 'Submit a solution' }))
            await waitFor(() => expect(screen.getByText('Submission upload form'))
                .toBeInTheDocument())
        },
    )

    it.each(['Registration', 'Checkpoint Review', 'Review'])(
        'keeps the empty state neutral without an upload action during %s',
        phase => {
            mockProfile = { handle: 'coder', userId: 123 }
            mockRegistration = { id: 'resource-id' }
            mockChallenge = { ...mockChallenge, currentPhaseNames: [phase], phases: [] }

            renderPage('/opportunities/challenge/challenge-id?tab=mine')

            const panel = within(screen.getByRole('tabpanel'))
            expect(panel.getByText('Your submissions will appear here.'))
                .toBeInTheDocument()
            expect(panel.queryByText('Submission phase has ended'))
                .not.toBeInTheDocument()
            expect(panel.queryByRole('button', { name: 'Submit a solution' }))
                .not.toBeInTheDocument()
        },
    )

    it.each([0, undefined])('omits %s counts without hiding the challenge tabs', count => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockMySubmissionCount = count
        mockChallenge = {
            ...mockChallenge,
            numOfPosts: count,
            numOfRegistrants: count,
            totalSubmissions: count,
        }

        renderPage()

        expect(screen.getAllByRole('tab')
            .map(tab => tab.textContent))
            .toEqual(['Requirements', 'Registrants', 'Submissions', 'My Submissions', 'Forum', 'Winners'])
        fireEvent.click(screen.getByRole('tab', { name: 'Forum' }))
        expect(screen.getByText('Forum content'))
            .toBeInTheDocument()
    })

    it('keeps the Marathon graph only in the metadata-gated Dashboard tab', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockMySubmissionCount = 2
        mockChallenge = {
            ...mockChallenge,
            metadata: [{ name: 'show_data_dashboard', value: true }],
            type: 'Marathon Match',
        }
        mockSubmissions = [{
            id: 'submission-1',
            provisionalScore: 99.088381,
            submittedDate: '2026-06-03T09:30:00.000Z',
            submitterHandle: 'coder',
        }]

        renderPage()

        expect(screen.getAllByRole('tab')
            .map(tab => tab.textContent))
            .toEqual([
                'Requirements',
                'Registrants8',
                'Submissions5',
                'My Submissions2',
                'Dashboard',
                'Forum3',
                'Winners',
            ])
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
        expect(screen.getByRole('columnheader', { name: 'Provisional Score' }))
            .toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Dashboard view' }))
            .not.toBeInTheDocument()
        expect(screen.queryByText('Challenge Activity'))
            .not.toBeInTheDocument()

        fireEvent.click(screen.getByRole('tab', { name: 'Dashboard' }))
        expect(screen.getByText('Challenge Activity'))
            .toBeInTheDocument()
    })

    it('disables unregister after the member has submitted', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockMySubmissionCount = 1

        renderPage()

        expect(screen.getByRole('button', { name: 'Unregister' }))
            .toBeDisabled()
    })

    it('opens the in-tab upload workflow from the revalidated registered header action', async () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }

        renderPage()
        const panel = screen.getByRole('tabpanel')
        const scrollIntoView = jest.fn()
        panel.scrollIntoView = scrollIntoView
        expect(scrollIntoView).not.toHaveBeenCalled()
        fireEvent.click(screen.getByRole('button', { name: 'Submit a solution' }))

        await waitFor(() => expect(screen.getByRole('tab', { name: 'My Submissions' }))
            .toHaveAttribute('aria-selected', 'true'))
        expect(mockRegistrationMutate)
            .toHaveBeenCalledTimes(1)
        expect(screen.getByText('Submission upload form'))
            .toBeInTheDocument()
        expect(scrollIntoView)
            .toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
        expect(panel)
            .toHaveAttribute('id', 'challenge-panel-mine')

        fireEvent.click(screen.getByRole('button', { name: 'Submit a solution' }))
        await waitFor(() => expect(scrollIntoView)
            .toHaveBeenCalledTimes(2))
        fireEvent.click(screen.getByRole('button', { name: 'Back to submissions' }))
        expect(screen.getByText('You have no submissions yet'))
            .toBeInTheDocument()
        expect(scrollIntoView)
            .toHaveBeenCalledTimes(2)
    })

    it('keeps the upload mounted and challenge tabs locked until an active upload finishes', async () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }

        renderPage()
        fireEvent.click(screen.getByRole('button', { name: 'Submit a solution' }))
        await screen.findByText('Submission upload form')
        fireEvent.click(screen.getByRole('button', { name: 'Start mock upload' }))

        expect(screen.getByRole('tab', { name: 'Requirements' }))
            .toBeDisabled()
        expect(screen.getByRole('button', { name: 'Unregister' }))
            .toBeDisabled()
        expect(screen.getByRole('tab', { name: 'My Submissions' }))
            .not.toBeDisabled()
        fireEvent.click(screen.getByRole('tab', { name: 'Requirements' }))
        expect(screen.getByText('Submission upload form'))
            .toBeInTheDocument()
        expect(screen.getByRole('tab', { name: 'My Submissions' }))
            .toHaveAttribute('aria-selected', 'true')
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))
        expect(screen.getByText('Submission upload form'))
            .toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Finish mock upload' }))

        await waitFor(() => expect(screen.getByRole('tab', { name: 'Requirements' }))
            .not.toBeDisabled())
        expect(mockChallengeMutate)
            .toHaveBeenCalledWith()
        expect(mockMySubmissionCountMutate)
            .toHaveBeenCalledWith(expect.any(Function), { revalidate: false })
    })

    it('does not open the upload workflow when the cached registration was removed', async () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'stale-resource-id' }
        mockRegistrationRemoved = true

        renderPage()
        fireEvent.click(screen.getByRole('button', { name: 'Submit a solution' }))

        await waitFor(() => expect(toast.error)
            .toHaveBeenCalledWith(
                'Your registration is no longer active. Register again before submitting.',
            ))
        expect(mockRegistrationMutate)
            .toHaveBeenCalledTimes(1)
        expect(screen.getByRole('tab', { name: 'Requirements' }))
            .toHaveAttribute('aria-selected', 'true')
        expect(screen.queryByText('Submission upload form'))
            .not.toBeInTheDocument()
    })

    it('resets the selected member tab when unregistering', async () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        const confirmSpy = jest.spyOn(window, 'confirm')

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))
        expect(screen.getByRole('tab', { name: 'My Submissions' }))
            .toHaveAttribute('aria-selected', 'true')

        fireEvent.click(screen.getByRole('button', { name: 'Unregister' }))
        const dialog = screen.getByRole('dialog', { name: 'Unregister from competition?' })
        expect(confirmSpy)
            .not.toHaveBeenCalled()
        fireEvent.click(within(dialog)
            .getByRole('button', { name: 'Unregister' }))

        await waitFor(() => expect(screen.getByRole('tab', { name: 'Requirements' }))
            .toHaveAttribute('aria-selected', 'true'))
        expect(mockUnregister)
            .toHaveBeenCalledWith('challenge-id', 'coder')
        expect(mockRegistrationMutate)
            .toHaveBeenCalledWith(undefined, { revalidate: false })
        const countUpdate = mockChallengeMutate.mock.calls[0][0] as (
            challenge: Record<string, unknown>
        ) => Record<string, unknown>
        expect(countUpdate(mockChallenge).numOfRegistrants)
            .toBe(7)
    })

    it('opens History in a modal instead of navigating to Review App', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockSubmissions = [{
            createdAt: '2026-06-03T09:30:00.000Z',
            id: 'submission-1',
            rating: 1450,
            submitterHandle: 'coder',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
        fireEvent.click(screen.getByRole('button', { name: 'History' }))

        expect(screen.getByText('History modal submission-1'))
            .toBeInTheDocument()
        expect(screen.queryByRole('link', { name: 'History' }))
            .not.toBeInTheDocument()
    })

    it('renders and downloads the Development My Submissions fields and authored actions', async () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockSubmissions = [{
            createdAt: '2026-06-03T09:30:00.000Z',
            id: 'submission-1',
            isFileSubmission: true,
            status: 'ACTIVE',
            type: 'CONTEST_SUBMISSION',
        }]
        mockChallenge = { ...mockChallenge, status: 'ACTIVE' }
        const anchorClick = jest.spyOn(HTMLAnchorElement.prototype, 'click')
            .mockImplementation(() => undefined)

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))
        const headers = ['Submission ID', 'Type', 'Submission Date', 'Current Status', 'Score', 'Actions']
        headers.forEach(header => expect(screen.getByRole('columnheader', { name: header }))
            .toBeInTheDocument())
        expect(screen.getByText('Contest Submission'))
            .toBeInTheDocument()
        expect(screen.getByText('In Review'))
            .toBeInTheDocument()
        expect(screen.getByRole('link', { name: /^Open Review App$/ }))
            .toHaveAttribute(
                'href',
                'https://review.topcoder-dev.com/active-challenges/challenge-id/challenge-details',
            )
        expect(screen.getByRole('link', { name: 'Open submission submission-1 in Review App' }))
            .toHaveAttribute(
                'href',
                'https://review.topcoder-dev.com/active-challenges/challenge-id/challenge-details',
            )
        expect(screen.getByText('submission-1')
            .closest('a'))
            .toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Download submission submission-1' }))
        await waitFor(() => expect(mockGetSubmissionDownloadUrl)
            .toHaveBeenCalledWith('submission-1'))
        await waitFor(() => expect(anchorClick)
            .toHaveBeenCalledTimes(1))
        expect(anchorClick.mock.instances[0])
            .toMatchObject({
                href: 'https://clean-storage.example/submission-1.zip',
                rel: 'noreferrer',
                target: '_blank',
            })
        expect(screen.getByRole('button', { name: 'View history for submission submission-1' }))
            .toBeInTheDocument()
        const submissionRequest = mockUseSWR.mock.calls.find(([key]) => (
            Array.isArray(key)
            && key[0] === 'opportunities:submissions'
            && key[2] === '123'
        ))
        expect(submissionRequest?.[2])
            .toMatchObject({
                errorRetryCount: 2,
                errorRetryInterval: 10000,
                refreshInterval: 30000,
                revalidateOnFocus: true,
                shouldRetryOnError: true,
            })
    })

    it('keeps loaded My Submissions visible through a transient refresh failure', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = { ...mockChallenge, status: 'ACTIVE' }
        mockSubmissions = [{
            createdAt: '2026-06-03T09:30:00.000Z',
            id: 'cached-submission',
            status: 'ACTIVE',
            type: 'CONTEST_SUBMISSION',
        }]
        mockSubmissionsError = new Error('Temporary Review API failure')

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        expect(screen.getByText('cached-submission'))
            .toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: 'This section could not be loaded.' }))
            .not.toBeInTheDocument()
    })

    it('keeps the explicit retry action for an initial My Submissions failure', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = { ...mockChallenge, status: 'ACTIVE' }
        mockSubmissionsError = new Error('Review API unavailable')
        mockSubmissionsLoaded = false

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        expect(screen.getByRole('heading', { name: 'This section could not be loaded.' }))
            .toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
        expect(mockSubmissionsMutate)
            .toHaveBeenCalledTimes(1)
    })

    it('shows an active submission as completed after its challenge completes', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockSubmissions = [{
            createdAt: '2026-06-03T09:30:00.000Z',
            id: 'submission-1',
            status: 'ACTIVE',
            type: 'CONTEST_SUBMISSION',
        }]
        mockChallenge = { ...mockChallenge, status: 'COMPLETED' }

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        expect(screen.getByText('Completed'))
            .toBeInTheDocument()
        expect(screen.queryByText('In Review'))
            .not.toBeInTheDocument()
    })

    it('shows an active submission as completed once the Review phase actually ends', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockSubmissions = [{
            createdAt: '2026-06-03T09:30:00.000Z',
            id: 'submission-1',
            status: 'ACTIVE',
            type: 'CONTEST_SUBMISSION',
        }]
        mockChallenge = {
            ...mockChallenge,
            phases: [{
                actualEndDate: '2026-06-04T09:30:00.000Z',
                isOpen: false,
                name: 'Review',
            }],
            status: 'ACTIVE',
        }

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        expect(screen.getByText('Completed'))
            .toBeInTheDocument()
        expect(screen.queryByText('In Review'))
            .not.toBeInTheDocument()
    })

    it('shows an active submission as completed when its final review summation arrives', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockSubmissions = [{
            createdAt: '2026-06-03T09:30:00.000Z',
            id: 'submission-1',
            reviewSummation: [{ aggregateScore: 92.5, isFinal: true }],
            status: 'ACTIVE',
            type: 'CONTEST_SUBMISSION',
        }]
        mockChallenge = { ...mockChallenge, phases: [], status: 'ACTIVE' }

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        expect(screen.getByText('Completed'))
            .toBeInTheDocument()
        expect(screen.queryByText('In Review'))
            .not.toBeInTheDocument()
    })

    it('shows a passing final manual review instead of an earlier AI failure', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = {
            ...mockChallenge,
            reviewers: [{ aiWorkflowId: 'ai-workflow' }],
            status: 'COMPLETED',
        }
        mockSubmissions = [{
            aiDecisionScore: 60,
            createdAt: '2026-06-03T09:30:00.000Z',
            id: 'submission-1',
            reviewSummation: [{ aggregateScore: 100, isFinal: true, isPassing: true }],
            status: 'AI_FAILED_REVIEW',
            type: 'CONTEST_SUBMISSION',
        }]
        mockAiWorkflowRuns = {
            'submission-1': [{
                completedAt: '2026-06-03T09:35:00.000Z',
                id: 'ai-run',
                score: 60,
                status: 'SUCCESS',
                workflow: {
                    name: 'AI reviewer',
                    scorecard: { minimumPassingScore: 75 },
                },
            }],
        }

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        expect(screen.getByRole('cell', { name: 'Completed' }))
            .toBeInTheDocument()
        expect(screen.getByRole('cell', { name: '100' }))
            .toBeInTheDocument()
        expect(screen.queryByText('Ai Failed Review'))
            .not.toBeInTheDocument()
        expect(within(screen.getByRole('table', { name: 'AI review details for submission submission-1' }))
            .getByText('FAILED'))
            .toBeInTheDocument()
    })

    it.each([
        { reviewSummation: [{ isFinal: true, isPassing: true }] },
        { reviewSummation: [{ is_final: true, isPassing: true }] },
        { reviewSummations: [{ isPassing: true, type: ' FINAL ' }] },
    ])('uses a passing final review before the challenge completes: %j', summations => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = { ...mockChallenge, phases: [], status: 'ACTIVE' }
        mockSubmissions = [{
            ...summations,
            id: 'submission-1',
            status: ' ai_failed_review ',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        expect(screen.getByRole('cell', { name: 'Completed' }))
            .toBeInTheDocument()
    })

    it.each<[boolean, string]>([
        [true, 'Completed'],
        [false, 'Failed Review'],
    ])('uses the latest final manual review outcome when passing is %s', (isPassing, label) => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockSubmissions = [{
            id: 'submission-1',
            reviewSummation: [
                { isFinal: true, isPassing, reviewedDate: '2026-06-04T09:30:00.000Z' },
                { isFinal: true, isPassing: !isPassing, reviewedDate: '2026-06-03T09:30:00.000Z' },
            ],
            status: 'AI_FAILED_REVIEW',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        expect(screen.getByRole('cell', { name: label }))
            .toBeInTheDocument()
        expect(screen.queryByText('Ai Failed Review'))
            .not.toBeInTheDocument()
    })

    it.each([
        {},
        { aiDecisionScore: 100 },
        { reviewSummation: [{ aggregateScore: 100, isFinal: false, isPassing: true }] },
        { reviewSummation: [{ aggregateScore: 100, isFinal: true }] },
    ])('preserves an AI failure without a final manual outcome after challenge completion: %j', submission => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = {
            ...mockChallenge,
            phases: [{ actualEndDate: '2026-06-04T09:30:00.000Z', isOpen: false, name: 'Review' }],
            status: 'COMPLETED',
        }
        mockSubmissions = [{ ...submission, id: 'submission-1', status: 'AI_FAILED_REVIEW' }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        expect(screen.getByRole('cell', { name: 'Ai Failed Review' }))
            .toBeInTheDocument()
        expect(screen.queryByText('Completed'))
            .not.toBeInTheDocument()
    })

    it.each([
        ['FAILED_REVIEW', 'Failed Review'],
        ['FAILED_SCREENING', 'Failed Screening'],
        ['FAILED_CHECKPOINT_REVIEW', 'Failed Checkpoint Review'],
        ['FAILED_CHECKPOINT_SCREENING', 'Failed Checkpoint Screening'],
        ['DELETED', 'Deleted'],
    ])('preserves an explicit %s submission status after challenge completion', (status, label) => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockSubmissions = [{
            createdAt: '2026-06-03T09:30:00.000Z',
            id: 'submission-1',
            reviewSummation: [{ aggregateScore: 100, isFinal: true, isPassing: true }],
            status,
            type: 'CONTEST_SUBMISSION',
        }]
        mockChallenge = { ...mockChallenge, status: 'COMPLETED' }

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        expect(screen.getByRole('cell', { name: label }))
            .toBeInTheDocument()
        expect(screen.queryByText('Completed'))
            .not.toBeInTheDocument()
    })

    it('does not offer a clean-storage download for an external URL submission', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = {
            ...mockChallenge,
            metadata: [{ name: 'submission_type', value: 'url' }],
        }
        mockSubmissions = [{
            createdAt: '2026-06-03T09:30:00.000Z',
            id: 'url-submission',
            isFileSubmission: false,
            status: 'ACTIVE',
            type: 'CONTEST_SUBMISSION',
            url: 'https://deliverables.example.com/member/result',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        expect(screen.queryByRole('button', { name: 'Download submission url-submission' }))
            .not.toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Open submission url-submission in Review App' }))
            .toBeInTheDocument()
    })

    it('displays a completed AI workflow score in active My Submissions', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = { ...mockChallenge, status: 'ACTIVE', tags: ['AI'] }
        mockSubmissions = [{
            aiDecisionScore: 87.625,
            createdAt: '2026-09-09T04:30:00.000Z',
            id: 'ai-reviewed-submission',
            status: 'ACTIVE',
            type: 'CONTEST_SUBMISSION',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        expect(screen.getByRole('columnheader', { name: 'Score' }))
            .toBeInTheDocument()
        expect(screen.getByRole('cell', { name: '87.625' }))
            .toHaveAttribute('data-mobile-label', 'Score')
    })

    it('expands the first AI workflow result and toggles each submission independently', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = {
            ...mockChallenge,
            reviewers: [{ aiWorkflowId: 'configured-workflow' }],
            status: 'ACTIVE',
        }
        mockSubmissions = [
            {
                aiDecisionScore: 92,
                createdAt: '2026-09-11T06:50:00.000Z',
                id: 'newest-submission',
                status: 'ACTIVE',
                type: 'CONTEST_SUBMISSION',
            },
            {
                aiDecisionScore: 60,
                createdAt: '2026-09-10T06:50:00.000Z',
                id: 'older-submission',
                status: 'ACTIVE',
                type: 'CONTEST_SUBMISSION',
            },
        ]
        mockAiWorkflowRuns = {
            'newest-submission': [{
                completedAt: '2026-09-11T06:56:55.997Z',
                id: 'run-newest',
                score: 92,
                status: 'SUCCESS',
                workflow: {
                    id: 'nested-workflow-id',
                    name: '[AWS:Claude-Haiku-4.5] - Submission Requirements Workflow',
                    scorecard: { minimumPassingScore: 75 },
                },
                workflowId: 'returned-top-level-workflow-id',
            }],
            'older-submission': [{
                completedAt: '2026-09-10T06:56:55.997Z',
                id: 'run-older',
                score: 60,
                status: 'SUCCESS',
                workflow: {
                    name: 'Older AI workflow',
                    scorecard: { minimumPassingScore: 75 },
                },
                workflowId: 'older-workflow-id',
            }],
        }

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        const newestToggle = screen.getByRole('button', {
            name: 'Collapse AI review details for submission newest-submission',
        })
        expect(newestToggle)
            .toHaveAttribute('aria-expanded', 'true')
        expect(screen.getByRole('button', {
            name: 'Expand AI review details for submission older-submission',
        }))
            .toHaveAttribute('aria-expanded', 'false')
        const newestDetails = screen.getByRole('table', {
            name: 'AI review details for submission newest-submission',
        })
        const detailHeaders = ['AI Reviewer', 'Review Date', 'Score', 'Result']
        detailHeaders.forEach(header => {
            expect(within(newestDetails)
                .getByRole('columnheader', { name: header }))
                .toBeInTheDocument()
        })
        expect(within(newestDetails)
            .getByText('PASSED'))
            .toBeInTheDocument()
        expect(within(newestDetails)
            .getByRole('link', { name: '92' }))
            .toHaveAttribute(
                'href',
                'https://review.topcoder-dev.com/active-challenges/challenge-id/reviews/newest-submission'
                    + '?workflowId=returned-top-level-workflow-id',
            )
        const workflowRequest = mockUseSWR.mock.calls.find(([key]) => (
            Array.isArray(key)
            && key[0] === 'opportunities:submission-ai-workflow-runs'
            && key[1] === 'newest-submission'
        ))
        const refreshInterval = workflowRequest?.[2]?.refreshInterval as (
            runs: Array<{ status?: string }>
        ) => number
        expect(refreshInterval([]))
            .toBe(10000)
        expect(refreshInterval([{ status: 'SUCCESS' }]))
            .toBe(0)

        fireEvent.click(screen.getByRole('button', {
            name: 'Expand AI review details for submission older-submission',
        }))

        expect(screen.getByRole('table', {
            name: 'AI review details for submission newest-submission',
        }))
            .toBeInTheDocument()
        const olderDetails = screen.getByRole('table', {
            name: 'AI review details for submission older-submission',
        })
        expect(within(olderDetails)
            .getByText('FAILED'))
            .toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', {
            name: 'Collapse AI review details for submission older-submission',
        }))
        expect(screen.queryByRole('table', {
            name: 'AI review details for submission older-submission',
        }))
            .not.toBeInTheDocument()
        expect(screen.getByRole('table', {
            name: 'AI review details for submission newest-submission',
        }))
            .toBeInTheDocument()
    })

    it('handles missing AI workflow status without crashing', () => {
        expect(submissionAiWorkflowRunResult({ id: 'run-without-status' }))
            .toEqual({ kind: 'status', label: 'UNKNOWN' })
        expect(submissionAiWorkflowRunResult({ id: 'legacy-failure', status: 'FAILED' }))
            .toEqual({ kind: 'failed', label: 'FAILED' })
    })

    it('renders and deletes the compact Design My Submissions actions', async () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = {
            ...mockChallenge,
            phases: [{ isOpen: true, name: 'Submission' }],
            track: 'Design',
        }
        mockSubmissions = [{
            createdAt: '2026-06-03T09:30:00.000Z',
            id: 'submission-1',
            type: 'CONTEST_SUBMISSION',
        }]
        jest.spyOn(window, 'confirm')
            .mockReturnValue(true)

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        const headers = ['Submission ID', 'Type', 'Submission Date', 'Actions']
        headers.forEach(header => expect(screen.getByRole('columnheader', { name: header }))
            .toBeInTheDocument())
        expect(screen.queryByRole('columnheader', { name: 'Current Status' }))
            .not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Download submission submission-1' }))
            .toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Open submission submission-1 in Review App' }))
            .toBeInTheDocument()

        const deleteButton = screen.getByRole('button', { name: 'Delete submission submission-1' })
        fireEvent.click(deleteButton)
        expect(screen.getByRole('dialog', { name: 'Delete submission?' }))
            .toHaveTextContent('Delete submission submission-1? This action cannot be undone.')
        expect(window.confirm).not.toHaveBeenCalled()
        expect(mockDeleteSubmission).not.toHaveBeenCalled()
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }))

        await waitFor(() => expect(mockDeleteSubmission)
            .toHaveBeenCalledWith('submission-1'))
        await waitFor(() => expect(deleteButton)
            .not.toBeDisabled())
    })

    it.each([
        ['Submission', 'contest-submission', 'checkpoint-submission'],
        ['Checkpoint Submission', 'checkpoint-submission', 'contest-submission'],
    ])(
        'only enables the matching submission type during the Design %s phase',
        (activePhase, enabledSubmissionId, disabledSubmissionId) => {
            mockProfile = { handle: 'coder', userId: 123 }
            mockRegistration = { id: 'resource-id' }
            mockChallenge = {
                ...mockChallenge,
                phases: [
                    { isOpen: activePhase === 'Checkpoint Submission', name: 'Checkpoint Submission' },
                    { isOpen: activePhase === 'Submission', name: 'Submission' },
                ],
                track: 'Design',
            }
            mockSubmissions = [
                {
                    createdAt: '2026-06-03T09:30:00.000Z',
                    id: 'contest-submission',
                    type: 'CONTEST_SUBMISSION',
                },
                {
                    createdAt: '2026-06-02T09:30:00.000Z',
                    id: 'checkpoint-submission',
                    type: 'CHECKPOINT_SUBMISSION',
                },
            ]

            renderPage()
            fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

            expect(screen.getByRole('button', { name: `Delete submission ${enabledSubmissionId}` }))
                .toBeEnabled()
            const disabledDeleteButton = screen.getByRole('button', {
                name: `Delete submission ${disabledSubmissionId}`,
            })
            expect(disabledDeleteButton)
                .toBeDisabled()
            expect(disabledDeleteButton)
                .toHaveAttribute('title', 'Submission deletion is closed')
            expect(screen.getByRole('button', { name: `Download submission ${disabledSubmissionId}` }))
                .toBeEnabled()
            expect(screen.getByRole('link', {
                name: `Open submission ${disabledSubmissionId} in Review App`,
            }))
                .toBeInTheDocument()
            fireEvent.click(disabledDeleteButton)
            expect(mockDeleteSubmission)
                .not.toHaveBeenCalled()
        },
    )

    it('disables Design submission deletion after the submission phase closes', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = {
            ...mockChallenge,
            phases: [{ isOpen: true, name: 'Review' }],
            track: 'Design',
        }
        mockSubmissions = [{
            createdAt: '2026-06-03T09:30:00.000Z',
            id: 'submission-closed',
            type: 'CONTEST_SUBMISSION',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        const deleteButton = screen.getByRole('button', {
            name: 'Delete submission submission-closed',
        })
        expect(deleteButton)
            .toBeDisabled()
        expect(deleteButton)
            .toHaveAttribute('title', 'Submission deletion is closed')
        expect(mockDeleteSubmission)
            .not.toHaveBeenCalled()
    })

    it('renders the compact QA My Submissions columns and authored actions', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = {
            ...mockChallenge,
            status: 'COMPLETED',
            track: 'Quality Assurance',
        }
        mockSubmissions = [{
            createdAt: '2026-06-03T09:30:00.000Z',
            id: 'submission-qa',
            type: 'CONTEST_SUBMISSION',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        const headers = ['Submission ID', 'Type', 'Submission Date', 'Actions']
        headers.forEach(header => expect(screen.getByRole('columnheader', { name: header }))
            .toBeInTheDocument())
        expect(screen.queryByRole('columnheader', { name: 'Current Status' }))
            .not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Download submission submission-qa' }))
            .toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Open submission submission-qa in Review App' }))
            .toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Delete submission submission-qa' }))
            .not.toBeInTheDocument()
    })

    it.each([
        ['ACTIVE', false],
        ['COMPLETED', true],
        ['CANCELLED_FAILED_REVIEW', false],
        ['CANCELLED', false],
    ])('gates other contestants artifact actions for %s challenges', (status, allowed) => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = { ...mockChallenge, status, type: 'Marathon Match' }
        mockSubmissions = [{ finalScore: 100, id: 'submission-other', memberId: '456' }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
        const action = screen.queryByRole('button', { name: 'Download submission artifacts submission-other' })
        if (allowed) {
            expect(action)
                .toBeInTheDocument()
            fireEvent.click(action as HTMLElement)
            expect(screen.getByText('Artifacts modal submission-other'))
                .toBeInTheDocument()
        } else {
            expect(action).not.toBeInTheDocument()
        }
    })

    it.each([
        ['Handle', ['Beta', 'unknown', 'Zulu']],
        ['Rating', ['Zulu', 'Beta', 'unknown']],
        ['Provisional Score', ['Zulu', 'Beta', 'unknown']],
        ['Final Score', ['Beta', 'Zulu', 'unknown']],
        ['Provisional Rank', ['Beta', 'Zulu', 'unknown']],
        ['Final Rank', ['Zulu', 'Beta', 'unknown']],
    ])('sorts %s in both directions using displayed values', (label, ascending) => {
        mockChallenge = { ...mockChallenge, phases: [], status: 'COMPLETED', type: 'Marathon Match' }
        mockSubmissions = [
            { finalScore: 20, id: 'a', memberId: '1', provisionalScore: 2, rating: 999, submitterHandle: 'A' },
            { finalScore: 3, id: 'b', memberId: '2', provisionalScore: 10, rating: 888, submitterHandle: 'B' },
            { id: 'c', submitterHandle: 'unknown' },
        ]
        mockMemberProfiles = [
            { handle: 'Zulu', maxRating: 2, userId: '1' },
            { handle: 'Beta', maxRating: 10, userId: '2' },
        ]
        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
        fireEvent.click(screen.getByRole('button', { name: label }))
        const rowHandles = (): string[] => screen.getAllByRole('row')
            .slice(1)
            .map(row => within(row)
                .getByRole('link').textContent ?? '')
        expect(rowHandles())
            .toEqual(ascending)
        expect(screen.getByRole('columnheader', { name: label }))
            .toHaveAttribute('aria-sort', 'ascending')
        fireEvent.click(screen.getByRole('button', { name: label }))
        expect(rowHandles())
            .toEqual(label === 'Handle' ? [...ascending].reverse() : [ascending[1], ascending[0], 'unknown'])
        expect(screen.getByRole('columnheader', { name: label }))
            .toHaveAttribute('aria-sort', 'descending')
        expect(screen.getByRole('columnheader', { name: 'Submission Date' }))
            .toHaveAttribute('aria-sort', 'none')
        expect(screen.getByRole('columnheader', { name: label })
            .querySelector('svg'))
            .toBeInTheDocument()
        screen.getAllByRole('columnheader')
            .filter(header => header.getAttribute('aria-sort') === 'none')
            .forEach(header => expect(header.querySelector('svg')).not.toBeInTheDocument())
    })

    it('shows global MM ranks across date-sorted pages and supports mobile rank sorting', () => {
        mockChallenge = { ...mockChallenge, phases: [], status: 'COMPLETED', type: 'Marathon Match' }
        mockSubmissions = Array.from({ length: 202 }, (_value, index) => ({
            finalScore: 300 - index,
            id: `submission-${index}`,
            provisionalScore: index,
            submittedDate: new Date(Date.UTC(2026, 9, 14, 0, index))
                .toISOString(),
            submitterHandle: `coder${index}`,
        }))
        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
        expect(mockUseSWR)
            .toHaveBeenCalledWith(
                ['opportunities:submissions', 'challenge-id', undefined, 'all', 'all', 'desc'],
                expect.any(Function),
                expect.any(Object),
            )
        expect(screen.getAllByRole('columnheader')
            .slice(0, 3)
            .map(header => header.textContent))
            .toEqual(['Final Rank', 'Provisional Rank', 'Handle'])
        expect(screen.getByRole('columnheader', { name: 'Final Score' }))
            .toHaveAttribute('aria-sort', 'descending')
        expect(within(screen.getAllByRole('row')[1])
            .getByRole('link', { name: 'coder0' }))
            .toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', { name: 'Submission Date' }))
        fireEvent.click(screen.getByRole('button', { name: 'Submission Date' }))
        const firstRow = screen.getAllByRole('row')[1]
        expect(within(firstRow)
            .getAllByRole('cell')
            .slice(0, 2)
            .map(cell => cell.textContent))
            .toEqual(['202', '1'])
        expect(within(firstRow)
            .getAllByRole('cell')[0])
            .toHaveAttribute('data-mobile-label', 'Final Rank')
        expect(within(firstRow)
            .getAllByRole('cell')[1])
            .toHaveAttribute('data-mobile-label', 'Provisional Rank')
        fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
        expect(screen.getAllByRole('row'))
            .toHaveLength(3)
        expect(within(screen.getAllByRole('row')[1])
            .getAllByRole('cell')
            .slice(0, 2)
            .map(cell => cell.textContent))
            .toEqual(['2', '201'])
        fireEvent.change(screen.getByRole('combobox', { name: 'Sort submissions by' }), {
            target: { value: 'finalRank' },
        })
        expect(screen.getAllByRole('row'))
            .toHaveLength(201)
        expect(within(screen.getAllByRole('row')[1])
            .getByRole('link', { name: 'coder0' }))
            .toBeInTheDocument()
    })

    it('hides final ranks while Submission is open and marks missing scores unranked', () => {
        mockChallenge = { ...mockChallenge, type: 'Marathon Match' }
        mockSubmissions = [
            { finalScore: 99, id: 'scored', provisionalScore: 80, submitterHandle: 'scored' },
            { id: 'missing', submitterHandle: 'missing' },
        ]
        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
        expect(screen.getAllByRole('row')
            .slice(1)
            .map(row => within(row)
                .getAllByRole('cell')
                .slice(0, 2)
                .map(cell => cell.textContent)))
            .toEqual([['N/A', '1'], ['N/A', 'N/A']])
        fireEvent.click(screen.getByRole('button', { name: 'Final Rank' }))
        expect(within(screen.getAllByRole('row')[1])
            .getByRole('link', { name: 'scored' }))
            .toBeInTheDocument()
    })

    it.each([
        ['Development', 'Challenge'],
        ['Development', 'First2Finish'],
        ['Quality Assurance', 'Challenge'],
        ['Design', 'Challenge'],
    ])('omits MM ranks for %s %s challenges', (track, type) => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockChallenge = { ...mockChallenge, track, type }
        mockSubmissions = [{ id: 'submission-1', submitterHandle: 'coder' }]
        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
        expect(screen.queryByRole('columnheader', { name: 'Final Rank' })).not.toBeInTheDocument()
        expect(screen.queryByRole('columnheader', { name: 'Provisional Rank' })).not.toBeInTheDocument()
        expect(screen.queryByRole('option', { name: 'Final Rank' })).not.toBeInTheDocument()
        expect(screen.queryByRole('option', { name: 'Provisional Rank' })).not.toBeInTheDocument()
    })

    it('keeps My Submissions on date ordering after sorting the public table by handle', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = { ...mockChallenge, type: 'Marathon Match' }
        mockSubmissions = [{ id: 'submission-1', memberId: '123', submitterHandle: 'coder' }]
        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
        fireEvent.click(screen.getByRole('button', { name: 'Handle' }))
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))
        expect(screen.queryByRole('columnheader', { name: 'Final Rank' })).not.toBeInTheDocument()
        expect(screen.queryByRole('columnheader', { name: 'Provisional Rank' })).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Sort by Submission Date' }))
            .toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Sort by Handle' }))
            .not.toBeInTheDocument()
    })

    it('sorts across the whole collection before pagination and resets the page for a different field', () => {
        mockChallenge = { ...mockChallenge, type: 'Marathon Match' }
        mockSubmissions = Array.from({ length: 202 }, (_value, index) => ({
            id: `submission-${index}`,
            rating: index,
            submitterHandle: `coder${String(201 - index)
                .padStart(3, '0')}`,
        }))
        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
        fireEvent.click(screen.getByRole('button', { name: 'Handle' }))
        expect(screen.getAllByRole('row'))
            .toHaveLength(201)
        expect(screen.getByText('1 - 200 of 202 items'))
            .toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'coder000' }))
            .toBeInTheDocument()
        expect(screen.queryByRole('link', { name: 'coder201' })).not.toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
        expect(screen.getAllByRole('row'))
            .toHaveLength(3)
        expect(screen.getByText('201 - 202 of 202 items'))
            .toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'coder201' }))
            .toBeInTheDocument()
        fireEvent.change(screen.getByRole('combobox', { name: 'Items per page:' }), { target: { value: '10' } })
        expect(screen.getAllByRole('row'))
            .toHaveLength(11)
        expect(screen.getByText('1 - 10 of 202 items'))
            .toBeInTheDocument()
        fireEvent.change(screen.getByRole('combobox', { name: 'Items per page:' }), { target: { value: '200' } })
        expect(screen.getAllByRole('row'))
            .toHaveLength(201)
        fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
        fireEvent.click(screen.getByRole('button', { name: 'Rating' }))
        expect(screen.getAllByRole('row'))
            .toHaveLength(201)
        expect(screen.getByText('1 - 200 of 202 items'))
            .toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'coder201' }))
            .toBeInTheDocument()
    })

    it('renders Marathon Match testing progress and both score phases without rounding', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = { ...mockChallenge, type: 'Marathon Match' }
        mockSubmissions = [{
            createdAt: '2026-06-03T09:30:00.000Z',
            finalScore: 99.31399426811394,
            id: 'submission-1',
            memberId: '123',
            provisionalScore: 99.08838088531581,
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))
        const headers = [
            'Current Test Process',
            'Test Status',
            'Final Score',
            'Provisional Score',
        ]
        headers.forEach(header => expect(screen.getByRole('columnheader', { name: header }))
            .toBeInTheDocument())
        expect(screen.getByText('System'))
            .toBeInTheDocument()
        expect(screen.queryByRole('columnheader', { name: 'Test Progress' }))
            .not.toBeInTheDocument()
        expect(screen.getByRole('progressbar', { name: 'Test progress for submission submission-1' }))
            .toHaveAttribute('aria-valuenow', '50')
        expect(screen.getByText('50%'))
            .toBeInTheDocument()
        const finalScore = screen.getByRole('cell', { name: '99.31399426811394' })
        expect(finalScore)
            .toBeInTheDocument()
        expect(screen.getByRole('cell', { name: '99.08838088531581' }))
            .toBeInTheDocument()
        expect(screen.getByRole('cell', { name: '99.08838088531581' }))
            .toHaveAttribute('data-mobile-label', 'Provisional Score')
        expect(finalScore.closest('.tableCard'))
            .toHaveClass('myMarathonTableCard')
        expect(screen.getByRole('link', { name: 'Open Review App' }))
            .toBeInTheDocument()
        expect(screen.queryByRole('link', {
            name: 'Open submission submission-1 in Review App',
        }))
            .not.toBeInTheDocument()
        const artifactsButton = screen.getByRole('button', {
            name: 'Download submission artifacts submission-1',
        })
        fireEvent.click(artifactsButton)
        expect(screen.getByText('Artifacts modal submission-1'))
            .toBeInTheDocument()
        const scoreRequest = mockUseSWR.mock.calls.find(([key]) => (
            Array.isArray(key) && key[0] === 'opportunities:mm-review-summations'
        ))
        expect(scoreRequest?.[2])
            .toMatchObject({ shouldRetryOnError: false })
    })

    it.each(['Submissions', 'My Submissions'])('shows a failed system result as zero in %s', tab => {
        const utils = jest.requireMock('../utils')
        const actual = jest.requireActual('../utils/marathon-match.utils')
        jest.spyOn(utils, 'marathonSubmissionScores')
            .mockImplementation(actual.marathonSubmissionScores)
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = { ...mockChallenge, phases: [], status: 'COMPLETED', type: 'Marathon Match' }
        mockSubmissions = [{ id: 'failed-attempt', memberId: '123', status: 'ACTIVE' }]
        mockReviewSummations = [{
            aggregateScore: -1,
            id: 'failed-system-result',
            isFinal: true,
            isPassing: false,
            submissionId: 'failed-attempt',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: new RegExp(`^${tab}`) }))

        expect(screen.getByRole('cell', { name: '0' }))
            .toHaveAttribute('data-mobile-label', 'Final Score')
    })

    it.each(['Provisional', 'System'])('shows a timed-out %s attempt as Failed in My Submissions', process => {
        const utils = jest.requireMock('../utils')
        const actual = jest.requireActual('../utils/marathon-match.utils')
        jest.spyOn(utils, 'marathonSubmissionScores')
            .mockImplementation(actual.marathonSubmissionScores)
        jest.spyOn(utils, 'marathonSubmissionTestProgress')
            .mockImplementation(actual.marathonSubmissionTestProgress)
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = { ...mockChallenge, type: 'Marathon Match' }
        mockSubmissions = [{ id: 'timeout-attempt', memberId: '123', status: 'ACTIVE' }]
        mockReviewSummations = [{
            aggregateScore: -1,
            id: 'timeout-result',
            isFinal: process === 'System',
            isPassing: false,
            isProvisional: process === 'Provisional',
            metadata: { testProgress: 1, testStatus: 'PASSED' },
            submissionId: 'timeout-attempt',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))

        expect(screen.getByRole('cell', { name: process }))
            .toHaveAttribute('data-mobile-label', 'Current Test Process')
        expect(screen.getByText('Failed'))
            .toHaveClass('testStatusFailed')
        expect(screen.queryByText('Passed'))
            .not.toBeInTheDocument()
        expect(screen.getByRole('cell', { name: process === 'System' ? '0' : '-1' }))
            .toHaveAttribute('data-mobile-label', process === 'System' ? 'Final Score' : 'Provisional Score')
    })

    it('shows cancelled Marathon attempts without scorer placeholder scores', () => {
        const utils = jest.requireMock('../utils')
        const actual = jest.requireActual('../utils/marathon-match.utils')
        jest.spyOn(utils, 'marathonSubmissionScores')
            .mockImplementation(actual.marathonSubmissionScores)
        jest.spyOn(utils, 'marathonSubmissionTestProgress')
            .mockImplementation(actual.marathonSubmissionTestProgress)
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = { ...mockChallenge, type: 'Marathon Match' }
        mockSubmissions = [{
            id: 'cancelled-attempt',
            memberId: '123',
            provisionalScore: 99,
            status: 'ACTIVE',
        }]
        mockReviewSummations = [{
            aggregateScore: -1,
            id: 'cancelled-result',
            isProvisional: true,
            metadata: { testProgress: 1, testStatus: 'CANCELLED' },
            submissionId: 'cancelled-attempt',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'My Submissions' }))
        expect(screen.getByText('Cancelled'))
            .toHaveClass('testStatusCancelled')
        expect(screen.queryByRole('progressbar'))
            .not.toBeInTheDocument()
        expect(screen.queryByText('Failed'))
            .not.toBeInTheDocument()
        expect(screen.queryByRole('cell', { name: '-1' }))
            .not.toBeInTheDocument()
        expect(screen.queryByRole('cell', { name: '99' }))
            .not.toBeInTheDocument()
        expect(screen.getByRole('cell', { name: 'N/A' }))
            .toHaveAttribute('data-mobile-label', 'Provisional Score')
    })

    it('keeps the Marathon Match submissions table compact on desktop', () => {
        expect(challengeDetailStyles)
            .toMatch(/\.myMarathonTable\s*\{[\s\S]*?th,\s*td\s*\{\s*padding-inline: 12px;/)
        expect(challengeDetailStyles)
            .toMatch(/\.myMarathonTableCard\s*\{[\s\S]*?\.myMarathonTable\s*\{\s*min-width: 1040px;/)
        expect(challengeDetailStyles)
            .not.toContain('min-width: 1280px;')
    })

    it('gives the Marathon Match submission id and date columns breathing room', () => {
        const marathonBlock = (challengeDetailStyles.match(/\.myMarathonTable\s*\{[\s\S]*?\n\}/g) ?? [])
            .find(block => block.includes('th:first-child')) ?? ''
        const widthFor = (selector: string): number => Number(
            new RegExp(`${selector}\\s*\\{\\s*width: (\\d+)px;`)
                .exec(marathonBlock)?.[1] ?? '0',
        )
        const submissionIdWidth = widthFor('th:first-child')
        const submissionDateWidth = widthFor('th:nth-child\\(2\\)')
        const columnWidths = [
            submissionIdWidth,
            submissionDateWidth,
            widthFor('th:nth-child\\(3\\)'),
            widthFor('th:nth-child\\(4\\)'),
            widthFor('th:nth-child\\(5\\)'),
            widthFor('th:nth-child\\(6\\)'),
            widthFor('th:nth-child\\(7\\)'),
        ]

        expect(submissionIdWidth)
            .toBeGreaterThanOrEqual(170)
        expect(submissionDateWidth)
            .toBeGreaterThanOrEqual(194)
        // The fixed layout scales these proportionally, so the total must stay at the
        // scroll-free budget proven in PM-6311.
        expect(columnWidths.reduce((total, width) => total + width, 0))
            .toBe(1040)
    })

    it('preserves full precision for both Marathon Match score phases in Submissions', () => {
        mockProfile = { handle: 'coder', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = {
            ...mockChallenge,
            phases: [{
                isOpen: false,
                name: 'Review',
                scheduledStartDate: '2026-06-04T09:30:00.000Z',
            }],
            type: 'Marathon Match',
        }
        mockSubmissions = [{
            id: 'submission-1',
            provisionalScore: 99.904666,
            submitterHandle: 'coder',
        }]
        mockReviewSummations = [{
            aggregateScore: 99.797812,
            isFinal: true,
            submissionId: 'submission-1',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))

        expect(screen.getByRole('cell', { name: '99.904666' }))
            .toBeInTheDocument()
        expect(screen.getByRole('cell', { name: '99.797812' }))
            .toBeInTheDocument()
    })

    it('shows released development ranks and scores with mobile labels and sortable columns', () => {
        const utils = jest.requireMock('../utils')
        const actual = jest.requireActual('../utils/marathon-match.utils')
        jest.spyOn(utils, 'marathonSubmissionScores')
            .mockImplementation(actual.marathonSubmissionScores)
        mockProfile = { handle: 'viewer', userId: 123 }
        mockChallenge = {
            ...mockChallenge,
            phases: [],
            status: 'COMPLETED',
            winners: [{ placement: 1, userId: '42' }],
        }
        mockSubmissions = [
            {
                id: 'winner',
                review: [{ finalScore: 99.5, initialScore: 90 }],
                submitterHandle: 'winner',
            },
            { finalScore: 99.5, id: 'tied', initialScore: 91, submitterHandle: 'tied' },
            { finalScore: 0, id: 'zero', initialScore: 0, submitterHandle: 'zero' },
            { id: 'unscored', submitterHandle: 'unscored' },
        ]
        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))

        expect(screen.getAllByRole('columnheader')
            .map(header => header.textContent))
            .toEqual(['Rank', 'Handle', 'Rating', 'Submission Date', 'Initial Score', 'Final Score', 'Action'])
        const rows = screen.getAllByRole('row')
            .slice(1)
        expect(rows.map(row => within(row)
            .getAllByRole('cell')[0].textContent))
            .toEqual(['1', '1', '3', 'N/A'])
        expect(within(rows[0])
            .getByRole('cell', { name: '90' }))
            .toHaveAttribute('data-mobile-label', 'Initial Score')
        expect(within(rows[0])
            .getByRole('cell', { name: '99.5' }))
            .toHaveAttribute('data-mobile-label', 'Final Score')
        expect(within(rows[0])
            .getByRole('cell', { name: '1' }))
            .toHaveAttribute('data-mobile-label', 'Rank')
        expect(within(rows[3])
            .getAllByRole('cell')[4])
            .toHaveTextContent('N/A')
        expect(within(rows[3])
            .getAllByRole('cell')[5])
            .toHaveTextContent('-')

        fireEvent.click(screen.getByRole('button', { name: 'Final Score' }))
        expect(screen.getAllByRole('row')[1])
            .toHaveTextContent('zero')
        fireEvent.click(screen.getByRole('button', { name: 'Initial Score' }))
        expect(screen.getAllByRole('row')[1])
            .toHaveTextContent('zero')
        fireEvent.change(screen.getByRole('combobox', { name: 'Sort submissions by' }), {
            target: { value: 'finalRank' },
        })
        expect(screen.getAllByRole('row')[1])
            .toHaveTextContent('winner')
        expect(screen.getByRole('button', { name: 'Sort by Rank' }))
            .toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', { name: 'Rank' }))
        expect(screen.getAllByRole('row')[1])
            .toHaveTextContent('zero')
        expect(screen.getAllByRole('row')[4])
            .toHaveTextContent('unscored')
    })

    it('keeps development ranks global across pagination and sorting', () => {
        mockProfile = { handle: 'viewer', userId: 123 }
        mockChallenge = {
            ...mockChallenge,
            phases: [],
            status: 'COMPLETED',
            winners: [{ placement: 1, userId: '42' }],
        }
        mockSubmissions = Array.from({ length: 12 }, (_value, index) => ({
            finalScore: index,
            id: `submission-${index}`,
            submittedDate: `2026-06-${String(20 - index)
                .padStart(2, '0')}T09:30:00.000Z`,
            submitterHandle: `coder${index}`,
        }))
        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
        expect(within(screen.getAllByRole('row')[1])
            .getAllByRole('cell')[0])
            .toHaveTextContent('12')
        fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
        expect(within(screen.getAllByRole('row')[1])
            .getAllByRole('cell')[0])
            .toHaveTextContent('2')
        fireEvent.click(screen.getByRole('button', { name: 'Rank' }))
        expect(screen.getAllByRole('row')[1])
            .toHaveTextContent('coder11')
        expect(screen.getByText('1 - 10 of 12 items'))
            .toBeInTheDocument()
    })

    it.each([
        ['ACTIVE', [{ placement: 1, userId: '42' }], 'Development'],
        ['COMPLETED', [], 'Development'],
        ['COMPLETED', [{ placement: 1, userId: '42' }], 'Design'],
    ])('does not release development results for %s with winners %j on %s', (status, winners, track) => {
        mockProfile = { handle: 'viewer', userId: 123 }
        mockChallenge = { ...mockChallenge, status, track, winners }
        mockSubmissions = [{ finalScore: 100, id: 'submission', submitterHandle: 'coder' }]
        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))
        for (const label of ['Rank', 'Initial Score', 'Final Score']) {
            expect(screen.queryByRole('columnheader', { name: label })).not.toBeInTheDocument()
            expect(screen.queryByRole('option', { name: label })).not.toBeInTheDocument()
        }
    })

    it('matches the Design Registrants columns and the QA submission score columns', () => {
        mockProfile = { handle: 'viewer', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockChallenge = { ...mockChallenge, track: 'Design' }
        mockRegistrants = [{
            created: '2026-06-03T09:30:00.000Z',
            id: 'resource-42',
            memberHandle: 'designer',
            memberId: 42,
            rating: 1800,
        }]

        const rendered: ReturnType<typeof render> = render(
            <MemoryRouter initialEntries={['/opportunities/challenge/challenge-id']}>
                <Routes>
                    <Route path='/opportunities/challenge/:challengeId' element={<ChallengeDetailsPage />} />
                </Routes>
            </MemoryRouter>,
        )
        fireEvent.click(screen.getByRole('tab', { name: /^Registrants/ }))
        expect(screen.getByRole('columnheader', { name: 'Handle' }))
            .toBeInTheDocument()
        expect(screen.getByRole('columnheader', { name: 'Registration Date' }))
            .toBeInTheDocument()
        expect(screen.getByRole('columnheader', { name: 'Rating' }))
            .toBeInTheDocument()
        expect(screen.getByRole('columnheader', { name: 'Country' }))
            .toBeInTheDocument()

        rendered.unmount()
        mockChallenge = {
            ...mockChallenge,
            status: 'COMPLETED',
            track: 'Quality Assurance',
        }
        mockSubmissions = [{
            finalScore: 91,
            id: 'submission-qa',
            provisionalScore: 88.5,
            submitterHandle: 'tester',
        }]
        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))

        const headers = ['Handle', 'Rating', 'Submission Date', 'Initial Score', 'Final Score', 'Action']
        headers.forEach(header => expect(screen.getByRole('columnheader', { name: header }))
            .toBeInTheDocument())
        expect(screen.getByRole('cell', { name: '88.5' }))
            .toBeInTheDocument()
        expect(screen.getByRole('cell', { name: '91' }))
            .toBeInTheDocument()
    })

    it('uses batched member photos and ratings in registrant and submission rows', () => {
        mockProfile = { handle: 'viewer', userId: 123 }
        mockRegistration = { id: 'resource-id' }
        mockMemberProfiles = [{
            handle: 'enriched',
            maxRating: 1800,
            photoURL: 'https://images.example/enriched.png',
            userId: '42',
        }]
        mockRegistrants = [{
            id: 'resource-42',
            memberHandle: 'fallback',
            memberId: 42,
            rating: 900,
        }]
        mockSubmissions = [{
            id: 'submission-42',
            memberId: '42',
            submitterHandle: 'fallback',
            submitterMaxRating: 900,
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: /^Registrants/ }))

        expect(screen.getByRole('link', { name: 'enriched' }))
            .toHaveAttribute('href', 'https://profiles.topcoder-dev.com/enriched')
        expect(screen.getByRole('cell', { name: '1800' }))
            .toHaveClass('ratingYellow')
        expect(document.querySelector('img[src="https://images.example/enriched.png"]'))
            .toBeInTheDocument()

        fireEvent.click(screen.getByRole('tab', { name: /^Submissions/ }))

        expect(screen.getByRole('cell', { name: '1800' }))
            .toHaveClass('ratingYellow')
        expect(screen.getByRole('link', { name: 'enriched' }))
            .toBeInTheDocument()
    })

    it.each([
        {
            copy: 'No winners were selected for this challenge.',
            status: 'CANCELLED_CLIENT_REQUEST',
            title: 'This challenge was cancelled',
        },
        {
            copy: 'Winners will be shown after the challenge runs and judging is complete.',
            status: 'DRAFT',
            title: 'This challenge is still in draft',
        },
    ])('describes an empty $status Winners tab without calling it ongoing', ({
        copy,
        status,
        title,
    }: { copy: string; status: string; title: string }) => {
        mockChallenge = { ...mockChallenge, status }

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'Winners' }))

        expect(screen.getByText(title))
            .toBeInTheDocument()
        expect(screen.getByText(copy))
            .toBeInTheDocument()
        expect(screen.queryByText('The challenge is still ongoing'))
            .not.toBeInTheDocument()
    })

    it('renders every winner with profiles, stats, full-precision scores, and prizes', () => {
        mockProfile = { handle: 'fourth', userId: 4 }
        mockChallenge = {
            ...mockChallenge,
            prizeSets: [{
                prizes: [
                    { type: 'USD', value: 400 },
                    { type: 'USD', value: 200 },
                    { type: 'USD', value: 100 },
                    { type: 'USD', value: 50 },
                ],
                type: 'PLACEMENT',
            }],
            status: 'COMPLETED',
            winners: [
                { handle: 'second-fallback', placement: 2, userId: '2' },
                { handle: 'first-fallback', placement: 1, userId: '1' },
                { handle: 'fourth-fallback', placement: 4, userId: '4' },
                { handle: 'third-fallback', placement: 3, userId: '3' },
            ],
        }
        mockMemberProfiles = [
            {
                handle: 'first',
                maxRating: 1600,
                photoURL: 'https://images.example/first.png',
                userId: '1',
            },
            { handle: 'second', maxRating: 1500, userId: '2' },
            { handle: 'third', maxRating: 1400, userId: '3' },
            { handle: 'fourth', maxRating: 1300, userId: '4' },
        ]
        mockWinnerStats = [
            { handle: 'first', stats: { DEVELOP: { wins: 7 }, wins: 9 } },
            { handle: 'second', stats: { DEVELOP: { wins: 6 }, wins: 8 } },
            { handle: 'third', stats: { DEVELOP: { wins: 5 }, wins: 7 } },
            { handle: 'fourth', stats: { DEVELOP: { wins: 4 }, wins: 6 } },
        ]
        mockProjectResults = [
            { finalScore: 99.797812, placement: 1, userId: '1' },
            { finalScore: 99.313994, placement: 2, userId: '2' },
            { finalScore: 99.088381, placement: 4, userId: '4' },
        ]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'Winners' }))

        const cards = screen.getAllByRole('article')
        expect(cards.map(card => within(card)
            .getByText(/Place$/).textContent))
            .toEqual(['1st Place', '2nd Place', '3rd Place'])
        expect(cards[0])
            .toHaveTextContent('with a final score of 99.797812')
        expect(cards[1])
            .toHaveTextContent('with a final score of 99.313994')
        expect(cards[0])
            .toHaveTextContent('$400')
        expect(cards[0])
            .toHaveTextContent('7 development wins')
        expect(within(cards[0])
            .getByText('1600 rating'))
            .toHaveClass('ratingYellow')
        expect(within(cards[0])
            .getByRole('link', { name: 'first' }))
            .toHaveAttribute('href', 'https://profiles.topcoder-dev.com/first')
        expect(cards[0].querySelector('img[src="https://images.example/first.png"]'))
            .toBeInTheDocument()

        const remainingWinners = screen.getByRole('table', { name: 'Remaining winners' })
        expect(within(remainingWinners)
            .getByRole('columnheader', { name: 'Development Wins' }))
            .toBeInTheDocument()
        expect(within(remainingWinners)
            .getByRole('columnheader', { name: 'Rating' }))
            .toBeInTheDocument()
        expect(within(remainingWinners)
            .queryByRole('columnheader', { name: 'Prize' }))
            .not.toBeInTheDocument()
        const fourthRow = within(remainingWinners)
            .getByRole('row', { name: /^4th fourth You/ })
        expect(fourthRow)
            .toHaveTextContent('4th')
        expect(within(fourthRow as HTMLElement)
            .getAllByRole('cell'))
            .toHaveLength(5)
        expect(fourthRow)
            .toHaveTextContent('4')
        expect(within(fourthRow)
            .getByRole('cell', { name: '1300' }))
            .toHaveClass('ratingBlue')
        expect(fourthRow)
            .toHaveTextContent('99.088381')
        expect(within(fourthRow as HTMLElement)
            .getByText('You'))
            .toBeInTheDocument()
    })

    it('uses an exact-member final summation when a Marathon project result contains zero', () => {
        mockProfile = { handle: 'viewer', userId: 123 }
        mockChallenge = {
            ...mockChallenge,
            phases: [{
                isOpen: false,
                name: 'Review',
                scheduledStartDate: '2026-06-04T09:30:00.000Z',
            }],
            status: 'COMPLETED',
            type: 'Marathon Match',
            winners: [{ handle: 'winner', placement: 1, userId: '42' }],
        }
        mockProjectResults = [{ finalScore: 0, placement: 1, userId: '42' }]
        mockReviewSummations = [{
            aggregateScore: 100,
            isFinal: true,
            submitterId: '42',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'Winners' }))

        expect(screen.getByRole('article'))
            .toHaveTextContent('with a final score of 100')
        expect(screen.getByRole('article'))
            .not.toHaveTextContent('with a final score of 0')
    })

    it('shows a completed Design winner score from its final review summation', () => {
        mockProfile = { handle: 'viewer', userId: 123 }
        mockChallenge = {
            ...mockChallenge,
            status: 'COMPLETED',
            track: 'Design',
            type: 'Challenge',
            winners: [{ handle: 'winner', placement: 1, userId: '42' }],
        }
        mockProjectResults = []
        mockReviewSummations = [{
            aggregateScore: 99.75,
            isFinal: true,
            submitterId: '42',
        }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'Winners' }))

        expect(screen.getByRole('article'))
            .toHaveTextContent('with a final score of 99.75')
    })

    it('shows zero final scores on every podium card when completed results have no score', () => {
        mockProfile = { handle: 'viewer', userId: 123 }
        mockChallenge = {
            ...mockChallenge,
            status: 'COMPLETED',
            winners: [
                { handle: 'first', placement: 1, userId: '1' },
                { handle: 'second', placement: 2, userId: '2' },
                { handle: 'third', placement: 3, userId: '3' },
            ],
        }
        mockProjectResults = [
            { finalScore: 0, placement: 1, userId: '1' },
            { finalScore: 0, placement: 2, userId: '2' },
        ]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'Winners' }))

        screen.getAllByRole('article')
            .forEach(card => expect(card)
                .toHaveTextContent('with a final score of 0'))
    })

    it('toggles the remaining Marathon winners by final score', () => {
        mockProfile = { handle: 'viewer', userId: 123 }
        mockChallenge = {
            ...mockChallenge,
            phases: [],
            status: 'COMPLETED',
            type: 'Marathon Match',
            winners: Array.from({ length: 6 }, (_value, index) => ({
                handle: `winner-${index + 1}`,
                placement: index + 1,
                userId: String(index + 1),
            })),
        }
        mockProjectResults = [
            { finalScore: 99.797812, placement: 1, userId: '1' },
            { finalScore: 90, placement: 2, userId: '2' },
            { finalScore: 80, placement: 3, userId: '3' },
            { finalScore: 10, placement: 4, userId: '4' },
            { finalScore: 70.123456789, placement: 5, userId: '5' },
            { finalScore: 70.123456788, placement: 6, userId: '6' },
        ]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'Winners' }))

        expect(screen.getAllByRole('article')[0])
            .toHaveTextContent('with a final score of 99.797812')
        expect(screen.getAllByRole('article')[0].querySelector('.winnerScoreStacked strong'))
            .toHaveTextContent('99.797812')
        expect(screen.getAllByRole('article')
            .slice(0, 3)
            .every(card => !card.querySelector('.winnerPrize')))
            .toBe(true)
        const table = screen.getByRole('table', { name: 'Remaining winners' })
        expect(within(table)
            .getByRole('cell', { name: '70.123456789' }))
            .toBeInTheDocument()
        expect(within(table)
            .getByRole('cell', { name: '70.123456788' }))
            .toBeInTheDocument()
        const scoreHeader = within(table)
            .getByRole('columnheader', { name: 'Final Score' })
        const places = (): string[] => within(table)
            .getAllByRole('row')
            .slice(1)
            .map(row => within(row)
                .getAllByRole('cell')[0].textContent ?? '')

        expect(scoreHeader)
            .toHaveAttribute('aria-sort', 'descending')
        expect(places())
            .toEqual(['5th', '6th', '4th'])

        fireEvent.click(within(scoreHeader)
            .getByRole('button', { name: 'Final Score' }))

        expect(scoreHeader)
            .toHaveAttribute('aria-sort', 'ascending')
        expect(places())
            .toEqual(['4th', '6th', '5th'])
    })

    it.each([2, 3])('shows each member’s colored rating on a %i-winner Marathon Match podium', count => {
        const members = [
            { color: 'ratingGreen', handle: 'first', maxRating: 1100, userId: '1' },
            { color: 'ratingYellow', handle: 'second', maxRating: 1600, userId: '2' },
            { color: 'ratingBlue', handle: 'third', maxRating: 1400, userId: '3' },
        ].slice(0, count)
        mockChallenge = {
            ...mockChallenge,
            status: 'COMPLETED',
            track: 'Data Science',
            type: 'Marathon Match',
            winners: members.map((member, index) => ({
                handle: member.handle,
                placement: index + 1,
                userId: member.userId,
            })),
        }
        mockMemberProfiles = members

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'Winners' }))

        const cards = screen.getAllByRole('article')
        expect(cards)
            .toHaveLength(count)
        members.forEach((member, index) => {
            expect(within(cards[index])
                .getByText(`${member.maxRating} rating`))
                .toHaveClass(member.color)
        })
        expect(screen.queryByRole('table', { name: 'Remaining winners' }))
            .not.toBeInTheDocument()
    })

    it('shows ratings and QA win labels in a two-winner Quality Assurance podium', () => {
        mockChallenge = {
            ...mockChallenge,
            track: 'Quality Assurance',
            winners: [
                { handle: 'first', placement: 1, userId: '1' },
                { handle: 'second', placement: 2, userId: '2' },
            ],
        }
        mockMemberProfiles = [
            { handle: 'first', maxRating: 1600, userId: '1' },
            { handle: 'second', maxRating: 1500, userId: '2' },
        ]
        mockWinnerStats = [
            { handle: 'first', stats: { QA: { wins: 17 } } },
            { handle: 'second', stats: { QA: { wins: 8 } } },
        ]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'Winners' }))

        const cards = screen.getAllByRole('article')
        expect(cards)
            .toHaveLength(2)
        expect(cards[0])
            .toHaveTextContent('17 QA wins')
        expect(cards[0])
            .toHaveTextContent('1600 rating')
        expect(cards[1])
            .toHaveTextContent('1500 rating')
        expect(cards[0])
            .not.toHaveTextContent('Quality Assurance wins')
    })

    it('shows the rating in the exact one-winner podium state', () => {
        mockChallenge = {
            ...mockChallenge,
            winners: [{ handle: 'first', placement: 1, userId: '1' }],
        }
        mockMemberProfiles = [{ handle: 'first', maxRating: 1600, userId: '1' }]
        mockWinnerStats = [{ handle: 'first', stats: { DEVELOP: { wins: 7 } } }]

        renderPage()
        fireEvent.click(screen.getByRole('tab', { name: 'Winners' }))

        expect(screen.getByRole('article'))
            .toHaveTextContent('1600 rating')
    })
})
