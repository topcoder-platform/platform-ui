/* eslint-disable no-use-before-define, react/jsx-no-bind */
import {
    FC,
    Fragment,
    KeyboardEvent,
    ReactNode,
    SyntheticEvent,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react'
import {
    Link,
    useLocation,
    useNavigate,
    useParams,
} from 'react-router-dom'
import { toast } from 'react-toastify'
import countries from 'i18n-iso-countries'
import english from 'i18n-iso-countries/langs/en.json'
import useSWR, { SWRResponse } from 'swr'

import {
    authUrlLogin,
    getMemberStatsAsync,
    ProfileContextData,
    recordAnalyticsEvent,
    useProfileContext,
    UserStats,
} from '~/libs/core'
import { ConfirmModal, IconOutline, LoadingSpinner, Tooltip } from '~/libs/ui'

import {
    ChallengeDescription,
    ChallengeDetailHeader,
    ChallengeForum,
    ChallengeSidebar,
    ChallengeSubmissionUpload,
    ChallengeTermsModal,
    ChallengeTocItem,
    extractTableOfContents,
    isHtmlDescriptionFormat,
    MarathonDashboard,
    OpportunityPagination,
    OpportunityTabLoading,
    ReportIssueModal,
    SubmissionArtifactsModal,
    SubmissionHistoryModal,
} from '../components'
import { MemberAvatar } from '../components/MemberAvatar'
import { SubmissionAiReviewDetails } from '../components/SubmissionAiReviewDetails'
import {
    challengeCatalogKey,
    ChallengePlacementPrize,
    challengePlacementPrizes,
    challengeSubmissionIsOpen,
} from '../components/challenge-card.utils'
import {
    ChallengeAiReviewConfig,
    ChallengeOpportunity,
    ChallengeProjectResult,
    ChallengeResource,
    ChallengeReviewSummation,
    ChallengeSubmission,
    ChallengeTerm,
    ForumTopicCollection,
    MemberProfileSummary,
    OpportunityPage,
} from '../models'
import {
    deleteChallengeSubmission,
    getAllChallengeSubmissions,
    getAllChallengeSubmitters,
    getChallengeAiReviewConfig,
    getChallengeForumTopics,
    getChallengeMemberResource,
    getChallengeOpportunity,
    getChallengeProjectResults,
    getChallengeRegistration,
    getChallengeReviewSummations,
    getChallengeSubmissionDownloadUrl,
    getChallengeSubmissionPreviews,
    getChallengeSubmissions,
    getChallengeSubmitters,
    getChallengeWinnerSubmissions,
    getMemberProfilesByUserIds,
    registerForChallenge,
    unregisterFromChallenge,
} from '../services'
import {
    attachMarathonReviewSummations,
    challengeReviewAppUrl,
    challengeTrackLabel,
    challengeTrackWins,
    formatMarathonFinalScore,
    formatMarathonScore,
    isMarathonMatchChallenge,
    isTaskChallenge,
    isTopgearChallenge,
    marathonDashboardIsEnabled,
    marathonLeaderboardIsPublic,
    marathonSubmissionRanks,
    marathonSubmissionScores,
    marathonSubmissionTestProgress,
    memberProfileUrl,
    shouldShowFinalSubmissionScores,
    winnerFinalScore,
} from '../utils'
import {
    ChallengeDetailTab,
    challengeDetailTabFromSearch,
    challengeForumLinkTargetFromSearch,
    FORUM_POST_QUERY_PARAM,
    FORUM_TOPIC_QUERY_PARAM,
} from '../utils/challenge-detail-route.utils'
import { formatOpportunityDateTime } from '../utils/opportunity-date.utils'
import { isMarathonForumArchive } from '../utils/marathon-forum-archives'
import { ReactComponent as EmptyInfoIcon } from '../assets/empty-info.svg'
import { ReactComponent as SortIcon } from '../assets/sort.svg'
import { ReactComponent as DeleteIcon } from '../assets/submission-delete.svg'
import medal1 from '../assets/winner-card-medal-1.svg'
import medal2 from '../assets/winner-card-medal-2.svg'
import medal3 from '../assets/winner-card-medal-3.svg'
import resetIcon from '../assets/reset.svg'
import submissionArtifactsIcon from '../assets/submission-artifacts.svg'
import submissionHistoryIcon from '../assets/submission-history.svg'
import winnerThanksIcon from '../assets/winner-thanks.svg'

import styles from './ChallengeDetailsPage.module.scss'

type ChallengeTab = ChallengeDetailTab

const STALE_REGISTRATION_MESSAGE
    = 'Your registration is no longer active. Register again before submitting.'
const ACTIVE_SUBMISSIONS_REFRESH_INTERVAL_MS = 30_000
const ACTIVE_SUBMISSIONS_ERROR_RETRY_INTERVAL_MS = 10_000
const ACTIVE_SUBMISSIONS_ERROR_RETRY_COUNT = 2

/**
 * Determines whether a Design submission can still be removed while the
 * phase that produced that submission is open.
 *
 * @param challenge challenge with expanded or compact current-phase data.
 * @param submission authored submission whose phase ownership is checked.
 * @returns true only when the submission type matches the active authored phase.
 * @throws Does not throw.
 */
export function challengeAllowsDesignSubmissionDeletion(
    challenge: ChallengeOpportunity,
    submission: ChallengeSubmission,
): boolean {
    const openPhaseKeys = [
        ...(challenge.phases ?? [])
            .filter(phase => phase.isOpen === true)
            .map(phase => challengeCatalogKey(phase.name)),
        ...(challenge.currentPhaseNames ?? []).map(challengeCatalogKey),
    ]
    const submissionTypeKey = challengeCatalogKey(submission.type)
    const requiredPhaseKey = submissionTypeKey === 'checkpointsubmission'
        ? 'checkpointsubmission'
        : submissionTypeKey === 'contestsubmission'
            ? 'submission'
            : undefined

    return !!requiredPhaseKey && openPhaseKeys.includes(requiredPhaseKey)
}

type SubmissionSortField = 'handle' | 'rating' | 'submittedDate' | 'provisionalScore' | 'finalScore'
    | 'provisionalRank' | 'finalRank'

interface SortableColumnHeaderProps {
    label: string
    onToggle: () => void
    order: 'asc' | 'desc'
}

interface ActiveSortableColumnHeaderProps extends SortableColumnHeaderProps {
    active?: boolean
}

/**
 * Renders a sortable header, showing an arrow only for the active column.
 * Shared by the Opportunities challenge detail tables.
 * @param props label, active state, direction, and sorting callback.
 * @returns keyboard-accessible header with its current aria-sort state.
 * @throws Does not throw.
 */
const SortableColumnHeader: FC<ActiveSortableColumnHeaderProps> = props => (
    <th
        aria-label={props.label}
        aria-sort={props.active === false ? 'none' : props.order === 'asc' ? 'ascending' : 'descending'}
    >
        <button
            aria-label={props.label}
            className={styles.sortedHeader}
            onClick={props.onToggle}
            title={`Sort ${props.label.toLowerCase()} ${props.order === 'asc' ? 'descending' : 'ascending'}`}
            type='button'
        >
            <span aria-hidden='true'>{props.label}</span>
            {props.active !== false && (
                <IconOutline.ChevronDownIcon
                    aria-hidden='true'
                    className={props.order === 'asc' ? styles.sortAscending : undefined}
                />
            )}
        </button>
    </th>
)

/**
 * Renders the compact sort action placed above Figma's mobile record cards.
 *
 * The table header retains the semantic column and active sort state; responsive
 * CSS hides its duplicate button when this companion action becomes visible.
 *
 * @param props sort label, active direction, and toggle callback.
 * @returns mobile-only sort button wired to the owning server-backed ordering.
 * @throws Does not throw.
 */
const MobileTableSort: FC<SortableColumnHeaderProps> = props => (
    <button
        aria-label={`Sort by ${props.label}`}
        className={styles.mobileTableSort}
        onClick={props.onToggle}
        title={`Sort ${props.label.toLowerCase()} ${props.order === 'asc' ? 'descending' : 'ascending'}`}
        type='button'
    >
        <SortIcon aria-hidden='true' />
        <strong>Sort by</strong>
        <span>{props.label}</span>
        <IconOutline.ChevronDownIcon
            aria-hidden='true'
            className={props.order === 'asc' ? styles.sortAscending : undefined}
        />
    </button>
)

/**
 * Formats a Review API submission enum as a member-facing label.
 *
 * @param value optional submission type token.
 * @returns title-cased type or the generic Submission label.
 * @throws Does not throw.
 */
function submissionTypeLabel(value?: string): string {
    if (!value) return 'Submission'
    return value.toLowerCase()
        .split('_')
        .filter(Boolean)
        .map(part => `${part.charAt(0)
            .toUpperCase()}${part.slice(1)}`)
        .join(' ')
}

/**
 * Formats the member-facing lifecycle shown in My Submissions.
 * The latest final manual review outcome supersedes an earlier AI failure;
 * challenge completion alone does not clear failures, and other explicit
 * submission statuses remain authoritative.
 *
 * @param submission Review API submission and any attached review aggregates.
 * @param challenge owning challenge lifecycle and phases.
 * @returns normalized lifecycle label or an em dash.
 * @throws Does not throw.
 */
function submissionStatusLabel(
    submission: ChallengeSubmission,
    challenge: ChallengeOpportunity,
): string {
    const value = submission.status
    if (!value) return '—'
    const status = value.trim()
        .toUpperCase()
    if (status !== 'ACTIVE' && status !== 'AI_FAILED_REVIEW') return submissionTypeLabel(value)

    const finalReview = [
        ...(submission.reviewSummation ?? []),
        ...(submission.reviewSummations ?? []),
    ].filter(summation => (
        summation.isFinal === true
        || summation.is_final === true
        || summation.type?.trim()
            .toLowerCase() === 'final'
    ))
        .map((summation, index) => ({
            index,
            summation,
            timestamp: Date.parse(
                summation.reviewedDate ?? summation.updatedAt ?? summation.createdAt ?? summation.created ?? '',
            ) || 0,
        }))
        .sort((first, second) => second.timestamp - first.timestamp || second.index - first.index)[0]?.summation

    if (status === 'AI_FAILED_REVIEW') {
        if (finalReview?.isPassing === true) return 'Completed'
        if (finalReview?.isPassing === false) return 'Failed Review'
        return submissionTypeLabel(value)
    }

    const reviewCompleted = challenge.status?.trim()
        .toUpperCase() === 'COMPLETED'
        || (challenge.phases ?? []).some(phase => (
            challengeCatalogKey(phase.name) === 'review' && !!phase.actualEndDate
        ))
        || !!finalReview

    if (reviewCompleted) return 'Completed'
    return 'In Review'
}

interface TabConfig {
    count?: number
    id: ChallengeTab
    label: string
    /** Marks the tab's count badge with the unread dot. */
    unread?: boolean
}

/**
 * Reads a challenge catalog name from legacy or expanded v6 shapes.
 *
 * @param value string or expanded catalog record.
 * @returns catalog name, or an empty string.
 * @throws Does not throw.
 */
function catalogName(value: string | { name?: string } | undefined): string {
    return typeof value === 'string' ? value : value?.name || ''
}

/**
 * Reads a case-insensitive boolean flag from Challenge API metadata.
 *
 * @param challenge challenge containing arbitrary string-like metadata values.
 * @param name metadata name to resolve.
 * @returns true only when the matching metadata value serializes to `true`.
 * @throws Does not throw.
 */
function challengeMetadataFlag(challenge: ChallengeOpportunity, name: string): boolean {
    const normalizedName = name.trim()
        .toLowerCase()
    return challenge.metadata?.some(item => item.name.trim()
        .toLowerCase() === normalizedName
        && String(item.value)
            .trim()
            .toLowerCase() === 'true') ?? false
}

/**
 * Formats an API timestamp used in submission and phase tables.
 *
 * @param value optional ISO timestamp.
 * @returns localized date and time such as `17 Sep 2026, 14:39`, or an em dash.
 * @throws Does not throw.
 */
function formatTimestamp(value?: string): string {
    return formatOpportunityDateTime(value, '—')
}

/**
 * Renders the replacement challenge details route with lazy tab data, Markdown
 * table of contents, Review App rail, registration terms, Task-aware member
 * workflows, registration-gated review style, positive tab counts, and Support reporting.
 *
 * @returns challenge detail page for `/opportunities/challenge/:challengeId`.
 * @throws Does not throw; request failures render in-page recovery states.
 */
export const ChallengeDetailsPage: FC = () => {
    const routeParams: Readonly<{ challengeId?: string }> = useParams<{ challengeId: string }>()
    const challengeId = routeParams.challengeId ?? ''
    const location = useLocation()
    const navigate = useNavigate()
    const {
        initialized: profileInitialized,
        profile,
    }: ProfileContextData = useProfileContext()
    const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search])
    const [termsOpen, setTermsOpen] = useState(false)
    const [termsMode, setTermsMode] = useState<'register' | 'view'>('view')
    const [issueOpen, setIssueOpen] = useState(false)
    const [registrationBusy, setRegistrationBusy] = useState(false)
    const [registrantsRevision, setRegistrantsRevision] = useState(0)
    const [submissionFlowOpen, setSubmissionFlowOpen] = useState(false)
    const [submissionScrollRequest, setSubmissionScrollRequest] = useState(0)
    const submissionPanelRef = useRef<HTMLElement>(null)
    const [submissionUploadBusy, setSubmissionUploadBusy] = useState(false)
    const [unregisterConfirmOpen, setUnregisterConfirmOpen] = useState(false)
    const [visibleTerms, setVisibleTerms] = useState<ChallengeTerm[]>([])
    const memberId = profile?.userId === undefined ? undefined : String(profile.userId)
    const challengeResponse: SWRResponse<ChallengeOpportunity, Error & { status?: number }> = useSWR(
        challengeId && profileInitialized ? ['opportunities:challenge', challengeId, memberId] : undefined,
        () => getChallengeOpportunity(challengeId),
        { revalidateOnFocus: false },
    )
    const groupAccessDenied = challengeResponse.error?.status === 403
        && /access to this group/i.test(challengeResponse.error.message)
    const loginRequired = profileInitialized && !profile
        && (!!challengeResponse.data?.groups?.length || groupAccessDenied)
    const challenge = loginRequired ? undefined : challengeResponse.data

    useEffect(() => {
        if (loginRequired) window.location.replace(authUrlLogin(window.location.href))
    }, [loginRequired])

    const taskChallenge = isTaskChallenge(challenge)
    const developmentChallenge = challenge
        ? challengeCatalogKey(challenge.track) === 'development'
        : false
    const registrationResponse: SWRResponse<ChallengeResource | undefined, Error> = useSWR(
        challengeId && challenge && memberId && !taskChallenge
            ? ['opportunities:registration', challengeId, memberId]
            : undefined,
        () => getChallengeRegistration(challengeId, memberId as string),
        { revalidateOnFocus: false },
    )
    const memberResourceResponse: SWRResponse<ChallengeResource | undefined, Error> = useSWR(
        challengeId && challenge && memberId && !taskChallenge
            ? ['opportunities:challenge-member-resource', challengeId, memberId]
            : undefined,
        () => getChallengeMemberResource(challengeId, memberId as string),
        { revalidateOnFocus: false, shouldRetryOnError: false },
    )
    const registration = registrationResponse.data
    const isAdministrator = profile?.roles?.some(role => role.trim()
        .toLowerCase() === 'administrator') ?? false
    const isChallengeCopilot = memberResourceResponse.data?.roleName?.trim()
        .toLowerCase()
        .includes('copilot') ?? false
    const isRegistered = !taskChallenge && !!registration
    const showReviewStyle = profileInitialized && !!memberId && isRegistered
    const aiReviewConfigResponse: SWRResponse<ChallengeAiReviewConfig | undefined, Error> = useSWR(
        showReviewStyle && challenge && developmentChallenge && !isMarathonMatchChallenge(challenge)
            ? ['opportunities:challenge-review-style', challengeId, memberId, registration?.id]
            : undefined,
        () => getChallengeAiReviewConfig(challengeId),
        { revalidateOnFocus: false, shouldRetryOnError: false },
    )
    const hasMemberTabAccess = !taskChallenge && (isRegistered || isAdministrator)
    const hasArchiveAccess = !!memberId && isMarathonForumArchive(challengeId)
        && challenge?.status?.toUpperCase() === 'COMPLETED'
    const hasForumAccess = !taskChallenge && (hasArchiveAccess || hasMemberTabAccess || !!memberResourceResponse.data)
    const mySubmissionCountResponse: SWRResponse<number, Error> = useSWR(
        challengeId && memberId && isRegistered
            ? ['opportunities:my-submission-count', challengeId, memberId]
            : undefined,
        async () => (await getChallengeSubmissions(
            challengeId,
            1,
            1,
            memberId,
            false,
        )).total,
        { revalidateOnFocus: false },
    )
    const forumResponse: SWRResponse<ForumTopicCollection, Error> = useSWR(
        hasForumAccess && challengeId ? ['opportunities:forum-topics', challengeId] : undefined,
        () => getChallengeForumTopics(challengeId),
        { revalidateOnFocus: false, shouldRetryOnError: false },
    )
    const forumTopicCount = forumResponse.data?.sourceTotalCount ?? challenge?.numOfPosts
    // Surfaced on the Forum tab so unread topics are visible without opening the tab.
    const forumHasUnread = (forumResponse.data?.data ?? []).some(topic => topic.unread)

    useEffect(() => {
        setIssueOpen(false)
        setRegistrationBusy(false)
        setSubmissionFlowOpen(false)
        setSubmissionScrollRequest(0)
        setSubmissionUploadBusy(false)
        setTermsMode('view')
        setTermsOpen(false)
        setUnregisterConfirmOpen(false)
        setVisibleTerms([])
        window.scrollTo({ left: 0, top: 0 })
    }, [challengeId])

    const tabs = useMemo<TabConfig[]>(() => {
        const designChallenge = catalogName(challenge?.track)
            .toLowerCase() === 'design'
        // Marathon Match scores are public while the challenge runs, so the
        // leaderboard and Dashboard stay listed for signed out visitors.
        const publicMarathonLeaderboard = !!challenge && marathonLeaderboardIsPublic(challenge)
        return [
            { id: 'requirements', label: 'Requirements' },
            { count: challenge?.numOfRegistrants, id: 'registrants', label: 'Registrants' },
            ...(!taskChallenge && (memberId || designChallenge || publicMarathonLeaderboard)
                ? [{
                    count: challenge?.totalSubmissions,
                    id: 'submissions' as ChallengeTab,
                    label: 'Submissions',
                }]
                : []),
            ...(isRegistered ? [{
                count: mySubmissionCountResponse.data,
                id: 'mine' as ChallengeTab,
                label: 'My Submissions',
            }] : []),
            ...(challenge && marathonDashboardIsEnabled(challenge)
                ? [{ id: 'dashboard' as ChallengeTab, label: 'Dashboard' }]
                : []),
            ...(hasForumAccess
                ? [{
                    count: forumTopicCount,
                    id: 'forum' as ChallengeTab,
                    label: 'Forum',
                    unread: forumHasUnread,
                }]
                : []),
            { id: 'winners', label: 'Winners' },
        ]
    }, [
        challenge,
        forumHasUnread,
        forumTopicCount,
        hasForumAccess,
        isRegistered,
        memberId,
        mySubmissionCountResponse.data,
        taskChallenge,
    ])
    const requestedTab = challengeDetailTabFromSearch(searchParams)
    const requestedTabIsVisible = !!requestedTab && tabs.some(tab => tab.id === requestedTab)
    const activeTab: ChallengeTab = requestedTabIsVisible && requestedTab
        ? requestedTab
        : 'requirements'
    const registrationAccessIsLoading = !!memberId
        && registrationResponse.isValidating
        && registrationResponse.data === undefined
        && !registrationResponse.error
    const memberResourceAccessIsLoading = !!memberId
        && memberResourceResponse.isValidating
        && memberResourceResponse.data === undefined
        && !memberResourceResponse.error
    const tabAccessIsLoading = !profileInitialized
        || registrationAccessIsLoading
        || memberResourceAccessIsLoading

    useEffect(() => {
        if (!submissionScrollRequest || !submissionFlowOpen || activeTab !== 'mine') return

        submissionPanelRef.current?.scrollIntoView?.({
            behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
            block: 'start',
        })
    }, [activeTab, submissionFlowOpen, submissionScrollRequest])

    useEffect(() => {
        if (!challenge || !searchParams.has('tab') || tabAccessIsLoading || requestedTabIsVisible) return

        const nextSearchParams = new URLSearchParams(searchParams)
        nextSearchParams.delete('tab')
        const nextSearch = nextSearchParams.toString()
        navigate({
            hash: location.hash,
            pathname: location.pathname,
            search: nextSearch ? `?${nextSearch}` : '',
        }, { replace: true })
    }, [
        challenge,
        location.hash,
        location.pathname,
        navigate,
        requestedTabIsVisible,
        searchParams,
        tabAccessIsLoading,
    ])

    /**
     * Selects a challenge tab in the URL and closes the transient submission form.
     * Existing query parameters and the current hash are retained, except that the
     * forum topic and post parameters are dropped when leaving the Forum tab.
     * Replacing the current history entry matches the legacy challenge-listing tab behavior.
     *
     * @param tab destination tab identifier.
     * @returns void after updating the visible panel.
     * @throws Does not throw.
     */
    const selectTab = (tab: ChallengeTab): void => {
        if (submissionUploadBusy) return
        setSubmissionFlowOpen(false)
        const nextSearchParams = new URLSearchParams(searchParams)
        if (tab === 'requirements') nextSearchParams.delete('tab')
        else nextSearchParams.set('tab', tab)
        if (tab !== 'forum') {
            nextSearchParams.delete(FORUM_TOPIC_QUERY_PARAM)
            nextSearchParams.delete(FORUM_POST_QUERY_PARAM)
        }

        const nextSearch = nextSearchParams.toString()
        navigate({
            hash: location.hash,
            pathname: location.pathname,
            search: nextSearch ? `?${nextSearch}` : '',
        }, { replace: true })
    }

    /**
     * Refreshes the authenticated member's Submitter resource before an upload can start.
     *
     * @returns true when registration still exists; false after restoring an actionable page state.
     * @throws Does not throw; Resource API failures are reported to the member.
     */
    const validateSubmissionRegistration = async (): Promise<boolean> => {
        if (!memberId) return false
        setRegistrationBusy(true)
        try {
            const currentRegistration = await registrationResponse.mutate()
            if (currentRegistration) return true
            selectTab('requirements')
            setSubmissionFlowOpen(false)
            toast.error(STALE_REGISTRATION_MESSAGE)
            return false
        } catch (error) {
            toast.error(error instanceof Error && error.message.trim()
                ? error.message
                : 'Unable to verify your challenge registration. Please try again.')
            return false
        } finally {
            setRegistrationBusy(false)
        }
    }

    /**
     * Opens the Figma submission flow under the member's revalidated My Submissions tab
     * only while the challenge accepts submissions, then scrolls the rendered upload
     * panel into view. Repeated clicks also return to the open upload panel.
     *
     * @returns promise settled after selecting the tab, restoring registration state,
     * or redirecting an anonymous member to sign in.
     * @throws Does not throw.
     */
    const startSubmission = async (): Promise<void> => {
        if (!challenge || !challengeSubmissionIsOpen(challenge)) return
        if (!memberId) {
            window.location.assign(authUrlLogin(window.location.href))
            return
        }

        if (!await validateSubmissionRegistration()) return
        selectTab('mine')
        setSubmissionFlowOpen(true)
        setSubmissionScrollRequest(request => request + 1)
    }

    /**
     * Returns from the upload workflow to the member's refreshed submission table.
     *
     * @returns void after restoring the default My Submissions panel.
     * @throws Does not throw.
     */
    const closeSubmission = (): void => {
        if (submissionUploadBusy) return
        selectTab('mine')
        setSubmissionFlowOpen(false)
    }

    /**
     * Opens Requirements from the upload form's track-specific guidance card.
     *
     * @returns void after selecting the Requirements panel.
     * @throws Does not throw.
     */
    const showSubmissionRequirements = (): void => selectTab('requirements')

    /** Opens authentication or the terms confirmation before registration. */
    const startRegistration = (): void => {
        if (!profile) {
            window.location.assign(authUrlLogin(window.location.href))
            return
        }

        setVisibleTerms(challenge?.terms ?? [])
        setTermsMode('register')
        setTermsOpen(true)
    }

    /**
     * Opens passive term review for the selected authored term.
     *
     * @param term optional right-rail term; absence reviews every challenge term.
     * @returns void.
     * @throws Does not throw.
     */
    const showTerms = (term?: ChallengeTerm): void => {
        setVisibleTerms(term ? [term] : challenge?.terms ?? [])
        setTermsMode('view')
        setTermsOpen(true)
    }

    /**
     * Moves focus and selection between the challenge's semantic tabs.
     *
     * @param event keyboard event from the currently focused tab.
     * @param index index of the currently focused tab in the visible tab list.
     * @returns void after handling Arrow, Home, or End navigation; unrelated keys are ignored.
     * @throws Does not throw.
     */
    const navigateTabs = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
        const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End']
        if (!keys.includes(event.key)) return
        event.preventDefault()
        if (submissionUploadBusy) return
        let nextIndex = index
        if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length
        if (event.key === 'Home') nextIndex = 0
        if (event.key === 'End') nextIndex = tabs.length - 1
        selectTab(tabs[nextIndex].id)
        const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
        buttons?.[nextIndex]?.focus()
    }

    /**
     * Closes the completed prerequisite flow and creates the Submitter resource.
     *
     * @returns promise settled after registration caches and user feedback are updated.
     * @throws Does not throw; registration errors are shown as toasts.
     */
    const completeRegistration = async (): Promise<void> => {
        if (!challenge || !profile) return
        setTermsOpen(false)
        setRegistrationBusy(true)
        try {
            const createdRegistration = await registerForChallenge(challenge.id, profile.handle)
            recordAnalyticsEvent('challenge_registered', {
                challenge_id: challenge.id,
                challenge_track: challengeCatalogKey(challenge.track),
                member_id: profile.userId,
            }, true)
            await Promise.all([
                registrationResponse.mutate(createdRegistration, { revalidate: false }),
                challengeResponse.mutate(currentChallenge => (currentChallenge
                    ? {
                        ...currentChallenge,
                        numOfRegistrants: (currentChallenge.numOfRegistrants ?? 0) + 1,
                    }
                    : currentChallenge), { revalidate: false }),
            ])
            setRegistrantsRevision(value => value + 1)
            toast.success('You are registered for this competition.')
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Registration failed.')
        } finally {
            setRegistrationBusy(false)
        }
    }

    /** Opens the authored unregister confirmation modal. */
    const startUnregister = (): void => {
        if (!registration || !profile) return
        setUnregisterConfirmOpen(true)
    }

    /**
     * Deletes the caller's Submitter resource after explicit confirmation.
     *
     * @returns promise settled after member and challenge caches are refreshed.
     * @throws Does not throw; unregister failures are shown as toasts.
     */
    const unregister = async (): Promise<void> => {
        if (!registration || !profile) return
        setTermsOpen(false)
        setRegistrationBusy(true)
        try {
            setUnregisterConfirmOpen(false)
            await unregisterFromChallenge(challengeId, profile.handle)
            selectTab('requirements')
            setSubmissionFlowOpen(false)
            await Promise.all([
                registrationResponse.mutate(undefined, { revalidate: false }),
                challengeResponse.mutate(currentChallenge => (currentChallenge
                    ? {
                        ...currentChallenge,
                        numOfRegistrants: Math.max(0, (currentChallenge.numOfRegistrants ?? 0) - 1),
                    }
                    : currentChallenge), { revalidate: false }),
            ])
            setRegistrantsRevision(value => value + 1)
            toast.success('You are no longer registered for this competition.')
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Unable to unregister.')
        } finally {
            setRegistrationBusy(false)
        }
    }

    /**
     * Updates challenge and member submission counters after a successful upload.
     *
     * @returns promise settled after refreshing aggregate counts and updating the member cache.
     * @throws Propagates an unexpected SWR cache mutation failure to the upload workflow.
     */
    const recordSubmittedSolution = async (): Promise<void> => {
        await Promise.all([
            challengeResponse.mutate(),
            mySubmissionCountResponse.mutate(
                current => (current ?? 0) + 1,
                { revalidate: false },
            ),
        ])
    }

    /**
     * Removes a successfully deleted submission from both page-level counters.
     *
     * @returns promise settled after updating the challenge and member SWR caches.
     * @throws Propagates an unexpected SWR cache mutation failure to the deletion workflow.
     */
    const recordDeletedSolution = async (): Promise<void> => {
        await Promise.all([
            challengeResponse.mutate(),
            mySubmissionCountResponse.mutate(
                current => Math.max(0, (current ?? 0) - 1),
                { revalidate: false },
            ),
        ])
    }

    if (!profileInitialized || loginRequired || (challengeResponse.isValidating && !challenge)) {
        return <div className={styles.loading}><LoadingSpinner /></div>
    }

    if (challengeResponse.error || !challenge) {
        return (
            <div className={styles.notFound}>
                <IconOutline.ExclamationCircleIcon />
                <h1>Competition not found</h1>
                <p>This competition is unavailable or you do not have access.</p>
                <Link to='/opportunities/competitions'>Browse competitions</Link>
            </div>
        )
    }

    return (
        <main className={styles.page}>
            <ChallengeDetailHeader
                key={challenge.id}
                busy={registrationBusy || submissionUploadBusy}
                challenge={challenge}
                hasSubmitted={isRegistered && (
                    mySubmissionCountResponse.isValidating
                    || !!mySubmissionCountResponse.error
                    || (mySubmissionCountResponse.data ?? 0) > 0
                )}
                isRegistered={isRegistered}
                onRegister={startRegistration}
                onSubmit={startSubmission}
                onUnregister={startUnregister}
                registrationError={!!memberId && !!registrationResponse.error}
                registrationLoading={!!memberId
                    && registrationResponse.isValidating
                    && registrationResponse.data === undefined
                    && !registrationResponse.error}
            />
            <nav aria-label='Challenge sections' className={styles.tabs}>
                <div role='tablist'>
                    {tabs.map((tab: TabConfig, index: number) => (
                        <button
                            aria-controls={activeTab === tab.id
                                ? `challenge-panel-${tab.id}`
                                : undefined}
                            aria-selected={activeTab === tab.id}
                            className={activeTab === tab.id ? styles.activeTab : undefined}
                            disabled={submissionUploadBusy && tab.id !== 'mine'}
                            id={`challenge-tab-${tab.id}`}
                            key={tab.id}
                            onClick={() => selectTab(tab.id)}
                            onKeyDown={event => navigateTabs(event, index)}
                            role='tab'
                            tabIndex={activeTab === tab.id ? 0 : -1}
                            type='button'
                        >
                            {tab.label}
                            {(tab.count ?? 0) > 0 && (
                                <span className={tab.unread ? styles.unreadBadge : undefined}>
                                    {tab.count}
                                </span>
                            )}
                        </button>
                    ))}
                </div>
            </nav>
            <div className={`${styles.content} ${activeTab === 'requirements' ? '' : styles.fullWidth}`}>
                <section
                    aria-labelledby={`challenge-tab-${activeTab}`}
                    className={styles.mainContent}
                    id={`challenge-panel-${activeTab}`}
                    ref={submissionPanelRef}
                    role='tabpanel'
                >
                    <ChallengeTabContent
                        activeTab={activeTab}
                        canCreateForumAnnouncements={isAdministrator || isChallengeCopilot}
                        canDeleteForumTopics={isAdministrator}
                        canManageArtifacts={isAdministrator || isChallengeCopilot}
                        challenge={challenge}
                        isRegistered={isRegistered}
                        memberId={memberId}
                        onCloseSubmission={closeSubmission}
                        onContactSupport={() => setIssueOpen(true)}
                        onDeleted={recordDeletedSolution}
                        onShowRequirements={showSubmissionRequirements}
                        onStartSubmission={startSubmission}
                        onSubmitted={recordSubmittedSolution}
                        onUploadingChange={setSubmissionUploadBusy}
                        onValidateRegistration={validateSubmissionRegistration}
                        registrantsRevision={registrantsRevision}
                        submissionFlowOpen={submissionFlowOpen}
                    />
                </section>
                {activeTab === 'requirements' && (
                    <ChallengeSidebar
                        aiReviewConfig={aiReviewConfigResponse.data}
                        challenge={challenge}
                        onContactTeam={() => setIssueOpen(true)}
                        onShowTerms={showTerms}
                        reviewStyleLoading={aiReviewConfigResponse.isValidating
                            && aiReviewConfigResponse.data === undefined
                            && !aiReviewConfigResponse.error}
                        reviewStyleUnavailable={!!aiReviewConfigResponse.error}
                        showReviewStyle={showReviewStyle}
                    />
                )}
            </div>
            <ChallengeTermsModal
                busy={registrationBusy}
                memberId={memberId}
                mode={termsMode}
                onClose={() => setTermsOpen(false)}
                onComplete={completeRegistration}
                open={termsOpen}
                terms={visibleTerms}
            />
            <ConfirmModal
                action='Unregister'
                isLoading={registrationBusy}
                isProcessing={registrationBusy}
                onClose={() => setUnregisterConfirmOpen(false)}
                onConfirm={unregister}
                open={unregisterConfirmOpen}
                title='Unregister from competition?'
            >
                <p>Are you sure you want to unregister from this competition?</p>
            </ConfirmModal>
            <ReportIssueModal
                challengeId={challenge.id}
                onClose={() => setIssueOpen(false)}
                open={issueOpen}
            />
        </main>
    )
}

interface ChallengeTabContentProps {
    activeTab: ChallengeTab
    canCreateForumAnnouncements: boolean
    canDeleteForumTopics: boolean
    challenge: ChallengeOpportunity
    canManageArtifacts: boolean
    isRegistered: boolean
    memberId?: string
    onCloseSubmission: () => void
    onContactSupport: () => void
    onDeleted: () => Promise<void>
    onShowRequirements: () => void
    onStartSubmission: () => void
    onSubmitted: () => Promise<unknown> | unknown
    onUploadingChange: (uploading: boolean) => void
    onValidateRegistration: () => Promise<boolean>
    registrantsRevision: number
    submissionFlowOpen: boolean
}

/**
 * Renders only the active challenge tab and defers its domain request until selected.
 *
 * @param props active tab, challenge detail, and optional member ID.
 * @returns selected tab content or authentication handoff.
 * @throws Does not throw.
 */
const ChallengeTabContent: FC<ChallengeTabContentProps> = props => {
    if (props.activeTab === 'requirements') return <RequirementsTab challenge={props.challenge} />
    if (props.activeTab === 'registrants') {
        return <RegistrantsTab challenge={props.challenge} revision={props.registrantsRevision} />
    }

    if (props.activeTab === 'submissions') {
        const isDesign = catalogName(props.challenge.track)
            .toLowerCase() === 'design'
        return props.memberId || isDesign || marathonLeaderboardIsPublic(props.challenge)
            ? (
                <SubmissionsTab
                    canManageArtifacts={props.canManageArtifacts}
                    challenge={props.challenge}
                    isRegistered={props.isRegistered}
                    viewerMemberId={props.memberId}
                />
            )
            : <SignInTab subject='submissions' />
    }

    if (props.activeTab === 'mine') {
        if (!props.memberId) return <SignInTab subject='your submissions' />
        if (props.submissionFlowOpen) {
            return (
                <ChallengeSubmissionUpload
                    challenge={props.challenge}
                    memberId={props.memberId}
                    onBack={props.onCloseSubmission}
                    onContactSupport={props.onContactSupport}
                    onShowRequirements={props.onShowRequirements}
                    onSubmitted={props.onSubmitted}
                    onUploadingChange={props.onUploadingChange}
                    onValidateRegistration={props.onValidateRegistration}
                />
            )
        }

        return (
            <SubmissionsTab
                canManageArtifacts={props.canManageArtifacts}
                challenge={props.challenge}
                isRegistered={props.isRegistered}
                memberId={props.memberId}
                viewerMemberId={props.memberId}
                mine
                onDeleted={props.onDeleted}
                onStartSubmission={props.onStartSubmission}
            />
        )
    }

    if (props.activeTab === 'dashboard') {
        return <MarathonDashboard challenge={props.challenge} />
    }

    if (props.activeTab === 'forum') {
        return (
            <ForumTab
                canCreateAnnouncements={props.canCreateForumAnnouncements}
                canDeleteTopics={props.canDeleteForumTopics}
                challenge={props.challenge}
                memberId={props.memberId}
            />
        )
    }

    return <WinnersTab challenge={props.challenge} memberId={props.memberId} />
}

/**
 * Renders format-aware requirements and a table of contents for Markdown H1 headings only.
 * Omits the forum guidance notice for TopGear challenges, which do not use forums.
 *
 * @param props challenge containing authored requirements.
 * @returns requirements tab content.
 * @throws Does not throw.
 */
const RequirementsTab: FC<{ challenge: ChallengeOpportunity }> = props => {
    const description = props.challenge.description
        || 'Requirements are not available yet.'
    const htmlFormat = isHtmlDescriptionFormat(props.challenge.descriptionFormat)
    const toc = useMemo(
        () => (htmlFormat ? [] : extractTableOfContents(description)),
        [description, htmlFormat],
    )
    const tournament = challengeCatalogKey(props.challenge.type) === 'marathonmatch'
        ? props.challenge.events?.map(event => event.name)
            .find(Boolean)
        : undefined

    return (
        <div className={styles.requirements}>
            {tournament && (
                <p className={styles.tournamentNotice}>{`This match belongs to the ${tournament}.`}</p>
            )}
            {!isTopgearChallenge(props.challenge) && (
                <div className={styles.notice}>
                    Please read the challenge requirements carefully and watch the forums for any questions or feedback
                    concerning this challenge. It is important that you monitor any updates provided by the copilot,
                    admins or the client in the forums. Please post any questions you might have for the client in the
                    forums.
                </div>
            )}
            {toc.length > 0 && (
                <nav aria-label='Table of contents' className={styles.toc}>
                    <h2>Table of Contents</h2>
                    <ol>
                        {toc.map((item: ChallengeTocItem) => (
                            <li key={item.id}>
                                <a href={`#${item.id}`}>{item.label}</a>
                            </li>
                        ))}
                    </ol>
                </nav>
            )}
            <ChallengeDescription
                content={description}
                format={props.challenge.descriptionFormat}
                privateDescription={props.challenge.privateDescription}
            />
        </div>
    )
}

interface MemberHandleProps {
    handle: string
    link?: boolean
    profile?: MemberProfileSummary
    rating?: number
}

/**
 * Maps Topcoder's public maximum rating to the canonical member color band.
 *
 * @param rating Resource API maximum rating.
 * @returns scoped handle color class, or undefined when rating is unavailable.
 * @throws Does not throw.
 */
function ratingClass(rating?: number): string | undefined {
    if (rating === undefined || !Number.isFinite(rating)) return undefined
    if (rating >= 2200) return styles.ratingRed
    if (rating >= 1500) return styles.ratingYellow
    if (rating >= 1200) return styles.ratingBlue
    if (rating >= 900) return styles.ratingGreen
    return styles.ratingGray
}

/**
 * Renders the compact avatar and linked handle shared by detail tables/cards.
 *
 * Long handles remain available in a title when compact table cells truncate them.
 * @param props resolved member handle.
 * @returns member identity cell; members without a usable photo get the
 * handle-initial color placeholder from `MemberAvatar`.
 * @throws Does not throw.
 */
const MemberHandle: FC<MemberHandleProps> = props => {
    const handle = props.profile?.handle ?? props.handle
    const rating = props.profile?.maxRating ?? props.rating
    const handleClass = ratingClass(rating)
    return (
        <span className={styles.member}>
            <MemberAvatar className={styles.avatar} handle={handle} photoURL={props.profile?.photoURL} />
            {props.link === false && !props.profile?.handle
                ? <span className={`${styles.memberHandle} ${handleClass ?? ''}`} title={handle}>{handle}</span>
                : <a className={handleClass} href={memberProfileUrl(handle)} title={handle}>{handle}</a>}
        </span>
    )
}

/**
 * Indexes Members API projections by canonical user ID.
 *
 * @param profiles optional member summaries.
 * @returns read-only member lookup map.
 * @throws Does not throw.
 */
function memberProfilesById(profiles?: MemberProfileSummary[]): ReadonlyMap<string, MemberProfileSummary> {
    return new Map((profiles ?? []).map(profile => [profile.userId, profile]))
}

/**
 * Resolves a Review API submission's canonical member ID.
 *
 * @param submission Review API submission row.
 * @returns trimmed member ID, or undefined.
 * @throws Does not throw.
 */
function challengeSubmissionMemberId(submission: ChallengeSubmission): string | undefined {
    const value = submission.memberId ?? submission.registrant?.userId
    if (value === undefined || value === null) return undefined
    const memberId = String(value)
        .trim()
    return memberId || undefined
}

/**
 * Reads the Resource API registration timestamp when the deployment exposes it.
 *
 * @param resource challenge Submitter resource.
 * @returns formatted creation timestamp or an unavailable marker.
 * @throws Does not throw.
 */
function registrationTimestamp(resource: ChallengeResource): string {
    return formatTimestamp(resource.created)
}

const registrantColumns = {
    country: 'Country',
    created: 'Registration Date',
    handle: 'Handle',
    rating: 'Rating',
} as const
type RegistrantSortField = keyof typeof registrantColumns
const registrantFields: RegistrantSortField[] = ['handle', 'rating', 'country', 'created']

countries.registerLocale(english)
const regionNames = typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : undefined

/** Compares the displayed table values, keeping missing values last in either direction. */
function compareTableValues(
    left: string | number | undefined,
    right: string | number | undefined,
    order: 'asc' | 'desc',
): number {
    if (left === undefined) return right === undefined ? 0 : 1
    if (right === undefined) return -1
    const difference = typeof left === 'number' && typeof right === 'number'
        ? left - right
        : String(left)
            .localeCompare(String(right), undefined, { sensitivity: 'base' })
    return order === 'asc' ? difference : -difference
}

/**
 * Loads Submitter resources only after the Registrants tab is selected.
 *
 * @param props challenge and registration revision used to load the current track-specific table.
 * @returns paginated registrants table or loading/error/empty state.
 * @throws Does not throw; request failures render a retry action.
 */
const RegistrantsTab: FC<{ challenge: ChallengeOpportunity; revision: number }> = props => {
    const [page, setPage] = useState(1)
    const [perPage, setPerPage] = useState(50)
    const [sortBy, setSortBy] = useState<RegistrantSortField>('created')
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
    const profileSort = sortBy !== 'created'
    const response: SWRResponse<OpportunityPage<ChallengeResource>, Error> = useSWR(
        ['opportunities:registrants', props.challenge.id, profileSort ? 'all' : page,
            profileSort ? 'all' : perPage, profileSort ? 'all' : sortOrder, props.revision],
        () => (profileSort
            ? getAllChallengeSubmitters(props.challenge.id)
            : getChallengeSubmitters(props.challenge.id, page, perPage, undefined, sortOrder)),
        { revalidateOnFocus: false },
    )
    const memberIds = useMemo(
        () => Array.from(new Set((response.data?.items ?? [])
            .map(resource => String(resource.memberId ?? '')
                .trim())
            .filter(Boolean))),
        [response.data?.items],
    )
    const profileResponse: SWRResponse<MemberProfileSummary[], Error> = useSWR(
        memberIds.length ? ['opportunities:member-profiles', ...memberIds] : undefined,
        () => getMemberProfilesByUserIds(memberIds),
        { revalidateOnFocus: false },
    )
    const profilesById = useMemo(
        () => memberProfilesById(profileResponse.data),
        [profileResponse.data],
    )
    const rows = useMemo(() => {
        const registrants = (response.data?.items ?? []).map(resource => {
            const profile = profilesById.get(String(resource.memberId ?? ''))
            const countryCode = profile?.countryCode && countries.toAlpha2(profile.countryCode)
            const country = countryCode && countries.isValid(countryCode)
                ? regionNames?.of(countryCode) ?? countries.getName(countryCode, 'en')
                : undefined
            const flagFile = countryCode === 'CA' ? 'ca.png' : `${countryCode?.toLowerCase()}.svg`
            return {
                country,
                flagUrl: country ? `/static/country-flags/${flagFile}` : undefined,
                handle: profile?.handle ?? resource.memberHandle ?? String(resource.memberId || 'Member'),
                profile,
                rating: profile?.maxRating ?? resource.rating,
                resource,
            }
        })
        if (sortBy === 'created') return registrants
        return registrants.sort((first, second) => compareTableValues(first[sortBy], second[sortBy], sortOrder))
            .slice((page - 1) * perPage, page * perPage)
    }, [page, perPage, profilesById, response.data?.items, sortBy, sortOrder])
    const selectSort = (field: RegistrantSortField): void => {
        setSortOrder(field === sortBy && sortOrder === 'asc' ? 'desc' : 'asc')
        setSortBy(field)
        setPage(1)
    }

    if (response.isValidating && !response.data) {
        return <OpportunityTabLoading label='Loading registrants' />
    }

    if (response.error) return <TabError onRetry={() => response.mutate()} />
    if (!response.data?.items.length) {
        return <EmptyTab title='No registrants yet' text='Registered competitors will appear here.' />
    }

    return (
        <div className={styles.tableSection}>
            <h2>Registrants</h2>
            <label className={styles.mobileTableSort}>
                Sort registrants by
                <select onChange={event => selectSort(event.target.value as RegistrantSortField)} value={sortBy}>
                    {registrantFields.map(field => (
                        <option key={field} value={field}>{registrantColumns[field]}</option>
                    ))}
                </select>
            </label>
            <MobileTableSort label={registrantColumns[sortBy]} onToggle={() => selectSort(sortBy)} order={sortOrder} />
            <div className={`${styles.tableCard} ${styles.mobileRecordCard}`}>
                <table className={`${styles.registrantTable} ${styles.mobileRecordTable}`}>
                    <thead>
                        <tr>
                            {registrantFields.map(field => (
                                <SortableColumnHeader
                                    active={field === sortBy}
                                    key={field}
                                    label={registrantColumns[field]}
                                    onToggle={() => selectSort(field)}
                                    order={field === sortBy ? sortOrder : 'desc'}
                                />
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map(row => (
                            <tr key={row.resource.id}>
                                <td data-mobile-label='Handle'>
                                    <MemberHandle
                                        handle={row.handle}
                                        link={!!row.profile?.handle || !!row.resource.memberHandle}
                                        profile={row.profile}
                                        rating={row.rating}
                                    />
                                </td>
                                <td className={ratingClass(row.rating)} data-mobile-label='Rating'>
                                    {row.rating ?? '—'}
                                </td>
                                <td data-mobile-label='Country'>
                                    <span className={styles.registrantCountry}>
                                        {row.flagUrl && (
                                            <img
                                                alt=''
                                                height={20}
                                                src={row.flagUrl}
                                                width={20}
                                            />
                                        )}
                                        {row.country ?? '—'}
                                    </span>
                                </td>
                                <td data-mobile-label='Registration Date'>{registrationTimestamp(row.resource)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className={styles.tablePagination}>
                <OpportunityPagination
                    onPageChange={setPage}
                    onPerPageChange={(value: number) => {
                        setPerPage(value)
                        setPage(1)
                    }}
                    page={profileSort ? page : response.data.page}
                    perPage={profileSort ? perPage : response.data.perPage}
                    total={response.data.total}
                    totalPages={profileSort ? Math.ceil(response.data.total / perPage) : response.data.totalPages}
                />
            </div>
        </div>
    )
}

interface SubmissionsTabProps {
    challenge: ChallengeOpportunity
    canManageArtifacts?: boolean
    isRegistered?: boolean
    memberId?: string
    mine?: boolean
    onDeleted?: () => Promise<void>
    onStartSubmission?: () => void
    viewerMemberId?: string
}

/**
 * Loads and paginates submissions only after a submission tab is selected.
 * Marathon Match All Submissions uses compact artifact/history icons with descriptive tooltips.
 * Derived-column sorts use the full latest-submission collection before pagination;
 * Marathon Match and released development ranks use that collection, including when sorting by date.
 * Other submission-date sorting remains server-paginated.
 * Marathon Match tables default to 200 rows per page; other challenge types default to 10.
 *
 * @param props challenge, registration/management rights, viewer identity, My Submissions flag, and callbacks.
 * @returns submission table/gallery, lifecycle-aware empty state, or request state.
 * @throws Does not throw; request failures render a retry action.
 */
const SubmissionsTab: FC<SubmissionsTabProps> = props => {
    const isMarathonMatch = isMarathonMatchChallenge(props.challenge)
    const [page, setPage] = useState(1)
    const [perPage, setPerPage] = useState(isMarathonMatch ? 200 : 10)
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
    const [selectedSort, setSortBy] = useState<SubmissionSortField>()
    const [artifactsSubmission, setArtifactsSubmission] = useState<ChallengeSubmission>()
    const [historySubmission, setHistorySubmission] = useState<ChallengeSubmission | undefined>()
    const [aiSubmissionExpansionOverrides, setAiSubmissionExpansionOverrides]
        = useState<Record<string, boolean>>({})
    const [deletingSubmissionId, setDeletingSubmissionId] = useState<string | undefined>()
    const [submissionToDelete, setSubmissionToDelete] = useState<ChallengeSubmission | undefined>()
    const submissionDeletionPending = useRef(false)
    const [downloadingSubmissionId, setDownloadingSubmissionId] = useState<string | undefined>()
    const trackKey = challengeCatalogKey(props.challenge.track)
    const isDesign = trackKey === 'design'
    const isQa = trackKey === 'qualityassurance'
    const showDevelopmentResults = !isMarathonMatch
        && (trackKey === 'development' || trackKey === 'develop')
        && props.challenge.status?.toUpperCase() === 'COMPLETED'
        && !!props.challenge.winners?.length
    const completedMarathon = isMarathonMatch && props.challenge.status?.toUpperCase() === 'COMPLETED'
    const allowInternalArtifacts = !!props.canManageArtifacts || completedMarathon

    /**
     * Gates scorer artifact controls using ownership and completed MM participation.
     * @param submission Candidate row; Review API rechecks access on each request.
     * @returns Whether this viewer should see the artifact action.
     * @throws Does not throw.
     */
    const canViewArtifacts = (submission: ChallengeSubmission): boolean => isMarathonMatch && (
        !!props.canManageArtifacts
        || (!!props.viewerMemberId && challengeSubmissionMemberId(submission) === props.viewerMemberId)
        || (completedMarathon && !!props.isRegistered)
    )

    /**
     * Opens scorer artifacts from either the latest row or a history entry.
     * @param submissionId Authorized submission selected by the viewer.
     * Keeps the owner metadata and hides history until artifacts close, avoiding stacked backdrops.
     * @returns void after selecting the artifact dialog submission.
     * @throws Does not throw; the dialog reports API authorization errors.
     */
    const openArtifacts = (submissionId: string): void => {
        const owner = historySubmission ?? loadedSubmissions.find(submission => submission.id === submissionId)
        const profile = profilesById.get(owner ? challengeSubmissionMemberId(owner) ?? '' : '')
        setArtifactsSubmission({
            ...owner,
            id: submissionId,
            submitterHandle: profile?.handle ?? (owner ? submissionHandle(owner) : undefined),
            submitterMaxRating: profile?.maxRating ?? owner?.submitterMaxRating ?? owner?.rating,
        })
    }

    const hasAiWorkflow = !isMarathonMatch && (
        props.challenge.reviewers?.some(reviewer => !!reviewer.aiWorkflowId?.trim()) === true
        || [
            ...(props.challenge.currentPhaseNames ?? []),
            ...(props.challenge.phases ?? []).map(phase => phase.name),
        ].some(name => name.replace(/[^a-z0-9]/gi, '')
            .toLowerCase()
            .includes('aireview'))
    )
    const refreshActiveMySubmissions = !!props.mine
        && props.challenge.status?.toUpperCase() === 'ACTIVE'
    const privateDesignSubmissions = isDesign
        && !props.mine
        && !challengeMetadataFlag(props.challenge, 'submissionsViewable')
    const privatePreviewGallery = isDesign
        && !props.mine
        && challengeMetadataFlag(props.challenge, 'submissionsViewable')
    const usePublicPreviewPage = privatePreviewGallery && !props.viewerMemberId
    const clientSort = !props.mine && !privatePreviewGallery && !privateDesignSubmissions
        && (isMarathonMatch || showDevelopmentResults || (!!selectedSort && selectedSort !== 'submittedDate'))
    const response: SWRResponse<OpportunityPage<ChallengeSubmission>, Error> = useSWR(
        privateDesignSubmissions ? undefined : [
            usePublicPreviewPage ? 'opportunities:submission-previews' : 'opportunities:submissions',
            props.challenge.id,
            props.memberId,
            clientSort ? 'all' : page,
            clientSort ? 'all' : perPage,
            clientSort ? 'desc' : sortOrder,
        ],
        () => (usePublicPreviewPage
            ? getChallengeSubmissionPreviews(props.challenge.id, page, perPage)
            : clientSort ? getAllChallengeSubmissions(props.challenge.id) : getChallengeSubmissions(
                props.challenge.id,
                page,
                perPage,
                props.memberId,
                !props.mine,
                sortOrder,
            )),
        {
            errorRetryCount: ACTIVE_SUBMISSIONS_ERROR_RETRY_COUNT,
            errorRetryInterval: ACTIVE_SUBMISSIONS_ERROR_RETRY_INTERVAL_MS,
            refreshInterval: refreshActiveMySubmissions
                ? ACTIVE_SUBMISSIONS_REFRESH_INTERVAL_MS
                : 0,
            revalidateOnFocus: refreshActiveMySubmissions,
            shouldRetryOnError: refreshActiveMySubmissions,
        },
    )
    const previewResponse: SWRResponse<OpportunityPage<ChallengeSubmission>, Error> = useSWR(
        privatePreviewGallery && !!props.viewerMemberId
            ? ['opportunities:submission-previews', props.challenge.id, page, perPage]
            : undefined,
        () => getChallengeSubmissionPreviews(props.challenge.id, page, perPage),
        { revalidateOnFocus: false, shouldRetryOnError: false },
    )
    const scoreResponse: SWRResponse<ChallengeReviewSummation[], Error> = useSWR(
        isMarathonMatch && !privatePreviewGallery
            ? ['opportunities:mm-review-summations', props.challenge.id]
            : undefined,
        () => getChallengeReviewSummations(props.challenge.id),
        { revalidateOnFocus: false, shouldRetryOnError: false },
    )
    const loadedSubmissions = useMemo(() => {
        const previewById = new Map((previewResponse.data?.items ?? [])
            .map(item => [item.id, item.previewUrl]))
        const items = (response.data?.items ?? []).map(item => ({
            ...item,
            previewUrl: item.previewUrl ?? previewById.get(item.id),
        }))
        return isMarathonMatch
            ? attachMarathonReviewSummations(items, scoreResponse.data ?? [])
            : items
    }, [isMarathonMatch, previewResponse.data?.items, response.data?.items, scoreResponse.data])
    const submissionMemberIds = useMemo(
        () => (props.mine
            ? []
            : Array.from(new Set(loadedSubmissions
                .map(challengeSubmissionMemberId)
                .filter((memberId): memberId is string => !!memberId)))),
        [props.mine, loadedSubmissions],
    )
    const profileResponse: SWRResponse<MemberProfileSummary[], Error> = useSWR(
        submissionMemberIds.length
            ? ['opportunities:member-profiles', ...submissionMemberIds]
            : undefined,
        () => getMemberProfilesByUserIds(submissionMemberIds),
        { revalidateOnFocus: false },
    )
    const profilesById = useMemo(
        () => memberProfilesById(profileResponse.data),
        [profileResponse.data],
    )
    const showAllSubmissionFinalScores = shouldShowFinalSubmissionScores(
        props.challenge,
        loadedSubmissions,
    )
    const hasReleasedFinalScore = isMarathonMatch && showAllSubmissionFinalScores
        && loadedSubmissions.some(submission => marathonSubmissionScores(submission).finalScore !== undefined)
    const defaultSort = isMarathonMatch && !props.mine
        ? (hasReleasedFinalScore ? 'finalScore' : 'provisionalScore')
        : 'submittedDate'
    const sortBy: SubmissionSortField = props.mine ? 'submittedDate' : selectedSort ?? defaultSort
    const submissionRanks = useMemo(
        () => marathonSubmissionRanks(
            (isMarathonMatch || showDevelopmentResults) && !props.mine ? loadedSubmissions : [],
        ),
        [isMarathonMatch, showDevelopmentResults, props.mine, loadedSubmissions],
    )
    const submissions = useMemo(() => {
        if (!clientSort) return loadedSubmissions

        /**
         * Resolves a displayed value for whole-collection sorting.
         * @param submission Submission being compared, with any hydrated profile.
         * @returns Visible handle, rating, date, rank, or released score; undefined for missing values.
         * @throws Does not throw.
         */
        const valueFor = (submission: ChallengeSubmission): string | number | undefined => {
            if (sortBy === 'submittedDate') {
                const timestamp = Date.parse(submission.submittedDate ?? submission.createdAt ?? '')
                return Number.isFinite(timestamp) ? timestamp : undefined
            }

            const ranks = submissionRanks.get(submission.id)
            if (sortBy === 'provisionalRank') return ranks?.provisionalRank
            if (sortBy === 'finalRank') return showAllSubmissionFinalScores ? ranks?.finalRank : undefined
            const profile = profilesById.get(challengeSubmissionMemberId(submission) ?? '')
            if (sortBy === 'handle') return profile?.handle ?? submissionHandle(submission)
            if (sortBy === 'rating') {
                return profile?.maxRating ?? submission.submitterMaxRating
                ?? submission.rating ?? undefined
            }

            const scores = marathonSubmissionScores(submission)
            if (sortBy === 'provisionalScore') return scores.provisionalScore
            if (!showAllSubmissionFinalScores) return undefined
            return isMarathonMatch && scores.finalScore !== undefined
                ? Math.max(0, scores.finalScore)
                : scores.finalScore
        }

        return [...loadedSubmissions].sort((first, second) => compareTableValues(
            valueFor(first),
            valueFor(second),
            sortOrder,
        ))
            .slice((page - 1) * perPage, page * perPage)
    }, [clientSort, isMarathonMatch, loadedSubmissions, page, perPage, profilesById,
        showAllSubmissionFinalScores, sortBy, sortOrder, submissionRanks])

    /**
     * Selects a sortable data field or reverses its current direction.
     * @param field Table data column; choosing a different field resets pagination.
     * @returns void after updating the table's sort state.
     */
    const selectSort = (field: typeof sortBy): void => {
        setSortOrder(field === sortBy && sortOrder === 'asc' ? 'desc' : 'asc')
        setSortBy(field)
        setPage(1)
    }

    /**
     * Renders one data header with the table's active sorting state.
     * @param field Data column to sort when activated.
     * @param label Human-readable column title.
     * @returns Accessible sortable column header.
     */
    const sortHeader = (field: typeof sortBy, label: string): JSX.Element => (
        <SortableColumnHeader
            active={sortBy === field}
            label={label}
            onToggle={() => selectSort(field)}
            order={sortBy === field ? sortOrder : 'desc'}
        />
    )

    /**
     * Toggles one submission's AI details without changing other expanded rows.
     *
     * @param submissionId selected Review API submission identifier.
     * @param expanded current disclosure state for the selected row.
     * @returns void after updating the controlled disclosure state.
     * @throws Does not throw.
     */
    const toggleAiSubmission = (submissionId: string, expanded: boolean): void => {
        setAiSubmissionExpansionOverrides(current => ({
            ...current,
            [submissionId]: !expanded,
        }))
    }

    /**
     * Opens an authorized clean-storage download without exposing private URLs in list data.
     *
     * @param submission selected authored submission.
     * @returns void after opening the signed URL or reporting a request error.
     * @throws Does not throw; download failures are reported through a toast.
     */
    const downloadSubmission = async (submission: ChallengeSubmission): Promise<void> => {
        setDownloadingSubmissionId(submission.id)
        try {
            const url = await getChallengeSubmissionDownloadUrl(submission.id)
            const anchor = document.createElement('a')
            anchor.href = url
            anchor.rel = 'noreferrer'
            anchor.target = '_blank'
            document.body.appendChild(anchor)
            anchor.click()
            anchor.remove()
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Unable to download this submission.')
        } finally {
            setDownloadingSubmissionId(undefined)
        }
    }

    /**
     * Dismisses deletion confirmation unless its request is active, including stale modal keyboard callbacks.
     *
     * @returns void after clearing the selected submission when dismissal is allowed.
     * @throws Does not throw.
     */
    const closeSubmissionDeletion = (): void => {
        if (!submissionDeletionPending.current) setSubmissionToDelete(undefined)
    }

    /**
     * Deletes the owned Design submission selected in the in-app confirmation modal.
     *
     * @returns void after updating page-level counters and refreshing the submission list, or reporting an error.
     * @throws Does not throw; deletion failures are reported through a toast and leave confirmation retryable.
     */
    const removeSubmission = async (): Promise<void> => {
        const submission = submissionToDelete
        if (!submission || submissionDeletionPending.current) return
        submissionDeletionPending.current = true
        setDeletingSubmissionId(submission.id)
        try {
            await deleteChallengeSubmission(submission.id)
            setSubmissionToDelete(undefined)
            await props.onDeleted?.()
            await response.mutate()
            toast.success('Submission deleted.')
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Unable to delete this submission.')
        } finally {
            submissionDeletionPending.current = false
            setDeletingSubmissionId(undefined)
        }
    }

    if (privateDesignSubmissions) {
        return (
            <EmptyTab
                title='Submissions are private'
                text='Design submissions are not visible during this challenge.'
            />
        )
    }

    if (response.isValidating && !response.data) {
        return <OpportunityTabLoading label='Loading submissions' />
    }

    if (response.error && response.data === undefined) {
        return <TabError onRetry={() => response.mutate()} />
    }

    if (!response.data?.items.length) {
        if (props.mine) {
            return (
                <MySubmissionsEmpty
                    challenge={props.challenge}
                    onStartSubmission={props.onStartSubmission}
                />
            )
        }

        return privatePreviewGallery
            ? (
                <EmptyTab
                    title='No submission previews yet'
                    text='Reviewed submission previews will appear here when they are released.'
                />
            )
            : <EmptyTab title='No submissions yet' text='Visible submissions will appear here.' />
    }

    const { numOfSubmitters, totalSubmissions }: ChallengeOpportunity = props.challenge
    const pagination = (
        <OpportunityPagination
            onPageChange={setPage}
            onPerPageChange={(value: number) => {
                setPerPage(value)
                setPage(1)
            }}
            page={clientSort ? page : response.data.page}
            perPage={clientSort ? perPage : response.data.perPage}
            perPageOptions={isMarathonMatch ? [10, 20, 50, 200] : undefined}
            total={response.data.total}
            totalPages={clientSort ? Math.ceil(response.data.total / perPage) : response.data.totalPages}
        />
    )
    return (
        <div className={styles.tableSection}>
            <div className={`${styles.submissionHeading} ${props.mine ? styles.mySubmissionHeading : ''}`}>
                <div>
                    <h2>{props.mine ? 'My Submissions' : 'All Submissions'}</h2>
                    {props.mine && <p>Manage your submissions or upload new.</p>}
                    {!props.mine && numOfSubmitters !== undefined && totalSubmissions !== undefined && (
                        <p className={styles.submissionSummary}>
                            {`${numOfSubmitters} member${numOfSubmitters === 1 ? '' : 's'} competing · `}
                            {`${totalSubmissions} submission${totalSubmissions === 1 ? '' : 's'} in total`}
                        </p>
                    )}
                </div>
                {props.mine && (
                    <a
                        className={styles.reviewAppButton}
                        href={challengeReviewAppUrl(props.challenge.id)}
                        rel='noreferrer'
                        target='_blank'
                    >
                        Open Review App
                        <IconOutline.ExternalLinkIcon aria-hidden='true' />
                    </a>
                )}
            </div>
            {!props.mine && !privatePreviewGallery && (
                <label className={styles.mobileTableSort}>
                    Sort submissions by
                    <select
                        onChange={event => selectSort(event.target.value as typeof sortBy)}
                        value={sortBy}
                    >
                        {isMarathonMatch && (
                            <>
                                <option value='finalRank'>Final Rank</option>
                                <option value='provisionalRank'>Provisional Rank</option>
                            </>
                        )}
                        {showDevelopmentResults && <option value='finalRank'>Rank</option>}
                        <option value='handle'>Handle</option>
                        {!isDesign && <option value='rating'>Rating</option>}
                        <option value='submittedDate'>Submission Date</option>
                        {(isMarathonMatch || isQa || showDevelopmentResults) && (
                            <>
                                <option value='provisionalScore'>
                                    {isQa || showDevelopmentResults ? 'Initial Score' : 'Provisional Score'}
                                </option>
                                <option value='finalScore'>Final Score</option>
                            </>
                        )}
                    </select>
                </label>
            )}
            {!privatePreviewGallery && (
                <MobileTableSort
                    label={{
                        finalRank: showDevelopmentResults ? 'Rank' : 'Final Rank',
                        finalScore: 'Final Score',
                        handle: 'Handle',
                        provisionalRank: 'Provisional Rank',
                        provisionalScore: isQa || showDevelopmentResults ? 'Initial Score' : 'Provisional Score',
                        rating: 'Rating',
                        submittedDate: 'Submission Date',
                    }[sortBy]}
                    onToggle={() => selectSort(sortBy)}
                    order={sortOrder}
                />
            )}
            {privatePreviewGallery ? (
                <div className={styles.previewGrid}>
                    {submissions.map(submission => (
                        <SubmissionPreview
                            key={submission.id}
                            profile={profilesById.get(challengeSubmissionMemberId(submission) ?? '')}
                            submission={submission}
                        />
                    ))}
                </div>
            ) : props.mine ? (
                <div
                    className={`${styles.tableCard} ${styles.mobileRecordCard} ${isMarathonMatch
                        ? styles.myMarathonTableCard
                        : ''}`}
                >
                    <table className={`${isMarathonMatch
                        ? styles.myMarathonTable
                        : isDesign || isQa
                            ? styles.myCompactSubmissionTable
                            : styles.mySubmissionTable} ${styles.mobileRecordTable}`}
                    >
                        <thead>
                            <tr>
                                <th>Submission ID</th>
                                {!isMarathonMatch && <th>Type</th>}
                                <SortableColumnHeader
                                    label='Submission Date'
                                    onToggle={() => {
                                        setSortOrder(value => (value === 'asc' ? 'desc' : 'asc'))
                                        setPage(1)
                                    }}
                                    order={sortOrder}
                                />
                                {isMarathonMatch ? (
                                    <>
                                        <th>Current Test Process</th>
                                        <th>Test Status</th>
                                        <th className={styles.scoreColumn}>Final Score</th>
                                        <th className={styles.scoreColumn}>Provisional Score</th>
                                    </>
                                ) : !isDesign && !isQa && (
                                    <>
                                        <th>Current Status</th>
                                        <th>Score</th>
                                    </>
                                )}
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {submissions.map(submission => {
                                const scores = marathonSubmissionScores(submission)
                                const progress = marathonSubmissionTestProgress(submission, props.challenge)
                                const reviewUrl = challengeReviewAppUrl(props.challenge.id)
                                const statusClass = progress.status
                                    ? styles[`testStatus${progress.status.replace(' ', '')}`]
                                    : ''
                                const designDeletionAllowed = isDesign
                                    && challengeAllowsDesignSubmissionDeletion(props.challenge, submission)
                                const aiDetailsId = `submission-ai-review-${submission.id}`
                                const aiDetailsExpanded = hasAiWorkflow && (
                                    aiSubmissionExpansionOverrides[submission.id]
                                    ?? submission.id === submissions[0]?.id
                                )
                                return (
                                    <Fragment key={submission.id}>
                                        <tr>
                                            <td data-mobile-label='Submission ID'>
                                                <span className={styles.submissionId}>{submission.id}</span>
                                            </td>
                                            {!isMarathonMatch && (
                                                <td data-mobile-label='Type'>
                                                    {submissionTypeLabel(submission.type)}
                                                </td>
                                            )}
                                            <td data-mobile-label='Submission Date'>
                                                {formatTimestamp(submission.submittedDate ?? submission.createdAt)}
                                            </td>
                                            {isMarathonMatch ? (
                                                <>
                                                    <td data-mobile-label='Current Test Process'>
                                                        {progress.process ?? '—'}
                                                    </td>
                                                    <td data-mobile-label='Test Status'>
                                                        {(!progress.status || progress.status === 'In progress')
                                                            && progress.progress !== undefined ? (
                                                                <div
                                                                    aria-label={
                                                                        `Test progress for submission ${submission.id}`
                                                                    }
                                                                    aria-valuemax={100}
                                                                    aria-valuemin={0}
                                                                    aria-valuenow={Math.round(progress.progress)}
                                                                    className={styles.testProgress}
                                                                    role='progressbar'
                                                                >
                                                                    <span
                                                                        aria-hidden='true'
                                                                        className={styles.progressTrack}
                                                                    >
                                                                        <span
                                                                            style={{ width: `${progress.progress}%` }}
                                                                        />
                                                                    </span>
                                                                    <span>{`${Math.round(progress.progress)}%`}</span>
                                                                </div>
                                                            ) : (
                                                                <span className={`${styles.testStatus} ${statusClass}`}>
                                                                    {progress.status === 'Passed' && (
                                                                        <IconOutline.CheckIcon aria-hidden='true' />
                                                                    )}
                                                                    {progress.status === 'Failed' && (
                                                                        <IconOutline.MinusCircleIcon
                                                                            aria-hidden='true'
                                                                        />
                                                                    )}
                                                                    {progress.status ?? '—'}
                                                                </span>
                                                            )}
                                                    </td>
                                                    <td
                                                        className={styles.scoreColumn}
                                                        data-mobile-label='Final Score'
                                                    >
                                                        {formatMarathonFinalScore(scores.finalScore, '-')}
                                                    </td>
                                                    <td
                                                        className={styles.scoreColumn}
                                                        data-mobile-label='Provisional Score'
                                                    >
                                                        {formatMarathonScore(scores.provisionalScore, 'N/A')}
                                                    </td>
                                                </>
                                            ) : !isDesign && !isQa ? (
                                                <>
                                                    <td data-mobile-label='Current Status'>
                                                        <span className={styles.currentStatus}>
                                                            {submissionStatusLabel(submission, props.challenge)}
                                                        </span>
                                                    </td>
                                                    <td data-mobile-label='Score'>
                                                        {formatMarathonScore(
                                                            scores.finalScore ?? scores.provisionalScore,
                                                            '-',
                                                        )}
                                                    </td>
                                                </>
                                            ) : undefined}
                                            <td data-mobile-label='Actions'>
                                                <div className={styles.submissionActions}>
                                                    {submission.isFileSubmission !== false && (
                                                        <button
                                                            aria-label={`Download submission ${submission.id}`}
                                                            disabled={downloadingSubmissionId === submission.id}
                                                            onClick={() => downloadSubmission(submission)}
                                                            title='Download submission'
                                                            type='button'
                                                        >
                                                            <IconOutline.DownloadIcon aria-hidden='true' />
                                                        </button>
                                                    )}
                                                    {canViewArtifacts(submission) && (
                                                        <button
                                                            aria-label={
                                                                `Download submission artifacts ${submission.id}`
                                                            }
                                                            onClick={() => openArtifacts(submission.id)}
                                                            title='Download submission artifacts'
                                                            type='button'
                                                        >
                                                            <IconOutline.FolderDownloadIcon aria-hidden='true' />
                                                        </button>
                                                    )}
                                                    {isDesign && (
                                                        <button
                                                            aria-label={`Delete submission ${submission.id}`}
                                                            disabled={!designDeletionAllowed
                                                            || !!deletingSubmissionId}
                                                            onClick={() => setSubmissionToDelete(submission)}
                                                            title={designDeletionAllowed
                                                                ? 'Delete'
                                                                : 'Submission deletion is closed'}
                                                            type='button'
                                                        >
                                                            <DeleteIcon aria-hidden='true' />
                                                        </button>
                                                    )}
                                                    {!isMarathonMatch && (
                                                        <a
                                                            aria-label={
                                                                `Open submission ${submission.id} in Review App`
                                                            }
                                                            href={reviewUrl}
                                                            rel='noreferrer'
                                                            target='_blank'
                                                            title='Open Review App'
                                                        >
                                                            <span
                                                                aria-hidden='true'
                                                                className={styles.reviewAppActionIcon}
                                                            />
                                                        </a>
                                                    )}
                                                    {hasAiWorkflow ? (
                                                        <button
                                                            aria-controls={aiDetailsId}
                                                            aria-expanded={aiDetailsExpanded}
                                                            aria-label={`${aiDetailsExpanded ? 'Collapse' : 'Expand'}`
                                                            + ` AI review details for submission ${submission.id}`}
                                                            onClick={() => toggleAiSubmission(
                                                                submission.id,
                                                                aiDetailsExpanded,
                                                            )}
                                                            title={aiDetailsExpanded
                                                                ? 'Collapse AI review details'
                                                                : 'Expand AI review details'}
                                                            type='button'
                                                        >
                                                            <IconOutline.ChevronDownIcon
                                                                aria-hidden='true'
                                                                className={aiDetailsExpanded
                                                                    ? styles.expandedChevron
                                                                    : undefined}
                                                            />
                                                        </button>
                                                    ) : !isDesign && !isQa && (
                                                        <button
                                                            aria-label={`View history for submission ${submission.id}`}
                                                            onClick={() => setHistorySubmission(submission)}
                                                            title='Submission history'
                                                            type='button'
                                                        >
                                                            {isMarathonMatch
                                                                ? <IconOutline.SearchIcon aria-hidden='true' />
                                                                : <IconOutline.ChevronDownIcon aria-hidden='true' />}
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                        {aiDetailsExpanded && (
                                            <tr className={styles.aiReviewDetailsRow}>
                                                <td colSpan={isDesign || isQa ? 4 : 6}>
                                                    <SubmissionAiReviewDetails
                                                        challengeId={props.challenge.id}
                                                        id={aiDetailsId}
                                                        submissionId={submission.id}
                                                    />
                                                </td>
                                            </tr>
                                        )}
                                    </Fragment>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div
                    className={`${styles.tableCard} ${styles.mobileRecordCard} ${isMarathonMatch
                        ? styles.marathonTableCard
                        : ''}`}
                >
                    <table className={`${isMarathonMatch
                        ? styles.marathonTable
                        : showDevelopmentResults
                            ? styles.developmentResultsTable
                            : isQa
                                ? styles.qaSubmissionTable
                                : isDesign
                                    ? styles.designSubmissionTable
                                    : styles.developmentSubmissionTable} ${styles.mobileRecordTable}`}
                    >
                        <thead>
                            <tr>
                                {showDevelopmentResults && sortHeader('finalRank', 'Rank')}
                                {isMarathonMatch && sortHeader('finalRank', 'Final Rank')}
                                {isMarathonMatch && sortHeader('provisionalRank', 'Provisional Rank')}
                                {sortHeader('handle', 'Handle')}
                                {!isDesign && sortHeader('rating', 'Rating')}
                                {sortHeader('submittedDate', 'Submission Date')}
                                {isMarathonMatch && sortHeader('provisionalScore', 'Provisional Score')}
                                {(isQa || showDevelopmentResults) && sortHeader('provisionalScore', 'Initial Score')}
                                {(isMarathonMatch || isQa || showDevelopmentResults)
                                    && sortHeader('finalScore', 'Final Score')}
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {submissions.map(submission => {
                                const scores = marathonSubmissionScores(submission)
                                const profile = profilesById.get(challengeSubmissionMemberId(submission) ?? '')
                                const rating = profile?.maxRating
                                    ?? submission.submitterMaxRating
                                    ?? submission.rating
                                    ?? undefined
                                const historyLabel = submission.submissionCount === undefined
                                    ? 'History'
                                    : `History (${submission.submissionCount} `
                                    + `${submission.submissionCount === 1 ? 'submission' : 'submissions'})`
                                return (
                                    <tr key={submission.id}>
                                        {showDevelopmentResults && (
                                            <td data-mobile-label='Rank'>
                                                {submissionRanks.get(submission.id)?.finalRank ?? 'N/A'}
                                            </td>
                                        )}
                                        {isMarathonMatch && (
                                            <>
                                                <td data-mobile-label='Final Rank'>
                                                    {(showAllSubmissionFinalScores
                                                        ? submissionRanks.get(submission.id)?.finalRank
                                                        : undefined) ?? 'N/A'}
                                                </td>
                                                <td data-mobile-label='Provisional Rank'>
                                                    {submissionRanks.get(submission.id)?.provisionalRank ?? 'N/A'}
                                                </td>
                                            </>
                                        )}
                                        <td data-mobile-label='Handle'>
                                            <MemberHandle
                                                handle={submissionHandle(submission)}
                                                link={!!profile?.handle
                                                    || !!submission.submitterHandle
                                                    || !!submission.memberHandle
                                                    || !!submission.registrant?.memberHandle
                                                    || !!submission.registrant?.handle}
                                                profile={profile}
                                                rating={rating}
                                            />
                                        </td>
                                        {!isDesign && (
                                            <td
                                                className={ratingClass(rating)}
                                                data-mobile-label='Rating'
                                            >
                                                {rating ?? '—'}
                                            </td>
                                        )}
                                        <td data-mobile-label='Submission Date'>
                                            {formatTimestamp(submission.submittedDate ?? submission.createdAt)}
                                        </td>
                                        {isMarathonMatch && (
                                            <td data-mobile-label='Provisional Score'>
                                                {formatMarathonScore(scores.provisionalScore, 'N/A')}
                                            </td>
                                        )}
                                        {isMarathonMatch && (
                                            <td data-mobile-label='Final Score'>
                                                {formatMarathonFinalScore(
                                                    showAllSubmissionFinalScores
                                                        ? scores.finalScore
                                                        : undefined,
                                                    '-',
                                                )}
                                            </td>
                                        )}
                                        {(isQa || showDevelopmentResults) && (
                                            <td data-mobile-label='Initial Score'>
                                                {formatMarathonScore(scores.provisionalScore, 'N/A')}
                                            </td>
                                        )}
                                        {(isQa || showDevelopmentResults) && (
                                            <td data-mobile-label='Final Score'>
                                                {formatMarathonScore(
                                                    showAllSubmissionFinalScores
                                                        ? scores.finalScore
                                                        : undefined,
                                                    '-',
                                                )}
                                            </td>
                                        )}
                                        <td data-mobile-label='Action'>
                                            {isMarathonMatch ? (
                                                <div className={styles.marathonActions}>
                                                    {canViewArtifacts(submission) && (
                                                        <Tooltip
                                                            className={styles.submissionActionTooltip}
                                                            content='View Artifacts'
                                                            place='top'
                                                            strategy='fixed'
                                                        >
                                                            <button
                                                                aria-label={
                                                                    `Download submission artifacts ${submission.id}`
                                                                }
                                                                className={styles.historyLink}
                                                                onClick={() => openArtifacts(submission.id)}
                                                                type='button'
                                                            >
                                                                <img
                                                                    alt=''
                                                                    aria-hidden='true'
                                                                    src={submissionArtifactsIcon}
                                                                />
                                                            </button>
                                                        </Tooltip>
                                                    )}
                                                    <Tooltip
                                                        className={styles.submissionActionTooltip}
                                                        content={historyLabel}
                                                        place='top'
                                                        strategy='fixed'
                                                    >
                                                        <button
                                                            aria-label={historyLabel}
                                                            className={styles.historyLink}
                                                            onClick={() => setHistorySubmission(submission)}
                                                            type='button'
                                                        >
                                                            <img
                                                                alt=''
                                                                aria-hidden='true'
                                                                src={submissionHistoryIcon}
                                                            />
                                                            {submission.submissionCount}
                                                        </button>
                                                    </Tooltip>
                                                </div>
                                            ) : (
                                                <button
                                                    className={styles.historyLink}
                                                    onClick={() => setHistorySubmission(submission)}
                                                    type='button'
                                                >
                                                    <img alt='' aria-hidden='true' src={resetIcon} />
                                                    History
                                                    {submission.submissionCount !== undefined
                                                        && ` (${submission.submissionCount})`}
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
            )}
            {isMarathonMatch && scoreResponse.error && (
                <p className={styles.scoreNotice} role='status'>
                    Live scorer updates are unavailable; submission scores may be incomplete.
                </p>
            )}
            <div className={styles.tablePagination}>{pagination}</div>
            {submissionToDelete && (
                <ConfirmModal
                    action='Delete'
                    ariaLabelledby='delete-submission-confirmation'
                    isLoading={!!deletingSubmissionId}
                    isProcessing={!!deletingSubmissionId}
                    onClose={closeSubmissionDeletion}
                    onConfirm={removeSubmission}
                    open
                    title='Delete submission?'
                >
                    <p id='delete-submission-confirmation'>
                        {`Delete submission ${submissionToDelete.id}? This action cannot be undone.`}
                    </p>
                </ConfirmModal>
            )}
            <SubmissionArtifactsModal
                allowInternalArtifacts={allowInternalArtifacts}
                completed={completedMarathon}
                handle={artifactsSubmission?.submitterHandle}
                onClose={() => setArtifactsSubmission(undefined)}
                open={!!artifactsSubmission}
                rating={artifactsSubmission?.submitterMaxRating ?? undefined}
                submissionId={artifactsSubmission?.id}
            />
            <SubmissionHistoryModal
                challengeId={props.challenge.id}
                isMarathonMatch={isMarathonMatch}
                onClose={() => setHistorySubmission(undefined)}
                onOpenArtifacts={historySubmission && canViewArtifacts(historySubmission) ? openArtifacts : undefined}
                open={!!historySubmission && !artifactsSubmission}
                reviewSummations={scoreResponse.data}
                showFinalScores={props.mine || showAllSubmissionFinalScores}
                submission={historySubmission}
            />
        </div>
    )
}

/**
 * Resolves the best available submission handle.
 *
 * @param submission Review API submission row.
 * @returns member-facing handle with a generic fallback.
 * @throws Does not throw.
 */
function submissionHandle(submission: ChallengeSubmission): string {
    return submission.submitterHandle
        || submission.memberHandle
        || submission.registrant?.memberHandle
        || submission.registrant?.handle
        || submission.createdBy
        || submission.memberId
        || 'Member'
}

/**
 * Renders one release-gated Design submission preview returned by Review API.
 *
 * @param props submission and optional member profile projection.
 * @returns preview card with a locked fallback for unavailable assets.
 * @throws Does not throw.
 */
const SubmissionPreview: FC<{
    profile?: MemberProfileSummary
    submission: ChallengeSubmission
}> = props => {
    const [previewAvailable, setPreviewAvailable] = useState(!!props.submission.previewUrl)
    /**
     * Hides a preview when a previously released Payload URL becomes unavailable.
     *
     * @param event failed preview image event.
     * @returns void.
     * @throws Does not throw.
     */
    const hidePreview = (event: SyntheticEvent<HTMLImageElement>): void => {
        event.currentTarget.removeAttribute('src')
        setPreviewAvailable(false)
    }

    return (
        <article className={styles.previewCard}>
            <div className={styles.previewVisual}>
                {previewAvailable ? (
                    <img
                        alt={`Submission preview by ${submissionHandle(props.submission)}`}
                        onError={hidePreview}
                        src={props.submission.previewUrl}
                    />
                ) : (
                    <div className={styles.previewPending}>
                        <IconOutline.LockClosedIcon />
                        <strong>The preview is locked until winner announcement</strong>
                    </div>
                )}
            </div>
            <div className={styles.previewDetails}>
                <MemberHandle
                    handle={submissionHandle(props.submission)}
                    link={!!props.profile?.handle
                        || !!props.submission.submitterHandle
                        || !!props.submission.memberHandle
                        || !!props.submission.registrant?.memberHandle
                        || !!props.submission.registrant?.handle}
                    profile={props.profile}
                />
                <dl>
                    <div>
                        <dt>Submission ID:</dt>
                        <dd>{previewAvailable ? props.submission.id : <IconOutline.LockClosedIcon />}</dd>
                    </div>
                    <div>
                        <dt>Type:</dt>
                        <dd>{props.submission.type || 'Submission'}</dd>
                    </div>
                    <div>
                        <dt>Submission Date:</dt>
                        <dd>{formatTimestamp(props.submission.submittedDate ?? props.submission.createdAt)}</dd>
                    </div>
                </dl>
            </div>
        </article>
    )
}

/**
 * Renders the authenticated in-page Challenge Discussion workflow.
 *
 * The `topicId` and `postId` query parameters from a copied forum link open that
 * topic and scroll to that post. The open topic is written back to `topicId`, so
 * the address bar also links to it.
 *
 * @param props challenge context, forum announcement/delete access, and optional authenticated member ID.
 * @returns topic list, creation, threaded detail, and mutation workflows.
 * @throws Does not throw.
 */
const ForumTab: FC<{
    canCreateAnnouncements: boolean
    canDeleteTopics: boolean
    challenge: ChallengeOpportunity
    memberId?: string
}> = props => {
    const location = useLocation()
    const navigate = useNavigate()
    const linkTarget = challengeForumLinkTargetFromSearch(new URLSearchParams(location.search))

    /**
     * Replaces the topic query parameter with the open topic and drops the shared-link post.
     *
     * @param topicId open topic, or undefined when the topic list is shown.
     * @returns void after replacing the current history entry.
     * @throws Does not throw.
     */
    const changeTopic = (topicId?: string): void => {
        const nextSearchParams = new URLSearchParams(location.search)
        nextSearchParams.delete(FORUM_POST_QUERY_PARAM)
        if (topicId) nextSearchParams.set(FORUM_TOPIC_QUERY_PARAM, topicId)
        else nextSearchParams.delete(FORUM_TOPIC_QUERY_PARAM)
        const nextSearch = nextSearchParams.toString()
        navigate({
            hash: location.hash,
            pathname: location.pathname,
            search: nextSearch ? `?${nextSearch}` : '',
        }, { replace: true })
    }

    return (
        <ChallengeForum
            canCreateAnnouncements={props.canCreateAnnouncements}
            canDeleteTopics={props.canDeleteTopics}
            challenge={props.challenge}
            memberId={props.memberId}
            onTopicChange={changeTopic}
            postId={linkTarget.postId}
            topicId={linkTarget.topicId}
        />
    )
}

type ChallengeWinner = NonNullable<ChallengeOpportunity['winners']>[number]

interface WinnerStatsEntry {
    handle: string
    stats?: UserStats
}

interface WinnerCardProps {
    finalScore?: number
    placement: number
    profile?: MemberProfileSummary
    prize?: ChallengePlacementPrize
    rating?: number
    trackLabel: string
    wins?: number
    winner: ChallengeWinner
}

/**
 * Normalizes a member handle for stats-result lookup.
 *
 * @param handle public Topcoder handle.
 * @returns trimmed lowercase key.
 * @throws Does not throw.
 */
function memberHandleKey(handle: string): string {
    return handle.trim()
        .toLowerCase()
}

/**
 * Loads public member stats independently so one missing profile cannot hide
 * the remaining winner cards.
 *
 * @param handles deduplicated public handles.
 * @returns one result per requested handle, with failed lookups left empty.
 * @throws Does not throw; individual Members API failures are isolated.
 */
async function getWinnerMemberStats(handles: string[]): Promise<WinnerStatsEntry[]> {
    return Promise.all(handles.map(async handle => {
        try {
            return { handle, stats: await getMemberStatsAsync(handle) }
        } catch {
            return { handle }
        }
    }))
}

/**
 * Formats an integer placement with an English ordinal suffix.
 *
 * @param placement one-based finishing position.
 * @returns member-facing placement label.
 * @throws Does not throw.
 */
function placementLabel(placement: number): string {
    const remainder100 = placement % 100
    if (remainder100 >= 11 && remainder100 <= 13) return `${placement}th Place`
    if (placement % 10 === 1) return `${placement}st Place`
    if (placement % 10 === 2) return `${placement}nd Place`
    if (placement % 10 === 3) return `${placement}rd Place`
    return `${placement}th Place`
}

/**
 * Formats a winner reward from its Challenge API placement prize.
 *
 * @param prize placement prize matched by finishing position.
 * @returns USD, point, or typed reward label; an em dash when unavailable.
 * @throws Does not throw.
 */
function winnerPrizeLabel(prize?: ChallengePlacementPrize): string {
    if (!prize) return '—'
    const type = prize.type?.trim()
        .toUpperCase()
    const value = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
        .format(prize.value)
    if (type === 'POINT' || type === 'POINTS') return `${value} pts`
    if (!type || type === 'USD') return `$${value}`
    return `${value} ${type}`
}

/**
 * Renders one ranked winner in the centered podium presentation.
 *
 * @param props winner data and normalized placement.
 * @returns placement card using the canonical medal asset.
 * @throws Does not throw; unavailable prizes use an em dash.
 */
const WinnerCard: FC<WinnerCardProps> = props => {
    const medals = [medal1, medal2, medal3]
    const handle = props.profile?.handle ?? props.winner.handle ?? props.winner.userId ?? 'Member'
    const medal = medals[props.placement - 1]
    const placeClass = props.placement <= 3
        ? styles[`place${props.placement}`]
        : styles.otherPlace
    const finalScore = props.finalScore === undefined
        ? undefined
        : formatMarathonFinalScore(props.finalScore, '')
    const stackedScore = props.placement === 1 && (finalScore?.length ?? 0) > 8
    return (
        <article className={`${styles.winnerCard} ${placeClass}`}>
            <span aria-hidden='true' className={styles.winnerMedal}>
                {medal ? <img alt='' src={medal} /> : props.placement}
            </span>
            <strong className={styles.winnerPlacement}>{placementLabel(props.placement)}</strong>
            {finalScore !== undefined && (
                <span className={`${styles.winnerScore} ${stackedScore ? styles.winnerScoreStacked : ''}`}>
                    with a final score of
                    {' '}
                    <strong>{finalScore}</strong>
                </span>
            )}
            {props.prize && (
                <span className={styles.winnerPrize}>
                    {winnerPrizeLabel(props.prize)}
                </span>
            )}
            <span className={styles.winnerDivider} />
            <MemberHandle
                handle={handle}
                link={!!props.profile?.handle || !!props.winner.handle}
                profile={props.profile}
                rating={props.rating}
            />
            <span className={styles.winnerMemberStats}>
                <span>{`${props.wins ?? '—'} ${props.trackLabel} wins`}</span>
                <span aria-hidden='true' className={styles.winnerStatsDivider} />
                <span className={ratingClass(props.rating)}>{`${props.rating ?? '—'} rating`}</span>
            </span>
        </article>
    )
}

interface WinnerEmptyState {
    text: string
    title: string
}

/**
 * Resolves winner copy from the challenge lifecycle so terminal or unpublished
 * challenges are not described as ongoing.
 *
 * @param challenge Challenge API detail response without published winners.
 * @returns lifecycle-specific winner empty-state title and explanation.
 * @throws Does not throw; unknown active statuses retain the ongoing message.
 */
function winnerEmptyState(challenge: ChallengeOpportunity): WinnerEmptyState {
    const status = challengeCatalogKey(challenge.status)
    if (status.startsWith('cancelled') || status.startsWith('canceled')) {
        return {
            text: 'No winners were selected for this challenge.',
            title: 'This challenge was cancelled',
        }
    }

    if (status === 'draft') {
        return {
            text: 'Winners will be shown after the challenge runs and judging is complete.',
            title: 'This challenge is still in draft',
        }
    }

    return {
        text: 'Once the review phase is over and the client selects the winners, you’ll see the results here.',
        title: 'The challenge is still ongoing',
    }
}

/**
 * Renders challenge winners once present in the Challenge API response.
 *
 * @param props challenge with winner and prize data, plus the optional viewer ID.
 * Enriches scores from results, summations, and latest winner submissions (including AI-only).
 * @returns winner podium or ongoing-challenge empty state.
 * @throws Does not throw; optional enrichment failures preserve winner rows.
 */
const WinnersTab: FC<{ challenge: ChallengeOpportunity, memberId?: string }> = props => {
    const winners = props.challenge.winners
    const [scoreSortOrder, setScoreSortOrder] = useState<'asc' | 'desc'>('desc')
    const winnerMemberIds = useMemo(
        () => Array.from(new Set((winners ?? [])
            .map(winner => String(winner.userId ?? '')
                .trim())
            .filter(Boolean))),
        [winners],
    )
    const profileResponse: SWRResponse<MemberProfileSummary[], Error> = useSWR(
        winnerMemberIds.length
            ? ['opportunities:winner-member-profiles', ...winnerMemberIds]
            : undefined,
        () => getMemberProfilesByUserIds(winnerMemberIds),
        { revalidateOnFocus: false },
    )
    const profilesById = useMemo(
        () => memberProfilesById(profileResponse.data),
        [profileResponse.data],
    )
    const winnerHandles = useMemo(
        () => Array.from(new Set((winners ?? [])
            .map(winner => profilesById.get(String(winner.userId ?? ''))?.handle ?? winner.handle)
            .map(handle => handle?.trim() ?? '')
            .filter(Boolean))),
        [profilesById, winners],
    )
    const statsResponse: SWRResponse<WinnerStatsEntry[], Error> = useSWR(
        winnerHandles.length
            ? ['opportunities:winner-member-stats', ...winnerHandles]
            : undefined,
        () => getWinnerMemberStats(winnerHandles),
        { revalidateOnFocus: false },
    )
    const statsByHandle = useMemo(
        () => new Map((statsResponse.data ?? [])
            .map(entry => [memberHandleKey(entry.handle), entry.stats])),
        [statsResponse.data],
    )
    const projectResultResponse: SWRResponse<ChallengeProjectResult[], Error> = useSWR(
        winners?.length && props.memberId
            ? ['opportunities:winner-project-results', props.challenge.id]
            : undefined,
        () => getChallengeProjectResults(props.challenge.id),
        { revalidateOnFocus: false, shouldRetryOnError: false },
    )
    const winnerReviewSummationResponse: SWRResponse<ChallengeReviewSummation[], Error> = useSWR(
        winners?.length && props.memberId
            ? ['opportunities:winner-review-summations', props.challenge.id]
            : undefined,
        () => getChallengeReviewSummations(props.challenge.id),
        { revalidateOnFocus: false, shouldRetryOnError: false },
    )

    const winnerSubmissionsResponse: SWRResponse<ChallengeSubmission[], Error> = useSWR(
        winnerMemberIds.length && props.memberId
            ? ['opportunities:winner-submissions', props.challenge.id, props.memberId, ...winnerMemberIds]
            : undefined,
        () => getChallengeWinnerSubmissions(props.challenge.id, winnerMemberIds),
        { revalidateOnFocus: false, shouldRetryOnError: false },
    )

    const aiReviewConfigResponse: SWRResponse<ChallengeAiReviewConfig | undefined, Error> = useSWR(
        winners?.length && props.memberId
            ? ['opportunities:challenge-review-style', props.challenge.id]
            : undefined,
        () => getChallengeAiReviewConfig(props.challenge.id),
        { revalidateOnFocus: false, shouldRetryOnError: false },
    )

    if (!winners?.length) {
        const emptyState = winnerEmptyState(props.challenge)
        return (
            <EmptyTab
                text={emptyState.text}
                title={emptyState.title}
            />
        )
    }

    const placementPrizes = challengePlacementPrizes(props.challenge)
    const ranked = winners.map((winner, index) => {
        const placement = winner.placement ?? index + 1
        const configuredPrize = placementPrizes.find(candidate => candidate.placement === placement)
        const winnerPrize = typeof winner.prize === 'number' && Number.isFinite(winner.prize)
            ? { placement, type: 'USD', value: winner.prize }
            : undefined
        return {
            placement,
            prize: configuredPrize ?? winnerPrize,
            winner,
        }
    })
        .sort((first, second) => first.placement - second.placement)
    const trackHeading = challengeTrackLabel(props.challenge.track)
    const trackLabel = trackHeading === 'QA' ? trackHeading : trackHeading.toLowerCase()
    const showWinnerFinalScores = !!props.memberId && shouldShowFinalSubmissionScores(
        props.challenge,
        winnerSubmissionsResponse.data ?? [],
        [
            ...(projectResultResponse.data ?? []).map(result => result.finalScore),
            ...(winnerReviewSummationResponse.data ?? []).map(result => result.aggregateScore),
        ],
    )
    const rankedWinners = ranked.map(entry => {
        const profile = profilesById.get(String(entry.winner.userId ?? ''))
        const handle = profile?.handle
            ?? entry.winner.handle
            ?? entry.winner.userId
            ?? 'Member'
        const stats = statsByHandle.get(memberHandleKey(handle))
        return {
            ...entry,
            finalScore: showWinnerFinalScores
                ? winnerFinalScore(
                    { ...entry.winner, placement: entry.placement },
                    projectResultResponse.data ?? [],
                    winnerReviewSummationResponse.data ?? [],
                    winnerSubmissionsResponse.data ?? [],
                    aiReviewConfigResponse.data?.mode === 'AI_ONLY',
                )
                : undefined,
            handle,
            profile,
            rating: profile?.maxRating ?? stats?.maxRating?.rating,
            wins: challengeTrackWins(stats, props.challenge.track),
        }
    })
    const remainingWinners = [...rankedWinners.slice(3)]
        .sort((first, second) => {
            if (first.finalScore === undefined && second.finalScore === undefined) {
                return first.placement - second.placement
            }

            if (first.finalScore === undefined) return 1
            if (second.finalScore === undefined) return -1
            const scoreDifference = scoreSortOrder === 'asc'
                ? first.finalScore - second.finalScore
                : second.finalScore - first.finalScore
            return scoreDifference || first.placement - second.placement
        })
    return (
        <section className={styles.winnersSection}>
            <h2>Winners</h2>
            <p>Congratulations to the top members who build outstanding solutions</p>
            <div className={styles.winnersPanel}>
                <div className={styles.podium}>
                    {rankedWinners.slice(0, 3)
                        .map(entry => (
                            <WinnerCard
                                finalScore={entry.finalScore ?? (showWinnerFinalScores ? 0 : undefined)}
                                key={`${entry.placement}-${entry.winner.userId ?? entry.winner.handle ?? 'winner'}`}
                                placement={entry.placement}
                                prize={entry.prize}
                                profile={entry.profile}
                                rating={entry.rating}
                                trackLabel={trackLabel}
                                winner={entry.winner}
                                wins={entry.wins}
                            />
                        ))}
                </div>
                {rankedWinners.length > 3 && (
                    <div className={styles.winnerTable}>
                        <table aria-label='Remaining winners'>
                            <thead>
                                <tr>
                                    <th>Place</th>
                                    <th>Handle</th>
                                    <th>{`${trackHeading} Wins`}</th>
                                    <th>Rating</th>
                                    <SortableColumnHeader
                                        label='Final Score'
                                        onToggle={() => {
                                            setScoreSortOrder(value => (value === 'asc' ? 'desc' : 'asc'))
                                        }}
                                        order={scoreSortOrder}
                                    />
                                </tr>
                            </thead>
                            <tbody>
                                {remainingWinners
                                    .map(entry => {
                                        const isViewer = String(entry.winner.userId ?? '') === props.memberId
                                        const rowKey = `${entry.placement}-`
                                            + `${entry.winner.userId ?? entry.winner.handle ?? 'winner'}`
                                        return (
                                            <tr
                                                className={isViewer ? styles.currentWinnerRow : undefined}
                                                key={rowKey}
                                            >
                                                <td>
                                                    {placementLabel(entry.placement)
                                                        .replace(' Place', '')}
                                                </td>
                                                <td>
                                                    <div className={styles.winnerHandleCell}>
                                                        <MemberHandle
                                                            handle={entry.handle}
                                                            link={!!entry.profile?.handle || !!entry.winner.handle}
                                                            profile={entry.profile}
                                                            rating={entry.rating}
                                                        />
                                                        {isViewer && <span className={styles.winnerYou}>You</span>}
                                                    </div>
                                                </td>
                                                <td>{entry.wins ?? '—'}</td>
                                                <td className={ratingClass(entry.rating)}>{entry.rating ?? '—'}</td>
                                                <td className={styles.winnerTableScore}>
                                                    {formatMarathonFinalScore(entry.finalScore, '-')}
                                                </td>
                                            </tr>
                                        )
                                    })}
                            </tbody>
                        </table>
                    </div>
                )}
                <p className={styles.winnerThanks}>
                    <img alt='' src={winnerThanksIcon} />
                    <strong>Thank you everyone who participated!</strong>
                    Your innovative solutions made this challenge a success.
                </p>
            </div>
        </section>
    )
}

/**
 * Renders the Figma empty My Submissions state for the challenge lifecycle.
 * Completed or cancelled challenges explain that submissions have ended; other
 * closed phases retain a neutral message. Only open submission phases offer upload.
 *
 * @param props owning challenge and optional callback that opens the upload flow.
 * @returns empty-state panel with the Review App handoff and any available upload action.
 * @throws Does not throw.
 */
const MySubmissionsEmpty: FC<{
    challenge: ChallengeOpportunity
    onStartSubmission?: () => void
}> = props => {
    const submissionOpen = challengeSubmissionIsOpen(props.challenge)
    const status = challengeCatalogKey(props.challenge.status)
    const submissionEnded = status === 'completed' || status.startsWith('cancelled')

    return (
        <section className={styles.mySubmissionsEmpty}>
            <div className={`${styles.submissionHeading} ${styles.mySubmissionHeading}`}>
                <div>
                    <h2>My Submissions</h2>
                    <p>Manage your submissions or upload new.</p>
                </div>
                <a
                    className={styles.reviewAppButton}
                    href={challengeReviewAppUrl(props.challenge.id)}
                    rel='noreferrer'
                    target='_blank'
                >
                    Open Review App
                    <IconOutline.ExternalLinkIcon aria-hidden='true' />
                </a>
            </div>
            <EmptyTab
                action={submissionOpen && props.onStartSubmission && (
                    <button onClick={props.onStartSubmission} type='button'>
                        <IconOutline.UploadIcon aria-hidden='true' />
                        Submit a solution
                    </button>
                )}
                icon={<EmptyInfoIcon aria-hidden='true' />}
                title={submissionEnded ? 'Submission phase has ended' : 'You have no submissions yet'}
                text={submissionEnded
                    ? 'This challenge is no longer accepting submissions.'
                    : submissionOpen
                        ? 'Upload a submission to compete in this challenge.'
                        : 'Your submissions will appear here.'}
            />
        </section>
    )
}

/**
 * Renders the authentication handoff for a private member tab.
 *
 * @param props member-facing subject being protected.
 * @returns sign-in callout.
 * @throws Does not throw.
 */
const SignInTab: FC<{ subject: string }> = props => (
    <div className={styles.calloutTab}>
        <IconOutline.LockClosedIcon />
        <h2>{`Sign in to view ${props.subject}`}</h2>
        <a href={authUrlLogin()}>Sign in</a>
    </div>
)

/**
 * Renders a retryable lazy-tab error state.
 *
 * @param props retry callback.
 * @returns error callout.
 * @throws Does not throw.
 */
const TabError: FC<{ onRetry: () => void }> = props => (
    <div className={styles.calloutTab} role='alert'>
        <IconOutline.ExclamationCircleIcon />
        <h2>This section could not be loaded.</h2>
        <button onClick={props.onRetry} type='button'>Try again</button>
    </div>
)

interface EmptyTabProps {
    action?: ReactNode
    icon?: ReactNode
    text: string
    title?: string
}

/**
 * Renders a neutral empty-tab message with an optional icon and in-context action.
 *
 * @param props title, text, optional replacement for the information icon, and optional action.
 * @returns empty-state callout.
 * @throws Does not throw.
 */
const EmptyTab: FC<EmptyTabProps> = props => (
    <div className={styles.emptyTab}>
        {props.icon ?? <IconOutline.InformationCircleIcon />}
        {props.title && <strong>{props.title}</strong>}
        <p>{props.text}</p>
        {props.action}
    </div>
)

export default ChallengeDetailsPage
