import {
    FC,
    MouseEvent as ReactMouseEvent,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
} from 'react'
import {
    useLocation,
    useNavigate,
    useParams,
} from 'react-router-dom'
import classNames from 'classnames'

import { PageWrapper } from '~/apps/review/src/lib/components/PageWrapper'
import { EnvironmentConfig } from '~/config'
import {
    Button,
    IconOutline,
    Tooltip,
} from '~/libs/ui'

import {
    ChallengeStatus,
    ConfirmationModal,
    ErrorMessage,
    LoadingSpinner,
} from '../../../lib/components'
import {
    CHALLENGE_APPROVAL_STATUS,
    CHALLENGE_STATUS,
    IS_TEST_CHALLENGE_METADATA_FIELD,
    REVIEW_APP_URL,
} from '../../../lib/constants'
import { WorkAppContext } from '../../../lib/contexts'
import {
    useFetchChallenge,
    useFetchProject,
    useFetchResourceRoles,
    useFetchResources,
} from '../../../lib/hooks'
import type {
    UseFetchChallengeResult,
    UseFetchProjectResult,
} from '../../../lib/hooks'
import type {
    Resource,
    ResourceRole,
} from '../../../lib/models'
import {
    deleteChallenge,
    patchChallenge,
} from '../../../lib/services'
import {
    canModifyChallenge,
    checkProjectAccess,
    extractErrorMessage,
    getStatusText,
    isChallengeCompletedOrCancelled,
    showErrorToast,
    showSuccessToast,
} from '../../../lib/utils'

import {
    ChallengeEditorForm,
    ResourcesSection,
    SubmissionsSection,
} from './components'
import {
    buildTaskWinnerPayload,
    getAssignedTaskMember,
    getCompleteTaskConfirmationMessage,
    getTaskPrizeAmount,
    isChallengeEditorViewPath,
    isSelfAssignedCopilot,
    shouldShowCompleteTaskAction,
} from './ChallengeEditorPage.utils'
import styles from './ChallengeEditorPage.module.scss'

interface ErrorWithStatus extends Error {
    status?: number
}

type EditorTab = 'details' | 'resources' | 'submissions'

const CANCEL_CHALLENGE_STATUSES: string[] = [
    CHALLENGE_STATUS.CANCELLED_FAILED_REVIEW,
    CHALLENGE_STATUS.CANCELLED_FAILED_SCREENING,
    CHALLENGE_STATUS.CANCELLED_ZERO_SUBMISSIONS,
    CHALLENGE_STATUS.CANCELLED_WINNER_UNRESPONSIVE,
    CHALLENGE_STATUS.CANCELLED_CLIENT_REQUEST,
    CHALLENGE_STATUS.CANCELLED_REQUIREMENTS_INFEASIBLE,
    CHALLENGE_STATUS.CANCELLED_ZERO_REGISTRATIONS,
]

const NO_TASK_ASSIGNEE_MESSAGE = 'Task is not assigned yet'
const MARK_COMPLETE_TOOLTIP_MESSAGE
    = 'This will close the task and generate a payment for the assignee and copilot.'
const PROJECT_ACCESS_DENIED_MESSAGE = 'You don’t have access to this project. Please contact support@topcoder.com.'

interface EditorTabsProps {
    activeTab: EditorTab
    onDetailsTabClick: () => void
    onResourcesTabClick: () => void
    onSubmissionsTabClick: () => void
}

interface CreatedChallengeState {
    id: string
    name?: string
    projectId?: string | number
    status?: string
}

interface ChallengeEditorContentProps {
    activeTab: EditorTab
    canLaunchChallenge: boolean
    challenge: UseFetchChallengeResult['challenge']
    challengeId?: string
    footerCancelAction?: JSX.Element
    isExistingChallenge: boolean
    isLaunchDisabled: boolean
    isReadOnly: boolean
    launchButtonLabel: string
    onChallengeCreated: (challenge: CreatedChallengeState) => void
    onChallengeApprovalStatusChange: (status?: string) => void
    onChallengeStatusChange: (status?: string) => void
    onLaunchOpen: () => void
    onRegisterLaunchAction: (action: (() => Promise<void>) | undefined) => void
    onSavingChange: (isSaving: boolean) => void
    projectId?: string
}

interface ChallengeEditorBodyProps {
    activeTab: EditorTab
    canLaunchChallenge: boolean
    challengeId?: string
    challengeResult: UseFetchChallengeResult
    footerCancelAction?: JSX.Element
    isProjectAccessDenied: boolean
    isProjectAccessLoading: boolean
    isExistingChallenge: boolean
    isLaunchDisabled: boolean
    isReadOnly: boolean
    launchButtonLabel: string
    onChallengeCreated: (challenge: CreatedChallengeState) => void
    onChallengeApprovalStatusChange: (status?: string) => void
    onChallengeStatusChange: (status?: string) => void
    onLaunchOpen: () => void
    onDetailsTabClick: () => void
    onRegisterLaunchAction: (action: (() => Promise<void>) | undefined) => void
    onResourcesTabClick: () => void
    onRetry: () => void
    onSavingChange: (isSaving: boolean) => void
    onSubmissionsTabClick: () => void
    projectId?: string
}

interface ChallengeQuickLinksProps {
    challenge: UseFetchChallengeResult['challenge']
}

interface ChallengeProjectAccessParams {
    hasChallengeProjectMismatch: boolean
    isProjectLoading: boolean
    project?: UseFetchProjectResult['project']
    projectError?: Error
    projectId?: string
    userId?: number | string
    userRoles: string[]
}

interface ChallengeProjectAccessState {
    isDenied: boolean
    isLoading: boolean
}

interface ChallengeResourceAccessState {
    canRead: boolean
    canWrite: boolean
}

/**
 * Normalizes a project identifier from route, challenge, or created challenge data.
 *
 * @param projectId project id value that may be a number, string, or absent.
 * @returns trimmed project id text when present; otherwise `undefined`.
 */
function normalizeProjectId(projectId: number | string | undefined): string | undefined {
    if (projectId === undefined || projectId === null) {
        return undefined
    }

    const normalizedProjectId = String(projectId)
        .trim()

    return normalizedProjectId || undefined
}

/**
 * Normalizes a user identifier for challenge resource membership comparisons.
 *
 * @param userId user id from auth context or a resource API payload.
 * @returns trimmed user id text when present; otherwise an empty string.
 * @throws Does not throw.
 */
function normalizeUserId(userId: number | string | undefined): string {
    if (userId === undefined || userId === null) {
        return ''
    }

    return String(userId)
        .trim()
}

/**
 * Resolves challenge-level read and write access from the current user's resource roles.
 *
 * @param resources resources assigned on the challenge.
 * @param resourceRoles resource role metadata, including read and write flags.
 * @param userId current user id from the work app context.
 * @returns read/write access flags granted by active challenge resource roles.
 * @throws Does not throw.
 */
function resolveChallengeResourceAccess(
    resources: Resource[],
    resourceRoles: ResourceRole[],
    userId: number | string | undefined,
): ChallengeResourceAccessState {
    const normalizedUserId = normalizeUserId(userId)

    if (!normalizedUserId) {
        return {
            canRead: false,
            canWrite: false,
        }
    }

    const userResourceRoleIds = new Set(resources
        .filter(resource => normalizeUserId(resource.memberId) === normalizedUserId)
        .map(resource => resource.roleId))

    return resourceRoles.reduce<ChallengeResourceAccessState>((accessState, resourceRole) => {
        if (!userResourceRoleIds.has(resourceRole.id) || resourceRole.isActive === false) {
            return accessState
        }

        return {
            canRead: accessState.canRead || resourceRole.fullReadAccess === true,
            canWrite: accessState.canWrite || resourceRole.fullWriteAccess === true,
        }
    }, {
        canRead: false,
        canWrite: false,
    })
}

/**
 * Resolves whether challenge editor content can render for a project-owned challenge.
 *
 * @param params project lookup, route/challenge ownership, and caller identity state.
 * @returns loading and denied flags used to hide challenge details until access is confirmed.
 */
function resolveChallengeProjectAccess(
    params: ChallengeProjectAccessParams,
): ChallengeProjectAccessState {
    if (!params.projectId) {
        return {
            isDenied: params.hasChallengeProjectMismatch,
            isLoading: false,
        }
    }

    if (params.isProjectLoading) {
        return {
            isDenied: false,
            isLoading: true,
        }
    }

    const hasProjectAccess = checkProjectAccess(
        params.userRoles,
        params.userId,
        params.project,
    )

    return {
        isDenied: params.hasChallengeProjectMismatch
            || !!params.projectError
            || !hasProjectAccess,
        isLoading: false,
    }
}

function getErrorMessage(error: Error | undefined): string {
    if (!error) {
        return 'Something went wrong while loading the challenge.'
    }

    const typedError = error as ErrorWithStatus

    if (typedError.status === 404) {
        return 'Challenge not found.'
    }

    return typedError.message || 'Something went wrong while loading the challenge.'
}

function normalizeStatus(status: string | undefined): string {
    return (status || '')
        .trim()
        .toUpperCase()
}

function isBudgetApprovedForLaunch(approvalStatus: string | undefined): boolean {
    return normalizeStatus(approvalStatus) === CHALLENGE_APPROVAL_STATUS.APPROVED
}

function getTabClassName(activeTab: EditorTab, tab: EditorTab): string {
    return activeTab === tab
        ? `${styles.tabButton} ${styles.activeTabButton}`
        : styles.tabButton
}

function shouldShowLaunchAction(
    isExistingChallenge: boolean,
    activeTab: EditorTab,
    challengeStatus: string | undefined,
    hasLaunchAction: boolean,
): boolean {
    return isExistingChallenge
        && activeTab === 'details'
        && challengeStatus === CHALLENGE_STATUS.DRAFT
        && hasLaunchAction
}

function shouldShowCancelAction(
    isEditMode: boolean,
    isExistingChallenge: boolean,
    activeTab: EditorTab,
    challengeStatus: string | undefined,
): boolean {
    const normalizedStatus = (challengeStatus || '')
        .trim()
        .toUpperCase()

    const isDraftChallenge = normalizedStatus === CHALLENGE_STATUS.DRAFT
    const isActiveChallenge = normalizedStatus === CHALLENGE_STATUS.ACTIVE

    return activeTab === 'details'
        && (
            (isExistingChallenge && isDraftChallenge)
            || (isEditMode && isActiveChallenge)
        )
}

function shouldShowDeleteAction(
    isEditableOrCreatedChallenge: boolean,
    isPersistedTestChallenge: boolean,
    challengeStatus: string | undefined,
): boolean {
    const normalizedStatus = (challengeStatus || '')
        .trim()
        .toUpperCase()

    return (
        isPersistedTestChallenge
        && isChallengeCompletedOrCancelled(normalizedStatus)
    )
        || (
            isEditableOrCreatedChallenge
            && normalizedStatus === CHALLENGE_STATUS.NEW
        )
}

function useResolvedChallengeStatus(
    challengeId: string | undefined,
    fetchedChallengeStatus: string | undefined,
    shouldResetChallengeStatus: boolean,
): [
    string | undefined,
    (status?: string) => void,
] {
    const [challengeStatus, setChallengeStatus] = useState<string | undefined>()
    const lastFetchedChallengeStatusRef = useRef<string | undefined>()

    useEffect(() => {
        lastFetchedChallengeStatusRef.current = undefined
        setChallengeStatus(undefined)
    }, [challengeId])

    useEffect(() => {
        if (!shouldResetChallengeStatus) {
            return
        }

        lastFetchedChallengeStatusRef.current = undefined
        setChallengeStatus(undefined)
    }, [shouldResetChallengeStatus])

    useEffect(() => {
        if (
            !fetchedChallengeStatus
            || fetchedChallengeStatus === lastFetchedChallengeStatusRef.current
        ) {
            return
        }

        lastFetchedChallengeStatusRef.current = fetchedChallengeStatus
        setChallengeStatus(fetchedChallengeStatus)
    }, [fetchedChallengeStatus])

    const handleChallengeStatusChange = useCallback((status?: string): void => {
        setChallengeStatus(status)
    }, [])

    return [
        challengeStatus || fetchedChallengeStatus,
        handleChallengeStatusChange,
    ]
}

function formatCancelStatusLabel(status: string): string {
    function capitalizeWord(word: string): string {
        if (!word) {
            return ''
        }

        const firstCharacter = word.charAt(0)
        const uppercaseFirstCharacter = firstCharacter.toUpperCase()

        return `${uppercaseFirstCharacter}${word.slice(1)}`
    }

    return status
        .trim()
        .toLowerCase()
        .split('_')
        .filter(Boolean)
        .map(capitalizeWord)
        .join(' ')
}

function getCancelConfirmationMessage(
    challengeName: string,
    statusLabel: string,
): string {
    return `Do you want to cancel challenge ${challengeName} with status ${statusLabel}?`
}

function getChallengeEditorPageTitle(
    challengeId: string | undefined,
    isViewMode: boolean,
    challengeName: string | undefined,
): string {
    if (!challengeId) {
        return 'Create Challenge'
    }

    return isViewMode
        ? `View ${challengeName || 'Challenge'}`
        : `Edit ${challengeName || 'Challenge'}`
}

function getChallengesListPath(projectId?: string): string {
    return projectId
        ? `/projects/${projectId}/challenges`
        : '/challenges'
}

interface CancelChallengeActionProps {
    challengeId: string
    challengeName: string
    menuAlign?: 'end' | 'start'
    onCancelled: () => void
}

const CancelChallengeAction: FC<CancelChallengeActionProps> = (
    props: CancelChallengeActionProps,
) => {
    const [isCancelling, setIsCancelling] = useState<boolean>(false)
    const [showCancelMenu, setShowCancelMenu] = useState<boolean>(false)
    const [showCancelModal, setShowCancelModal] = useState<boolean>(false)
    const [selectedCancelStatus, setSelectedCancelStatus] = useState<string | undefined>()
    // eslint-disable-next-line unicorn/no-null
    const cancelActionRef = useRef<HTMLDivElement>(null)
    const challengeId: string = props.challengeId
    const challengeName: string = props.challengeName
    const onCancelled: () => void = props.onCancelled

    const selectedCancelStatusLabel = selectedCancelStatus
        ? formatCancelStatusLabel(selectedCancelStatus)
        : ''
    const handleCancelMenuToggle = useCallback((): void => {
        if (isCancelling) {
            return
        }

        setShowCancelMenu(current => !current)
    }, [isCancelling])
    const handleCancelStatusSelect = useCallback((event: ReactMouseEvent<HTMLButtonElement>): void => {
        const selectedStatus = event.currentTarget.dataset.status
        if (!selectedStatus) {
            return
        }

        setSelectedCancelStatus(selectedStatus)
        setShowCancelMenu(false)
        setShowCancelModal(true)
    }, [])
    const handleCancelModalClose = useCallback((): void => {
        if (isCancelling) {
            return
        }

        setShowCancelModal(false)
    }, [isCancelling])
    const handleCancelConfirm = useCallback(async (): Promise<void> => {
        if (isCancelling || !selectedCancelStatus) {
            return
        }

        setIsCancelling(true)

        try {
            await patchChallenge(challengeId, {
                status: selectedCancelStatus,
            })
            showSuccessToast('Challenge cancelled successfully')
            setShowCancelModal(false)
            onCancelled()
        } catch (error) {
            const errorMessage = error instanceof Error
                ? error.message
                : 'Failed to cancel challenge'
            showErrorToast(errorMessage)
        } finally {
            setIsCancelling(false)
        }
    }, [
        challengeId,
        isCancelling,
        onCancelled,
        selectedCancelStatus,
    ])
    const handleCancelConfirmClick = useCallback((): void => {
        handleCancelConfirm()
            .catch(() => undefined)
    }, [handleCancelConfirm])

    useEffect(() => {
        if (!showCancelMenu) {
            return () => undefined
        }

        function handleDocumentClick(event: MouseEvent): void {
            if (!cancelActionRef.current) {
                return
            }

            if (!cancelActionRef.current.contains(event.target as Node)) {
                setShowCancelMenu(false)
            }
        }

        document.addEventListener('mousedown', handleDocumentClick)
        return () => {
            document.removeEventListener('mousedown', handleDocumentClick)
        }
    }, [showCancelMenu])

    return (
        <>
            <div className={styles.cancelAction} ref={cancelActionRef}>
                <Button
                    disabled={isCancelling}
                    label={isCancelling
                        ? 'Cancelling...'
                        : 'Cancel'}
                    onClick={handleCancelMenuToggle}
                    secondary
                    size='lg'
                    type='button'
                />
                {showCancelMenu
                    ? (
                        <div
                            className={classNames(styles.cancelMenu, {
                                [styles.cancelMenuStart]: props.menuAlign === 'start',
                            })}
                        >
                            {CANCEL_CHALLENGE_STATUSES.map(status => (
                                <button
                                    key={status}
                                    className={styles.cancelMenuItem}
                                    data-status={status}
                                    onClick={handleCancelStatusSelect}
                                    type='button'
                                >
                                    {formatCancelStatusLabel(status)}
                                </button>
                            ))}
                        </div>
                    )
                    : undefined}
            </div>
            {showCancelModal && selectedCancelStatus
                ? (
                    <ConfirmationModal
                        cancelText='Back'
                        confirmButtonDanger
                        confirmDisabled={isCancelling}
                        confirmText={isCancelling
                            ? 'Cancelling...'
                            : 'Confirm'}
                        message={getCancelConfirmationMessage(
                            challengeName,
                            selectedCancelStatusLabel,
                        )}
                        onCancel={handleCancelModalClose}
                        onConfirm={handleCancelConfirmClick}
                        title='Cancel Challenge'
                    />
                )
                : undefined}
        </>
    )
}

interface CompleteTaskActionProps {
    challenge: NonNullable<UseFetchChallengeResult['challenge']>
    challengeId: string
    onCompleted: () => void
}

const CompleteTaskAction = (
    props: CompleteTaskActionProps,
): JSX.Element => {
    const [isCompleting, setIsCompleting] = useState<boolean>(false)
    const [showCompleteModal, setShowCompleteModal] = useState<boolean>(false)
    const challenge: NonNullable<UseFetchChallengeResult['challenge']> = props.challenge
    const challengeId: string = props.challengeId
    const onCompleted: () => void = props.onCompleted
    const workAppContext = useContext(WorkAppContext)
    const resourcesResult = useFetchResources(challengeId)
    const resourceRolesResult = useFetchResourceRoles()
    const assignedTaskMember = getAssignedTaskMember(
        challenge,
        resourcesResult.resources,
        resourceRolesResult.resourceRoles,
    )
    const taskPrizeAmount = getTaskPrizeAmount(challenge.prizeSets)
    const isHiddenForSelfAssignedCopilot = isSelfAssignedCopilot(
        workAppContext,
        assignedTaskMember,
    )

    const handleCompleteOpen = useCallback((): void => {
        if (isCompleting || !assignedTaskMember) {
            return
        }

        setShowCompleteModal(true)
    }, [
        assignedTaskMember,
        isCompleting,
    ])
    const handleCompleteCancel = useCallback((): void => {
        if (isCompleting) {
            return
        }

        setShowCompleteModal(false)
    }, [isCompleting])
    const handleCompleteConfirm = useCallback(async (): Promise<void> => {
        if (isCompleting || !assignedTaskMember) {
            return
        }

        setIsCompleting(true)

        try {
            await patchChallenge(challengeId, {
                status: CHALLENGE_STATUS.COMPLETED,
                winners: buildTaskWinnerPayload(assignedTaskMember),
            })
            showSuccessToast('Task closed successfully')
            setShowCompleteModal(false)
            onCompleted()
        } catch (error) {
            showErrorToast(extractErrorMessage(error, 'Unable to close the task'))
        } finally {
            setIsCompleting(false)
        }
    }, [
        assignedTaskMember,
        challengeId,
        isCompleting,
        onCompleted,
    ])
    const handleCompleteConfirmClick = useCallback((): void => {
        handleCompleteConfirm()
            .catch(() => undefined)
    }, [handleCompleteConfirm])
    const isLoadingAssignee = resourcesResult.isLoading && !assignedTaskMember
    const completeButton = (
        <div>
            <Button
                disabled={isCompleting || !assignedTaskMember || isLoadingAssignee}
                label={isCompleting
                    ? 'Completing...'
                    : 'Mark Complete'}
                onClick={handleCompleteOpen}
                secondary
                size='lg'
                type='button'
            />
        </div>
    )
    const tooltipContent = assignedTaskMember
        ? MARK_COMPLETE_TOOLTIP_MESSAGE
        : (
            isLoadingAssignee
                ? undefined
                : NO_TASK_ASSIGNEE_MESSAGE
        )

    if (isHiddenForSelfAssignedCopilot) {
        return <></>
    }

    return (
        <>
            {tooltipContent
                ? (
                    <Tooltip content={tooltipContent}>
                        {completeButton}
                    </Tooltip>
                )
                : completeButton}
            {showCompleteModal && assignedTaskMember
                ? (
                    <ConfirmationModal
                        cancelText='Cancel'
                        confirmDisabled={isCompleting}
                        confirmText={isCompleting
                            ? 'Completing...'
                            : 'Confirm'}
                        message={getCompleteTaskConfirmationMessage(
                            challenge.name,
                            taskPrizeAmount,
                            assignedTaskMember,
                        )}
                        onCancel={handleCompleteCancel}
                        onConfirm={handleCompleteConfirmClick}
                        title='Complete Task Confirmation'
                    />
                )
                : undefined}
        </>
    )
}

interface RenderHeaderActionParams {
    canCancelChallenge: boolean
    canEditChallenge: boolean
    canCompleteTask: boolean
    canDeleteChallenge: boolean
    canLaunchChallenge: boolean
    challenge?: UseFetchChallengeResult['challenge']
    challengeId?: string
    challengeQuickLinks?: JSX.Element
    challengeName: string
    isDeleting: boolean
    isLaunchDisabled: boolean
    isLaunching: boolean
    isSaving: boolean
    onChallengeUpdated: () => void
    onDeleteOpen: () => void
    onEditOpen: () => void
    onLaunchOpen: () => void
}

function renderHeaderAction(params: RenderHeaderActionParams): JSX.Element | undefined {
    const actions: JSX.Element[] = []

    if (params.canEditChallenge) {
        actions.push(
            <Button
                key='edit'
                label='Edit'
                onClick={params.onEditOpen}
                secondary
                size='lg'
                type='button'
            />,
        )
    }

    if (params.canLaunchChallenge) {
        actions.push(
            <Button
                key='launch'
                disabled={params.isLaunchDisabled}
                label={params.isLaunching
                    ? 'Launching...'
                    : 'Launch'}
                onClick={params.onLaunchOpen}
                primary
                size='lg'
                type='button'
            />,
        )
    }

    if (params.canCancelChallenge && params.challengeId) {
        actions.push(
            <CancelChallengeAction
                key='cancel'
                challengeId={params.challengeId}
                challengeName={params.challengeName}
                onCancelled={params.onChallengeUpdated}
            />,
        )
    }

    if (params.canCompleteTask && params.challengeId && params.challenge) {
        actions.push(
            <CompleteTaskAction
                key='complete'
                challenge={params.challenge}
                challengeId={params.challengeId}
                onCompleted={params.onChallengeUpdated}
            />,
        )
    }

    if (params.canDeleteChallenge) {
        actions.push(
            <Button
                key='delete'
                disabled={params.isDeleting}
                label={params.isDeleting
                    ? 'Deleting...'
                    : 'Delete'}
                onClick={params.onDeleteOpen}
                primary
                size='md'
                type='button'
                variant='danger'
            />,
        )
    }

    return actions.length > 0 || params.challengeQuickLinks
        ? (
            <div className={styles.headerActions}>
                {params.challengeQuickLinks}
                {actions}
            </div>
        )
        : undefined
}

interface RenderLaunchModalParams {
    canLaunchChallenge: boolean
    challengeName: string
    isLaunching: boolean
    onLaunchCancel: () => void
    onLaunchConfirmClick: () => void
    showLaunchModal: boolean
}

function renderLaunchModal(params: RenderLaunchModalParams): JSX.Element | undefined {
    if (!params.canLaunchChallenge || !params.showLaunchModal) {
        return undefined
    }

    return (
        <ConfirmationModal
            cancelText='Cancel'
            confirmDisabled={params.isLaunching}
            confirmText={params.isLaunching
                ? 'Launching...'
                : 'Launch'}
            message={
                `Are you ready to launch challenge ${params.challengeName}?

Prizes and copilot fees are locked after launch. Contact the Project Manager for any updates post-launch.`
            }
            onCancel={params.onLaunchCancel}
            onConfirm={params.onLaunchConfirmClick}
            title='Launch Challenge'
        />
    )
}

interface RenderDeleteModalParams {
    canDeleteChallenge: boolean
    challengeName: string
    isDeleting: boolean
    onDeleteCancel: () => void
    onDeleteConfirmClick: () => void
    showDeleteModal: boolean
}

function renderDeleteModal(params: RenderDeleteModalParams): JSX.Element | undefined {
    if (!params.canDeleteChallenge || !params.showDeleteModal) {
        return undefined
    }

    return (
        <ConfirmationModal
            cancelText='Cancel'
            confirmButtonDanger
            confirmDisabled={params.isDeleting}
            confirmText={params.isDeleting
                ? 'Deleting...'
                : 'Delete'}
            message={`Do you want to delete "${params.challengeName}"?`}
            onCancel={params.onDeleteCancel}
            onConfirm={params.onDeleteConfirmClick}
            title='Confirm Delete'
        />
    )
}

function renderTitleAction(
    isExistingChallenge: boolean,
    challengeStatus: string | undefined,
): JSX.Element | undefined {
    const statusPill = isExistingChallenge && challengeStatus
        ? (
            <ChallengeStatus
                status={challengeStatus}
                statusText={getStatusText(challengeStatus)}
            />
        )
        : undefined

    if (!statusPill) {
        return undefined
    }

    return (
        <div className={styles.titleAction}>
            {statusPill}
        </div>
    )
}

const EditorTabs: FC<EditorTabsProps> = (props: EditorTabsProps) => (
    <div className={styles.tabs}>
        <button
            className={getTabClassName(props.activeTab, 'details')}
            onClick={props.onDetailsTabClick}
            type='button'
        >
            Details
        </button>
        <button
            className={getTabClassName(props.activeTab, 'resources')}
            onClick={props.onResourcesTabClick}
            type='button'
        >
            Resources
        </button>
        <button
            className={getTabClassName(props.activeTab, 'submissions')}
            onClick={props.onSubmissionsTabClick}
            type='button'
        >
            Submissions
        </button>
    </div>
)

const ChallengeEditorContent: FC<ChallengeEditorContentProps> = (
    props: ChallengeEditorContentProps,
) => {
    const isEditMode = props.isExistingChallenge && !props.isReadOnly

    if (!props.isExistingChallenge || props.activeTab === 'details') {
        return (
            <ChallengeEditorForm
                canLaunchChallenge={props.canLaunchChallenge}
                challenge={props.challenge}
                footerCancelAction={props.footerCancelAction}
                isLaunchDisabled={props.isLaunchDisabled}
                isEditMode={isEditMode}
                isReadOnly={props.isReadOnly}
                launchButtonLabel={props.launchButtonLabel}
                onChallengeCreated={props.onChallengeCreated}
                onChallengeApprovalStatusChange={props.onChallengeApprovalStatusChange}
                onChallengeStatusChange={props.onChallengeStatusChange}
                onLaunchOpen={props.onLaunchOpen}
                onRegisterLaunchAction={props.onRegisterLaunchAction}
                onSavingChange={props.onSavingChange}
                projectId={props.projectId}
            />
        )
    }

    if (props.activeTab === 'resources' && props.challenge && props.challengeId) {
        return (
            <ResourcesSection
                challenge={props.challenge}
                challengeId={props.challengeId}
            />
        )
    }

    if (props.activeTab === 'submissions' && props.challenge && props.challengeId) {
        return (
            <SubmissionsSection
                challenge={props.challenge}
                challengeId={props.challengeId}
            />
        )
    }

    return (
        <ChallengeEditorForm
            canLaunchChallenge={props.canLaunchChallenge}
            challenge={props.challenge}
            footerCancelAction={props.footerCancelAction}
            isLaunchDisabled={props.isLaunchDisabled}
            isEditMode={isEditMode}
            isReadOnly={props.isReadOnly}
            launchButtonLabel={props.launchButtonLabel}
            onChallengeCreated={props.onChallengeCreated}
            onChallengeApprovalStatusChange={props.onChallengeApprovalStatusChange}
            onChallengeStatusChange={props.onChallengeStatusChange}
            onLaunchOpen={props.onLaunchOpen}
            onRegisterLaunchAction={props.onRegisterLaunchAction}
            onSavingChange={props.onSavingChange}
            projectId={props.projectId}
        />
    )
}

const ChallengeEditorBody: FC<ChallengeEditorBodyProps> = (
    props: ChallengeEditorBodyProps,
) => {
    if (props.isProjectAccessLoading) {
        return <LoadingSpinner />
    }

    if (props.isProjectAccessDenied) {
        return <ErrorMessage message={PROJECT_ACCESS_DENIED_MESSAGE} />
    }

    if (props.challengeResult.isLoading) {
        return <LoadingSpinner />
    }

    if (props.challengeResult.isError) {
        return (
            <ErrorMessage
                message={getErrorMessage(props.challengeResult.error)}
                onRetry={props.onRetry}
            />
        )
    }

    return (
        <>
            {props.isExistingChallenge
                ? (
                    <EditorTabs
                        activeTab={props.activeTab}
                        onDetailsTabClick={props.onDetailsTabClick}
                        onResourcesTabClick={props.onResourcesTabClick}
                        onSubmissionsTabClick={props.onSubmissionsTabClick}
                    />
                )
                : undefined}
            <ChallengeEditorContent
                activeTab={props.activeTab}
                canLaunchChallenge={props.canLaunchChallenge}
                challenge={props.challengeResult.challenge}
                challengeId={props.challengeId}
                footerCancelAction={props.footerCancelAction}
                isExistingChallenge={props.isExistingChallenge}
                isLaunchDisabled={props.isLaunchDisabled}
                isReadOnly={props.isReadOnly}
                launchButtonLabel={props.launchButtonLabel}
                onChallengeCreated={props.onChallengeCreated}
                onChallengeApprovalStatusChange={props.onChallengeApprovalStatusChange}
                onChallengeStatusChange={props.onChallengeStatusChange}
                onLaunchOpen={props.onLaunchOpen}
                onRegisterLaunchAction={props.onRegisterLaunchAction}
                onSavingChange={props.onSavingChange}
                projectId={props.projectId}
            />
        </>
    )
}

function renderChallengeQuickLinks(
    props: ChallengeQuickLinksProps,
): JSX.Element | undefined {
    const resolvedChallengeId = props.challenge?.id

    if (!resolvedChallengeId) {
        return undefined
    }

    const reviewLink = `${REVIEW_APP_URL}/active-challenges/${resolvedChallengeId}/challenge-details`
    const forumLink = props.challenge?.discussions?.find(discussion => !!discussion.url)?.url
    const challengeLink
        = `${EnvironmentConfig.TOPCODER_URL}/opportunities/challenge/${encodeURIComponent(resolvedChallengeId)}`

    return (
        <div className={styles.quickLinks}>
            <a
                className={styles.quickLink}
                href={challengeLink}
                rel='noopener noreferrer'
                target='_blank'
            >
                Challenge
                <IconOutline.ExternalLinkIcon className={styles.quickLinkIcon} />
            </a>
            <a
                className={styles.quickLink}
                href={reviewLink}
                rel='noopener noreferrer'
                target='_blank'
            >
                Review
                <IconOutline.ExternalLinkIcon className={styles.quickLinkIcon} />
            </a>
            {forumLink
                ? (
                    <a
                        className={styles.quickLink}
                        href={forumLink}
                        rel='noopener noreferrer'
                        target='_blank'
                    >
                        Forum
                        <IconOutline.ExternalLinkIcon className={styles.quickLinkIcon} />
                    </a>
                )
                : undefined}
        </div>
    )
}

// eslint-disable-next-line complexity
export const ChallengeEditorPage: FC = () => {
    const location = useLocation()
    const navigate = useNavigate()
    const params: Readonly<{ challengeId?: string; projectId?: string }>
        = useParams<'challengeId' | 'projectId'>()
    const challengeId = params.challengeId
    const routeProjectId = normalizeProjectId(params.projectId)

    const isExistingChallenge = !!challengeId
    const isViewMode = isChallengeEditorViewPath(location.pathname)
    const isEditMode = isExistingChallenge && !isViewMode
    const [activeTab, setActiveTab] = useState<EditorTab>('details')
    const [isDeleting, setIsDeleting] = useState<boolean>(false)
    const [isLaunching, setIsLaunching] = useState<boolean>(false)
    const [isSavingChallenge, setIsSavingChallenge] = useState<boolean>(false)
    const [challengeApprovalStatus, setChallengeApprovalStatus] = useState<string | undefined>()
    const [launchAction, setLaunchAction] = useState<(() => Promise<void>) | undefined>()
    const [createdChallenge, setCreatedChallenge] = useState<CreatedChallengeState | undefined>()
    const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false)
    const [showLaunchModal, setShowLaunchModal] = useState<boolean>(false)
    const workAppContext = useContext(WorkAppContext)
    const routeProjectResult: UseFetchProjectResult = useFetchProject(routeProjectId)
    const challengeResult: UseFetchChallengeResult = useFetchChallenge(challengeId)
    const [
        challengeStatus,
        handleChallengeStatusChange,
    ] = useResolvedChallengeStatus(
        challengeId,
        challengeResult.challenge?.status,
        isExistingChallenge
            && (
                challengeResult.isError
                || (!challengeResult.isLoading && !challengeResult.challenge)
            ),
    )
    const handleRetry = useCallback((): void => {
        challengeResult.mutate()
            .catch(() => undefined)
    }, [challengeResult])
    const handleDetailsTabClick = useCallback((): void => {
        setActiveTab('details')
    }, [])
    const handleResourcesTabClick = useCallback((): void => {
        setActiveTab('resources')
    }, [])
    const handleSubmissionsTabClick = useCallback((): void => {
        setActiveTab('submissions')
    }, [])
    const handleRegisterLaunchAction = useCallback(
        (action: (() => Promise<void>) | undefined): void => {
            setLaunchAction(() => action)
        },
        [],
    )
    const handleChallengeCreated = useCallback((challenge: CreatedChallengeState): void => {
        setCreatedChallenge(challenge)
        handleChallengeStatusChange(challenge.status)
    }, [handleChallengeStatusChange])

    const challengeProjectId = normalizeProjectId(challengeResult.challenge?.projectId)
    const createdChallengeProjectId = normalizeProjectId(createdChallenge?.projectId)
    const challengeProjectResult: UseFetchProjectResult = useFetchProject(
        routeProjectId
            ? undefined
            : challengeProjectId,
    )
    const projectId = routeProjectId || challengeProjectId || createdChallengeProjectId
    const persistedChallengeId = challengeId || createdChallenge?.id
    const isCreatedChallenge = !isExistingChallenge && !!createdChallenge?.id
    const challengesListPath = getChallengesListPath(projectId)
    const editChallengePath = challengeId
        ? (
            projectId
                ? `/projects/${encodeURIComponent(projectId)}/challenges/${encodeURIComponent(challengeId)}/edit`
                : `/challenges/${encodeURIComponent(challengeId)}/edit`
        )
        : undefined

    useEffect(() => {
        if (isExistingChallenge && !isViewMode) {
            return
        }

        setActiveTab('details')
    }, [
        challengeId,
        isExistingChallenge,
        isViewMode,
    ])
    useEffect(() => {
        setIsSavingChallenge(false)
    }, [challengeId])
    useEffect(() => {
        if (challengeId) {
            setCreatedChallenge(undefined)
            setChallengeApprovalStatus(undefined)
        }
    }, [challengeId])

    const hasSuccessfulCurrentChallengeFetch = !isExistingChallenge
        || (
            !challengeResult.isError
            && !challengeResult.isLoading
            && !!challengeResult.challenge
        )
    const currentChallenge = hasSuccessfulCurrentChallengeFetch
        ? challengeResult.challenge
        : undefined
    const effectiveChallengeStatus = challengeStatus
        || createdChallenge?.status
        || currentChallenge?.status
    const headerChallenge = currentChallenge
        ? {
            ...currentChallenge,
            status: effectiveChallengeStatus || currentChallenge.status,
        }
        : undefined
    const canLaunchChallenge = shouldShowLaunchAction(
        isExistingChallenge,
        activeTab,
        effectiveChallengeStatus,
        !!launchAction,
    )
    const canCancelChallenge = shouldShowCancelAction(
        isEditMode,
        isExistingChallenge,
        activeTab,
        effectiveChallengeStatus,
    )
    const canCompleteTask = shouldShowCompleteTaskAction(
        isExistingChallenge,
        activeTab,
        headerChallenge,
    )
    const isBudgetApproved = isBudgetApprovedForLaunch(
        challengeApprovalStatus || headerChallenge?.approvalStatus,
    )
    const requiresBudgetApproval = headerChallenge?.funChallenge !== true
    const isLaunchDisabled = isLaunching
        || isSavingChallenge
        || (requiresBudgetApproval && !isBudgetApproved)
    const handleSavingChange = useCallback((isSaving: boolean): void => {
        setIsSavingChallenge(isSaving)
    }, [])
    const handleChallengeApprovalStatusChange = useCallback((status?: string): void => {
        setChallengeApprovalStatus(status)
    }, [])
    const handleLaunchOpen = useCallback((): void => {
        if (isLaunchDisabled) {
            return
        }

        setShowLaunchModal(true)
    }, [
        isLaunchDisabled,
    ])
    const launchChallengeName = challengeResult.challenge?.name || 'Challenge'
    const handleLaunchCancel = useCallback((): void => {
        if (isLaunching) {
            return
        }

        setShowLaunchModal(false)
    }, [isLaunching])
    const handleLaunchConfirm = useCallback(async (): Promise<void> => {
        if (!launchAction || isLaunching) {
            return
        }

        setIsLaunching(true)

        try {
            await launchAction()
            setShowLaunchModal(false)
            challengeResult.mutate()
                .catch(() => undefined)
        } catch {
            // launch action already surfaces validation and API errors
        } finally {
            setIsLaunching(false)
        }
    }, [
        challengeResult,
        isLaunching,
        launchAction,
    ])
    const handleLaunchConfirmClick = useCallback((): void => {
        handleLaunchConfirm()
            .catch(() => undefined)
    }, [handleLaunchConfirm])
    const handleChallengeUpdated = useCallback((): void => {
        challengeResult.mutate()
            .catch(() => undefined)
    }, [challengeResult])
    const handleDeleteOpen = useCallback((): void => {
        if (isDeleting || !persistedChallengeId) {
            return
        }

        setShowDeleteModal(true)
    }, [isDeleting, persistedChallengeId])
    const handleDeleteCancel = useCallback((): void => {
        if (isDeleting) {
            return
        }

        setShowDeleteModal(false)
    }, [isDeleting])
    const deleteChallengeName = challengeResult.challenge?.name
        || createdChallenge?.name
        || 'this challenge'
    const handleDeleteConfirm = useCallback(async (): Promise<void> => {
        if (isDeleting || !persistedChallengeId) {
            return
        }

        setIsDeleting(true)

        try {
            await deleteChallenge(persistedChallengeId)
            showSuccessToast('Challenge deleted successfully')
            setShowDeleteModal(false)
            navigate(challengesListPath)
        } catch (error) {
            showErrorToast(extractErrorMessage(error, 'Failed to delete challenge'))
        } finally {
            setIsDeleting(false)
        }
    }, [
        challengesListPath,
        isDeleting,
        navigate,
        persistedChallengeId,
    ])
    const handleDeleteConfirmClick = useCallback((): void => {
        handleDeleteConfirm()
            .catch(() => undefined)
    }, [handleDeleteConfirm])
    const handleEditOpen = useCallback((): void => {
        if (!editChallengePath) {
            return
        }

        navigate(editChallengePath)
    }, [editChallengePath, navigate])
    const projectAccessResult = routeProjectId
        ? routeProjectResult
        : challengeProjectResult
    const hasChallengeProjectMismatch = !!routeProjectId
        && !!challengeProjectId
        && routeProjectId !== challengeProjectId
    const baseProjectAccessState = resolveChallengeProjectAccess({
        hasChallengeProjectMismatch,
        isProjectLoading: projectAccessResult.isLoading,
        project: projectAccessResult.project,
        projectError: projectAccessResult.error,
        projectId,
        userId: workAppContext.loginUserInfo?.userId,
        userRoles: workAppContext.userRoles,
    })
    const shouldResolveChallengeResourceAccess = isExistingChallenge
        && baseProjectAccessState.isDenied
        && !hasChallengeProjectMismatch
        && !!challengeId
    const shouldFetchChallengeResources = isExistingChallenge
        && !hasChallengeProjectMismatch
        && !!challengeId
        && !!challengeResult.challenge
    const resourcesResult = useFetchResources(
        shouldFetchChallengeResources
            ? challengeId
            : undefined,
    )
    const resourceRolesResult = useFetchResourceRoles()
    const challengeResourceAccess = resolveChallengeResourceAccess(
        resourcesResult.resources,
        resourceRolesResult.resourceRoles,
        workAppContext.loginUserInfo?.userId,
    )
    const hasChallengeResourceRouteAccess = isViewMode
        ? challengeResourceAccess.canRead
        : challengeResourceAccess.canWrite
    const isChallengeResourceAccessLoading = shouldResolveChallengeResourceAccess
        && (
            challengeResult.isLoading
            || (
                !!challengeResult.challenge
                && (
                    resourcesResult.isLoading
                    || resourceRolesResult.isLoading
                )
            )
        )
    const projectAccessState = {
        isDenied: baseProjectAccessState.isDenied
            && !hasChallengeResourceRouteAccess
            && !isChallengeResourceAccessLoading,
        isLoading: baseProjectAccessState.isLoading
            || isChallengeResourceAccessLoading,
    }
    const canRenderChallengeDetails = !projectAccessState.isDenied && !projectAccessState.isLoading
    const hasChallengeModificationAccess = isCreatedChallenge
        || canModifyChallenge({
            challenge: currentChallenge,
            hasChallengeResourceWriteAccess: challengeResourceAccess.canWrite,
            loginUserInfo: workAppContext.loginUserInfo,
            project: projectAccessResult.project,
            userRoles: workAppContext.userRoles,
        })
    const pageTitle = getChallengeEditorPageTitle(
        challengeId,
        isViewMode,
        canRenderChallengeDetails
            ? challengeResult.challenge?.name
            : undefined,
    )
    const challengeQuickLinks = renderChallengeQuickLinks({
        challenge: canRenderChallengeDetails
            ? currentChallenge
            : undefined,
    })
    const canEditChallenge = hasSuccessfulCurrentChallengeFetch
        && canRenderChallengeDetails
        && isViewMode
        && !!editChallengePath
        && hasChallengeModificationAccess
        && !isChallengeCompletedOrCancelled(effectiveChallengeStatus)
    const isPersistedTestChallenge = isExistingChallenge
        && currentChallenge?.metadata?.some(metadataEntry => (
            metadataEntry.name === IS_TEST_CHALLENGE_METADATA_FIELD
            && metadataEntry.value === 'true'
        )) === true
    const canDeleteChallenge = hasSuccessfulCurrentChallengeFetch
        && canRenderChallengeDetails
        && hasChallengeModificationAccess
        && shouldShowDeleteAction(
            isEditMode || isCreatedChallenge,
            isPersistedTestChallenge,
            effectiveChallengeStatus,
        )
    const challengeActionParams: RenderHeaderActionParams = {
        canCancelChallenge: canRenderChallengeDetails && canCancelChallenge,
        canCompleteTask: canRenderChallengeDetails && canCompleteTask,
        canDeleteChallenge: canRenderChallengeDetails && canDeleteChallenge,
        canEditChallenge,
        canLaunchChallenge: canRenderChallengeDetails && canLaunchChallenge,
        challenge: canRenderChallengeDetails
            ? headerChallenge
            : undefined,
        challengeId: canRenderChallengeDetails
            ? persistedChallengeId
            : undefined,
        challengeName: launchChallengeName,
        isDeleting,
        isLaunchDisabled,
        isLaunching,
        isSaving: isSavingChallenge,
        onChallengeUpdated: handleChallengeUpdated,
        onDeleteOpen: handleDeleteOpen,
        onEditOpen: handleEditOpen,
        onLaunchOpen: handleLaunchOpen,
    }
    const rightHeader = renderHeaderAction({
        ...challengeActionParams,
        challengeQuickLinks,
    })
    const footerActions = isViewMode
        ? renderHeaderAction(challengeActionParams)
        : undefined
    const footerCancelAction = isEditMode
        && challengeActionParams.canCancelChallenge
        && challengeActionParams.challengeId
        ? (
            <CancelChallengeAction
                challengeId={challengeActionParams.challengeId}
                challengeName={challengeActionParams.challengeName}
                menuAlign='start'
                onCancelled={challengeActionParams.onChallengeUpdated}
            />
        )
        : undefined
    const deleteModal = renderDeleteModal({
        canDeleteChallenge: canRenderChallengeDetails && canDeleteChallenge,
        challengeName: deleteChallengeName,
        isDeleting,
        onDeleteCancel: handleDeleteCancel,
        onDeleteConfirmClick: handleDeleteConfirmClick,
        showDeleteModal,
    })
    const launchModal = renderLaunchModal({
        canLaunchChallenge: canRenderChallengeDetails && canLaunchChallenge,
        challengeName: launchChallengeName,
        isLaunching,
        onLaunchCancel: handleLaunchCancel,
        onLaunchConfirmClick: handleLaunchConfirmClick,
        showLaunchModal,
    })
    const titleAction = renderTitleAction(
        canRenderChallengeDetails
            && ((isExistingChallenge && hasSuccessfulCurrentChallengeFetch) || isCreatedChallenge),
        effectiveChallengeStatus,
    )
    const launchButtonLabel = isLaunching
        ? 'Launching...'
        : 'Launch'
    const backUrl = canRenderChallengeDetails
        ? challengesListPath
        : getChallengesListPath()

    return (
        <>
            <PageWrapper
                backUrl={backUrl}
                breadCrumb={[]}
                pageTitle={pageTitle}
                rightHeader={rightHeader}
                titleAction={titleAction}
            >
                <div className={styles.container}>
                    <ChallengeEditorBody
                        activeTab={activeTab}
                        canLaunchChallenge={canLaunchChallenge}
                        challengeId={challengeId}
                        challengeResult={challengeResult}
                        footerCancelAction={footerCancelAction}
                        isProjectAccessDenied={projectAccessState.isDenied}
                        isProjectAccessLoading={projectAccessState.isLoading}
                        isExistingChallenge={isExistingChallenge}
                        isLaunchDisabled={isLaunchDisabled}
                        isReadOnly={isViewMode}
                        launchButtonLabel={launchButtonLabel}
                        onChallengeCreated={handleChallengeCreated}
                        onChallengeApprovalStatusChange={handleChallengeApprovalStatusChange}
                        onChallengeStatusChange={handleChallengeStatusChange}
                        onLaunchOpen={handleLaunchOpen}
                        onDetailsTabClick={handleDetailsTabClick}
                        onRegisterLaunchAction={handleRegisterLaunchAction}
                        onResourcesTabClick={handleResourcesTabClick}
                        onRetry={handleRetry}
                        onSavingChange={handleSavingChange}
                        onSubmissionsTabClick={handleSubmissionsTabClick}
                        projectId={projectId}
                    />
                    {footerActions
                        ? (
                            <div
                                aria-label='Challenge footer actions'
                                className={styles.footerActions}
                                role='group'
                            >
                                {footerActions}
                            </div>
                        )
                        : undefined}
                </div>
            </PageWrapper>
            {launchModal}
            {deleteModal}
        </>
    )
}

export default ChallengeEditorPage
