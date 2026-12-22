/* eslint-disable react/jsx-no-bind, complexity */

import {
    FC,
    MouseEvent,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import classNames from 'classnames'

import { PageWrapper } from '~/apps/review/src/lib/components/PageWrapper'
import {
    Button,
    IconOutline,
    InputCheckbox,
} from '~/libs/ui'

import {
    ENGAGEMENTS_APP_URL,
    PAGE_SIZE,
    PROJECT_STATUS,
} from '../../../lib/constants'
import {
    rootRoute,
} from '../../../config/routes.config'
import {
    WorkAppContext,
} from '../../../lib/contexts'
import {
    useFetchEngagements,
    useFetchProject,
    useFetchProjects,
} from '../../../lib/hooks'
import {
    Engagement,
    EngagementFilters,
    WorkAppContextModel,
} from '../../../lib/models'
import {
    deleteEngagement,
} from '../../../lib/services'
import {
    ApprovedTimesheetsTab,
    ConfirmationModal,
    EngagementAssignmentRow,
    EngagementAssignmentsTable,
    EngagementLeadsPanel,
    EngagementsFilter,
    EngagementsListFilters,
    ErrorMessage,
    LoadingSpinner,
    Pagination,
    PaidWorkPeriodsTab,
    PendingTimesheetApprovalsTab,
    PendingTimesheetSubmissionsTab,
    ProjectBillingAccountExpiredNotice,
    ProjectListTabs,
    ProjectStatus,
    WorkPeriodSummaryTab,
} from '../../../lib/components'
import {
    canCreateEngagement,
    canViewAllEngagements,
    checkCanManageProject,
    checkTalentManager,
    extractErrorMessage,
    formatEngagementStatus,
    getApplicationsCount,
    getAssignedMembersCount,
    getEngagementStatusPillVariant,
    showErrorToast,
    showSuccessToast,
} from '../../../lib/utils'
import { ENGAGEMENTS_LEADS_TAB } from '../../../lib/utils/engagement-leads.utils'

import styles from './EngagementsListPage.module.scss'

type SortOrder = 'asc' | 'desc'

type EngagementsPageTab =
    | 'approved-timesheets'
    | 'assignments'
    | 'engagements'
    | 'leads'
    | 'paid-work-periods'
    | 'pending-timesheet-approvals'
    | 'pending-timesheet-submissions'
    | 'work-period-summary'

const TAB_QUERY_PARAM = 'tab'

const noopCheckboxChange = (() => undefined) as (event: Event) => void
const ASSIGNMENTS_TAB: EngagementsPageTab = 'assignments'
const APPROVED_TIMESHEETS_TAB: EngagementsPageTab = 'approved-timesheets'
const PENDING_TIMESHEET_APPROVALS_TAB: EngagementsPageTab = 'pending-timesheet-approvals'
const PENDING_TIMESHEET_SUBMISSIONS_TAB: EngagementsPageTab = 'pending-timesheet-submissions'
const PAID_WORK_PERIODS_TAB: EngagementsPageTab = 'paid-work-periods'
const WORK_PERIOD_SUMMARY_TAB: EngagementsPageTab = 'work-period-summary'
const LEADS_TAB: EngagementsPageTab = ENGAGEMENTS_LEADS_TAB

/**
 * `?tab=work-periods` opens the first Work Periods tab the caller can see. `?tab=timesheets`, its name
 * before it became Work Periods, still does, so older links keep working.
 */
const WORK_PERIODS_TAB_GROUPS = new Set(['timesheets', 'work-periods'])

interface TimesheetSubTab {
    /** Hidden from, and unreachable for, anyone who is not an administrator. */
    adminOnly: boolean
    label: string
    tab: EngagementsPageTab
}

/** The tabs grouped under the Work Periods tab, in the order they are shown. */
const TIMESHEET_SUB_TABS: TimesheetSubTab[] = [
    { adminOnly: false, label: 'Summary', tab: WORK_PERIOD_SUMMARY_TAB },
    { adminOnly: true, label: 'Pending Timesheet Submissions', tab: PENDING_TIMESHEET_SUBMISSIONS_TAB },
    { adminOnly: true, label: 'Pending Timesheet Approvals', tab: PENDING_TIMESHEET_APPROVALS_TAB },
    { adminOnly: false, label: 'Approved Timesheets', tab: APPROVED_TIMESHEETS_TAB },
    { adminOnly: false, label: 'Paid Work Periods', tab: PAID_WORK_PERIODS_TAB },
]

type EngagementSortField =
    | 'createdAt'
    | 'anticipatedStart'
    | 'applications'
    | 'membersAssigned'
    | 'status'
    | 'title'
    | 'visibility'

interface ColumnDefinition {
    fieldName?: EngagementSortField
    label: string
    sortable?: boolean
}

const columns: ColumnDefinition[] = [
    {
        label: 'Project Name',
    },
    {
        fieldName: 'title',
        label: 'Engagement Title',
        sortable: true,
    },
    {
        fieldName: 'visibility',
        label: 'Visibility',
        sortable: true,
    },
    {
        fieldName: 'status',
        label: 'Status',
        sortable: true,
    },
    {
        fieldName: 'applications',
        label: 'Applications',
        sortable: true,
    },
    {
        fieldName: 'membersAssigned',
        label: 'Members Assigned',
        sortable: true,
    },
    {
        label: 'Actions',
    },
]

function getSortValue(engagement: Engagement, fieldName: EngagementSortField): number | string {
    if (fieldName === 'createdAt') {
        return engagement.createdAt || ''
    }

    if (fieldName === 'anticipatedStart') {
        const orderMap: Record<string, number> = {
            FEW_DAYS: 2,
            FEW_WEEKS: 3,
            IMMEDIATE: 1,
        }

        const anticipatedStart = String(engagement.anticipatedStart || '')
            .toUpperCase()

        return orderMap[anticipatedStart] || 99
    }

    if (fieldName === 'title') {
        return String(engagement.title || '')
            .toLowerCase()
    }

    if (fieldName === 'visibility') {
        return engagement.isPrivate ? 'private' : 'public'
    }

    if (fieldName === 'status') {
        return formatEngagementStatus(engagement.status || '')
            .toLowerCase()
    }

    if (fieldName === 'applications') {
        return getApplicationsCount(engagement)
    }

    if (fieldName === 'membersAssigned') {
        return getAssignedMembersCount(engagement)
    }

    return engagement.createdAt || ''
}

function compareSortValues(valueA: number | string, valueB: number | string): number {
    if (typeof valueA === 'number' && typeof valueB === 'number') {
        return valueA - valueB
    }

    return String(valueA)
        .localeCompare(String(valueB))
}

function getSortIndicator(currentSortBy: EngagementSortField | undefined, currentSortOrder: SortOrder): string {
    if (!currentSortBy) {
        return ''
    }

    return currentSortOrder === 'asc'
        ? ' \u2191'
        : ' \u2193'
}

function getAssignedMemberHandles(engagement: Engagement): string[] {
    const assignments = Array.isArray(engagement.assignments)
        ? engagement.assignments
        : []

    const assignmentHandles = assignments
        .map(assignment => assignment.memberHandle)
        .filter(Boolean)

    const assignedMemberHandles = Array.isArray(engagement.assignedMemberHandles)
        ? engagement.assignedMemberHandles.filter(Boolean)
        : []

    return [...new Set([...assignmentHandles, ...assignedMemberHandles])]
}

function getExternalEngagementViewUrl(engagement: Engagement): string {
    return `${ENGAGEMENTS_APP_URL}/${engagement.id}`
}

function getStatusPillClass(status: string): string {
    const pillVariant = getEngagementStatusPillVariant(status)

    if (pillVariant === 'green') {
        return styles.statusGreen
    }

    if (pillVariant === 'yellow') {
        return styles.statusYellow
    }

    if (pillVariant === 'blue') {
        return styles.statusBlue
    }

    if (pillVariant === 'red') {
        return styles.statusRed
    }

    return styles.statusGray
}

function renderEngagementStatus(status?: string): JSX.Element {
    const statusText = formatEngagementStatus(status || '')

    return (
        <span className={classNames(styles.statusPill, getStatusPillClass(statusText))}>
            {statusText}
        </span>
    )
}

function renderMembersAssignedCell(
    engagement: Engagement,
    engagementProjectId: string,
    assignmentsBackUrl: string,
): JSX.Element {
    const count = getAssignedMembersCount(engagement)
    const handles = getAssignedMemberHandles(engagement)

    const hasAssignmentsRoute = !!engagementProjectId && !!engagement.id
    const countElement = hasAssignmentsRoute
        ? (
            <Link
                className={styles.link}
                to={`${rootRoute}/projects/${engagementProjectId}`
                    + `/engagements/${engagement.id}/assignments`}
                state={assignmentsBackUrl
                    ? {
                        backUrl: assignmentsBackUrl,
                    }
                    : undefined}
            >
                {count}
            </Link>
        )
        : <span>{count}</span>

    if (!handles.length) {
        return countElement
    }

    return (
        <span title={handles.join(', ')}>
            {countElement}
        </span>
    )
}

function getEngagementProjectId(
    engagement: Engagement,
    fallbackProjectId?: string,
): string {
    return String(
        engagement.projectId
        || engagement.project?.id
        || fallbackProjectId
        || '',
    )
}

function getEngagementProjectName(
    engagement: Engagement,
    projectNameLookup: Record<string, string>,
    fallbackProjectName?: string,
    fallbackProjectId?: string,
): string {
    const engagementProjectId = getEngagementProjectId(engagement, fallbackProjectId)

    return engagement.projectName
        || engagement.project?.name
        || projectNameLookup[engagementProjectId]
        || fallbackProjectName
        || ''
}

function renderEngagementRows(
    engagements: Engagement[],
    canEditEngagement: boolean,
    canDelete: boolean,
    onDeleteOpen: (engagement: Engagement) => void,
    assignmentsBackUrl: string,
    projectNameLookup: Record<string, string>,
    fallbackProjectId?: string,
    fallbackProjectName?: string,
): JSX.Element[] {
    return engagements.map(engagement => {
        const applicationsCount = getApplicationsCount(engagement)
        const engagementProjectId = getEngagementProjectId(engagement, fallbackProjectId)
        const engagementDetailsRoute = engagementProjectId && engagement.id
            ? `${rootRoute}/projects/${engagementProjectId}/engagements/${engagement.id}/view`
            : undefined
        const engagementApplicationsRoute = engagementProjectId && engagement.id
            ? `${rootRoute}/projects/${engagementProjectId}`
                + `/engagements/${engagement.id}/applications`
            : undefined
        const engagementEditRoute = engagementProjectId && engagement.id
            ? `${rootRoute}/projects/${engagementProjectId}`
                + `/engagements/${engagement.id}/edit`
            : undefined
        const projectName = getEngagementProjectName(
            engagement,
            projectNameLookup,
            fallbackProjectName,
            fallbackProjectId,
        )
            || engagementProjectId
            || '-'
        const projectChallengesRoute = engagementProjectId
            ? `${rootRoute}/projects/${engagementProjectId}/challenges`
            : undefined

        return (
            <tr key={String(engagement.id)}>
                <td className={styles.projectName}>
                    {projectChallengesRoute
                        ? (
                            <Link className={styles.link} to={projectChallengesRoute}>
                                {projectName}
                            </Link>
                        )
                        : projectName}
                </td>
                <td className={styles.engagementTitle}>
                    {engagementDetailsRoute
                        ? (
                            <Link
                                className={styles.link}
                                to={engagementDetailsRoute}
                            >
                                {engagement.title || '-'}
                            </Link>
                        )
                        : engagement.title || '-'}
                </td>
                <td>{engagement.isPrivate ? 'Private' : 'Public'}</td>
                <td>{renderEngagementStatus(engagement.status)}</td>
                <td>
                    {engagementApplicationsRoute
                        ? (
                            <Link
                                className={styles.link}
                                to={engagementApplicationsRoute}
                            >
                                {applicationsCount}
                            </Link>
                        )
                        : applicationsCount}
                </td>
                <td>{renderMembersAssignedCell(engagement, engagementProjectId, assignmentsBackUrl)}</td>
                <td>
                    <div className={styles.actions}>
                        <a
                            className={styles.actionLink}
                            href={getExternalEngagementViewUrl(engagement)}
                            rel='noreferrer noopener'
                            target='_blank'
                        >
                            View Post
                            <IconOutline.ExternalLinkIcon
                                aria-hidden='true'
                                className={styles.externalIcon}
                            />
                        </a>
                        {canEditEngagement && engagementEditRoute
                            ? (
                                <Link
                                    className={styles.actionLink}
                                    to={engagementEditRoute}
                                >
                                    Edit
                                </Link>
                            )
                            : undefined}
                        {canDelete && engagement.id
                            ? (
                                <button
                                    className={classNames(
                                        styles.actionLink,
                                        styles.actionButton,
                                        styles.actionDelete,
                                    )}
                                    onClick={() => onDeleteOpen(engagement)}
                                    type='button'
                                >
                                    Delete
                                </button>
                            )
                            : undefined}
                    </div>
                </td>
            </tr>
        )
    })
}

export const EngagementsListPage: FC = () => {
    const params: Readonly<{ projectId?: string }> = useParams<'projectId'>()
    const projectId = params.projectId
    const isAllEngagementsPage = !projectId
    const [searchParams, setSearchParams] = useSearchParams()
    const workAppContext = useContext(WorkAppContext)
    const contextValue = workAppContext as WorkAppContextModel
    // Administrators see every timesheet tab; anyone else asking for an admin-only one lands on the
    // Engagements tab.
    const timesheetSubTabs = TIMESHEET_SUB_TABS.filter(subTab => !subTab.adminOnly || contextValue.isAdmin)
    const defaultTimesheetTab = timesheetSubTabs[0].tab
    // The tab lives in the URL so the assignment pages can link straight back to it. Each timesheet
    // tab keeps its own value, so links made before they were grouped still open them.
    const requestedTabParam = searchParams.get(TAB_QUERY_PARAM)
    const requestedTab = requestedTabParam && WORK_PERIODS_TAB_GROUPS.has(requestedTabParam)
        ? defaultTimesheetTab
        : requestedTabParam
    const isTimesheetTab = timesheetSubTabs.some(subTab => subTab.tab === requestedTab)
    const activeTab: EngagementsPageTab = isAllEngagementsPage
        && (
            requestedTab === ASSIGNMENTS_TAB
            || requestedTab === LEADS_TAB
            || isTimesheetTab
        )
        ? requestedTab as EngagementsPageTab
        : 'engagements'
    const isTimesheetsGroup = isAllEngagementsPage && isTimesheetTab
    const isAssignmentsTab = activeTab === ASSIGNMENTS_TAB
    // The approved timesheets tab loads and scopes its own rows, so the engagement fetches are skipped.
    const isApprovedTimesheetsTab = activeTab === APPROVED_TIMESHEETS_TAB
    // The leads tab loads its own rows from the leads API, so it skips the engagement fetches too.
    const isLeadsTab = activeTab === LEADS_TAB
    // The pending approvals tab loads its own rows too.
    const isPendingTimesheetApprovalsTab = activeTab === PENDING_TIMESHEET_APPROVALS_TAB
    const isPendingTimesheetSubmissionsTab = activeTab === PENDING_TIMESHEET_SUBMISSIONS_TAB
    // The work period tabs load their own rows too.
    const isPaidWorkPeriodsTab = activeTab === PAID_WORK_PERIODS_TAB
    const isWorkPeriodSummaryTab = activeTab === WORK_PERIOD_SUMMARY_TAB
    const skipsEngagementFetches = isApprovedTimesheetsTab
        || isPaidWorkPeriodsTab
        || isWorkPeriodSummaryTab
        || isLeadsTab
        || isPendingTimesheetApprovalsTab
        || isPendingTimesheetSubmissionsTab

    const isTalentManagerOnly = !contextValue.isAdmin
        && checkTalentManager(contextValue.userRoles)
    const canViewEngagements = canViewAllEngagements(contextValue.userRoles)
    const canDelete = contextValue.isAdmin
    const canManage = canDelete || contextValue.isManager
    const canCreateProjectEngagement = canCreateEngagement(contextValue.userRoles)
    const canEditEngagement = canCreateProjectEngagement
    const memberProjectsResult = useFetchProjects({
        enabled: isAllEngagementsPage && isTalentManagerOnly && !skipsEngagementFetches,
        memberOnly: true,
    })

    const [filters, setFilters] = useState<EngagementsListFilters>(() => ({
        memberHandle: undefined,
        projectName: undefined,
        sortBy: isAllEngagementsPage
            ? 'createdAt'
            : undefined,
        sortOrder: isAllEngagementsPage
            ? 'desc'
            : undefined,
        status: undefined,
        title: undefined,
        visibility: undefined,
    }))
    const [page, setPage] = useState<number>(1)
    const [perPage, setPerPage] = useState<number>(PAGE_SIZE)
    // Shared by all three tabs, so it stays set while the user switches between them.
    const [hideTestProjects, setHideTestProjects] = useState<boolean>(true)
    const [engagementToDelete, setEngagementToDelete] = useState<Engagement | undefined>(undefined)
    const [isDeletingEngagement, setIsDeletingEngagement] = useState<boolean>(false)
    const scopedProjectIds = useMemo(
        () => (
            isAllEngagementsPage && isTalentManagerOnly
                ? memberProjectsResult.projects
                    .map(project => String(project.id || '')
                        .trim())
                    .filter(Boolean)
                : undefined
        ),
        [isAllEngagementsPage, isTalentManagerOnly, memberProjectsResult.projects],
    )

    const requestFilters = useMemo<EngagementFilters>(() => ({
        excludeTestProjects: (isAllEngagementsPage && hideTestProjects) || undefined,
        // Only the Assignments tab shows payment dates, so only it pays for the finance lookup.
        includeLastPaidAt: isAssignmentsTab || undefined,
        includePrivate: canManage && canViewEngagements,
        projectId: isAllEngagementsPage ? undefined : projectId,
        projectIds: isAllEngagementsPage && isTalentManagerOnly
            ? scopedProjectIds
            : undefined,
        sortBy: isAllEngagementsPage
            ? 'createdAt'
            : undefined,
        sortOrder: isAllEngagementsPage
            ? 'desc'
            : undefined,
        // The engagement status filter belongs to the Engagements tab; assignments are filtered on
        // their own status, so they are listed across engagements of every status.
        status: isAssignmentsTab ? undefined : filters.status,
    }), [
        canViewEngagements,
        canManage,
        filters.status,
        hideTestProjects,
        isAllEngagementsPage,
        isAssignmentsTab,
        isTalentManagerOnly,
        projectId,
        scopedProjectIds,
    ])
    const isScopedProjectsLoading = isAllEngagementsPage
        && isTalentManagerOnly
        && memberProjectsResult.isLoading

    const engagementsResult = useFetchEngagements(
        projectId,
        requestFilters,
        {
            enabled: canViewEngagements
                && (isAllEngagementsPage || !!projectId)
                && !skipsEngagementFetches
                && !isScopedProjectsLoading,
        },
    )
    const projectResult = useFetchProject(projectId)

    const projectNameLookup = useMemo<Record<string, string>>(() => {
        const lookup: Record<string, string> = {}

        engagementsResult.engagements.forEach(engagement => {
            const id = getEngagementProjectId(engagement, projectId)
            const name = String(engagement.projectName || engagement.project?.name || '')
                .trim()

            if (id && name && !lookup[id]) {
                lookup[id] = name
            }
        })

        return lookup
    }, [engagementsResult.engagements, projectId])

    const assignmentRows = useMemo<EngagementAssignmentRow[]>(() => (
        engagementsResult.engagements.flatMap(engagement => {
            const engagementProjectId = getEngagementProjectId(engagement, projectId)
            const projectName = getEngagementProjectName(
                engagement,
                projectNameLookup,
                undefined,
                projectId,
            )
            const customerName = String(engagement.project?.customer || '')
                .trim()

            return (Array.isArray(engagement.assignments) ? engagement.assignments : [])
                .map(assignment => ({
                    assignment,
                    customerName,
                    engagement,
                    projectId: engagementProjectId,
                    projectName,
                }))
        })
    ), [engagementsResult.engagements, projectId, projectNameLookup])

    const handleTabChange = useCallback((tab: EngagementsPageTab): void => {
        setSearchParams(tab === 'engagements' ? {} : { [TAB_QUERY_PARAM]: tab })
    }, [setSearchParams])

    const handleHideTestProjectsToggle = useCallback((): void => {
        setHideTestProjects(current => !current)
        setPage(1)
    }, [])

    const filteredEngagements = useMemo(() => {
        const memberHandleFilter = (filters.memberHandle || '')
            .trim()
            .toLowerCase()
        const titleFilter = (filters.title || '')
            .trim()
            .toLowerCase()
        const projectNameFilter = (filters.projectName || '')
            .trim()
            .toLowerCase()
        const fallbackProjectName = projectResult.project?.name || ''

        const filteredResults = engagementsResult.engagements
            .filter(engagement => !memberHandleFilter || getAssignedMemberHandles(engagement)
                .some(handle => handle.toLowerCase()
                    .includes(memberHandleFilter)))
            .filter(engagement => {
                if (!titleFilter) {
                    return true
                }

                return (engagement.title || '')
                    .toLowerCase()
                    .includes(titleFilter)
            })
            .filter(engagement => {
                if (!projectNameFilter) {
                    return true
                }

                const engagementProjectName = getEngagementProjectName(
                    engagement,
                    projectNameLookup,
                    fallbackProjectName,
                    projectId,
                )
                    .toLowerCase()
                const engagementProjectId = getEngagementProjectId(engagement, projectId)
                    .toLowerCase()

                return (
                    engagementProjectName.includes(projectNameFilter)
                    || engagementProjectId.includes(projectNameFilter)
                )
            })
            .filter(engagement => {
                if (!filters.visibility) {
                    return true
                }

                return filters.visibility === 'private'
                    ? engagement.isPrivate
                    : !engagement.isPrivate
            })

        if (!filters.sortBy || !filters.sortOrder) {
            return filteredResults
        }

        const sortBy = filters.sortBy as EngagementSortField

        return [...filteredResults]
            .sort((engagementA, engagementB) => {
                const comparisonResult = compareSortValues(
                    getSortValue(engagementA, sortBy),
                    getSortValue(engagementB, sortBy),
                )

                if (comparisonResult < 0) {
                    return filters.sortOrder === 'asc' ? -1 : 1
                }

                if (comparisonResult > 0) {
                    return filters.sortOrder === 'asc' ? 1 : -1
                }

                return 0
            })
    }, [
        engagementsResult.engagements,
        filters.memberHandle,
        filters.projectName,
        filters.sortBy,
        filters.sortOrder,
        filters.title,
        filters.visibility,
        projectId,
        projectNameLookup,
        projectResult.project?.name,
    ])

    const handleSort = useCallback((fieldName: EngagementSortField): void => {
        if (isAllEngagementsPage) {
            setPage(1)
        }

        setFilters(currentFilters => {
            const isCurrentField = currentFilters.sortBy === fieldName

            return {
                ...currentFilters,
                sortBy: fieldName,
                sortOrder: isCurrentField
                    ? currentFilters.sortOrder === 'asc'
                        ? 'desc'
                        : 'asc'
                    : 'asc',
            }
        })
    }, [isAllEngagementsPage])

    function handleSortButtonClick(event: MouseEvent<HTMLButtonElement>): void {
        const fieldName = event.currentTarget.dataset.fieldName as EngagementSortField | undefined

        if (!fieldName) {
            return
        }

        handleSort(fieldName)
    }

    const handleFiltersChange = useCallback((nextFilters: EngagementsListFilters): void => {
        setFilters(nextFilters)

        if (isAllEngagementsPage) {
            setPage(1)
        }
    }, [isAllEngagementsPage])

    const handleDeleteCancel = useCallback((): void => {
        if (isDeletingEngagement) {
            return
        }

        setEngagementToDelete(undefined)
    }, [isDeletingEngagement])

    const handleDeleteConfirm = useCallback(async (): Promise<void> => {
        if (!engagementToDelete?.id || isDeletingEngagement) {
            return
        }

        setIsDeletingEngagement(true)

        try {
            await deleteEngagement(engagementToDelete.id)
            setEngagementToDelete(undefined)
            showSuccessToast('Engagement deleted successfully.')

            await engagementsResult.mutate()
                .catch(() => undefined)
        } catch (error) {
            const errorMessage = extractErrorMessage(
                error,
                'Unable to delete engagement. Please try again.',
            )
            const normalizedErrorMessage = errorMessage.toLowerCase()

            showErrorToast(
                normalizedErrorMessage.includes('member') && normalizedErrorMessage.includes('assign')
                    ? 'This engagement has members assigned. Please cancel the engagement instead of deleting it.'
                    : errorMessage,
            )
        } finally {
            setIsDeletingEngagement(false)
        }
    }, [engagementToDelete, engagementsResult, isDeletingEngagement])

    const paginatedEngagements = useMemo(() => {
        if (!isAllEngagementsPage) {
            return filteredEngagements
        }

        const start = (page - 1) * perPage
        return filteredEngagements.slice(start, start + perPage)
    }, [filteredEngagements, isAllEngagementsPage, page, perPage])

    useEffect(() => {
        if (!isAllEngagementsPage) {
            return
        }

        const totalPages = Math.max(1, Math.ceil(filteredEngagements.length / perPage) || 1)

        if (page > totalPages) {
            setPage(totalPages)
        }
    }, [filteredEngagements.length, isAllEngagementsPage, page, perPage])

    const pageTitle = isAllEngagementsPage
        ? (
            isLeadsTab
                ? 'Leads'
                : isWorkPeriodSummaryTab
                    ? 'Work Period Summary'
                    : isPaidWorkPeriodsTab
                        ? 'Paid Work Periods'
                        : isApprovedTimesheetsTab
                            ? 'Approved Timesheets'
                            : isPendingTimesheetApprovalsTab
                                ? 'Pending Timesheet Approvals'
                                : isPendingTimesheetSubmissionsTab
                                    ? 'Pending Timesheet Submissions'
                                    : (isAssignmentsTab ? 'All Assignments' : 'All Engagements')
        )
        : (
            projectResult.project?.name
                ? projectResult.project.name
                : 'Engagements'
        )
    const canManageProject = !!projectResult.project
        && checkCanManageProject(
            contextValue.userRoles,
            contextValue.loginUserInfo?.userId,
            projectResult.project,
        )
    const assignmentsBackUrl = isAllEngagementsPage
        ? `${rootRoute}/engagements`
        : `${rootRoute}/projects/${projectId}/engagements`
    const assignmentsTabBackUrl = `${rootRoute}/engagements?${TAB_QUERY_PARAM}=${ASSIGNMENTS_TAB}`
    const isProjectActive = String(projectResult.project?.status || '')
        .trim()
        .toLowerCase() === PROJECT_STATUS.ACTIVE
    const isCreateActionDisabled = !!projectId && !isProjectActive

    const createEngagementAction = projectId && canCreateProjectEngagement
        ? (
            isCreateActionDisabled
                ? (
                    <Button
                        label='Create Engagement'
                        primary
                        size='md'
                        disabled
                    />
                )
                : (
                    <Link
                        className={styles.headerActionLink}
                        to={`${rootRoute}/projects/${projectId}/engagements/new`}
                    >
                        <Button
                            label='Create Engagement'
                            primary
                            size='md'
                        />
                    </Link>
                )
        )
        : undefined

    const titleAction = projectId
        ? (
            <div className={styles.projectTitleActions}>
                {projectResult.project?.status
                    ? <ProjectStatus status={projectResult.project.status} />
                    : undefined}
                {canManageProject
                    ? (
                        <Link
                            aria-label='Edit project'
                            className={styles.projectEditLink}
                            to={`${rootRoute}/projects/${projectId}/edit`}
                        >
                            <IconOutline.PencilIcon className={styles.projectEditIcon} />
                        </Link>
                    )
                    : undefined}
            </div>
        )
        : undefined

    const pageTabs = !isAllEngagementsPage
        ? <ProjectListTabs projectId={projectId as string} />
        : (
            <div className={styles.tabs} role='tablist'>
                <button
                    aria-selected={activeTab === 'engagements'}
                    className={classNames(styles.tab, activeTab === 'engagements' ? styles.activeTab : undefined)}
                    onClick={() => handleTabChange('engagements')}
                    role='tab'
                    type='button'
                >
                    Engagements
                </button>
                <button
                    aria-selected={isAssignmentsTab}
                    className={classNames(styles.tab, isAssignmentsTab ? styles.activeTab : undefined)}
                    onClick={() => handleTabChange('assignments')}
                    role='tab'
                    type='button'
                >
                    Assignments
                </button>
                <button
                    aria-selected={isTimesheetsGroup}
                    className={classNames(styles.tab, isTimesheetsGroup ? styles.activeTab : undefined)}
                    onClick={() => handleTabChange(defaultTimesheetTab)}
                    role='tab'
                    type='button'
                >
                    Work Periods
                </button>
                <button
                    aria-selected={isLeadsTab}
                    className={classNames(styles.tab, isLeadsTab ? styles.activeTab : undefined)}
                    onClick={() => handleTabChange(LEADS_TAB)}
                    role='tab'
                    type='button'
                >
                    Leads
                </button>
            </div>
        )
    const timesheetTabs = isTimesheetsGroup
        ? (
            <div aria-label='Work Periods' className={styles.subTabs} role='tablist'>
                {timesheetSubTabs.map(subTab => (
                    <button
                        aria-selected={activeTab === subTab.tab}
                        className={classNames(
                            styles.subTab,
                            activeTab === subTab.tab ? styles.activeSubTab : undefined,
                        )}
                        key={subTab.tab}
                        onClick={() => handleTabChange(subTab.tab)}
                        role='tab'
                        type='button'
                    >
                        {subTab.label}
                    </button>
                ))}
            </div>
        )
        : undefined
    const testProjectsToggle = isAllEngagementsPage
        ? (
            <div className={styles.testProjectsToggle}>
                <InputCheckbox
                    checked={hideTestProjects}
                    label='Hide test projects'
                    name='engagements-hide-test-projects'
                    onChange={noopCheckboxChange}
                    onClick={handleHideTestProjectsToggle}
                />
            </div>
        )
        : undefined
    const billingAccountExpiredNotice = !isAllEngagementsPage && projectId
        ? (
            <ProjectBillingAccountExpiredNotice
                billingAccountId={projectResult.project?.billingAccountId}
                billingAccountName={projectResult.project?.billingAccountName}
                canManageProject={canManageProject}
                displayMemberPaymentDetailsToCopilots={
                    projectResult.project?.details?.displayMemberPaymentDetailsToCopilots
                }
                projectId={projectId}
            />
        )
        : undefined
    const accessDeniedMessage = isAllEngagementsPage
        ? 'You need Admin or Talent Manager role to view all engagements.'
        : 'You need Admin or Talent Manager role to view engagements.'

    if (!canViewEngagements) {
        return (
            <PageWrapper
                pageTitle={pageTitle}
                breadCrumb={[]}
                rightHeader={createEngagementAction}
                titleAction={titleAction}
            >
                {billingAccountExpiredNotice}
                {pageTabs}
                <ErrorMessage message={accessDeniedMessage} />
            </PageWrapper>
        )
    }

    if (isLeadsTab) {
        return (
            <PageWrapper
                pageTitle={pageTitle}
                breadCrumb={[]}
            >
                {pageTabs}
                <EngagementLeadsPanel />
            </PageWrapper>
        )
    }

    if (isPendingTimesheetSubmissionsTab) {
        return (
            <PageWrapper
                pageTitle={pageTitle}
                breadCrumb={[]}
            >
                {pageTabs}
                {timesheetTabs}
                {testProjectsToggle}
                <PendingTimesheetSubmissionsTab excludeTestProjects={hideTestProjects} />
            </PageWrapper>
        )
    }

    if (isPendingTimesheetApprovalsTab) {
        return (
            <PageWrapper
                pageTitle={pageTitle}
                breadCrumb={[]}
            >
                {pageTabs}
                {timesheetTabs}
                {testProjectsToggle}
                <PendingTimesheetApprovalsTab excludeTestProjects={hideTestProjects} />
            </PageWrapper>
        )
    }

    if (isWorkPeriodSummaryTab) {
        return (
            <PageWrapper
                pageTitle={pageTitle}
                breadCrumb={[]}
            >
                {pageTabs}
                {timesheetTabs}
                {testProjectsToggle}
                <WorkPeriodSummaryTab excludeTestProjects={hideTestProjects} />
            </PageWrapper>
        )
    }

    if (isPaidWorkPeriodsTab) {
        return (
            <PageWrapper
                pageTitle={pageTitle}
                breadCrumb={[]}
            >
                {pageTabs}
                {timesheetTabs}
                {testProjectsToggle}
                <PaidWorkPeriodsTab excludeTestProjects={hideTestProjects} />
            </PageWrapper>
        )
    }

    if (isApprovedTimesheetsTab) {
        return (
            <PageWrapper
                pageTitle={pageTitle}
                breadCrumb={[]}
            >
                {pageTabs}
                {timesheetTabs}
                {testProjectsToggle}
                <ApprovedTimesheetsTab excludeTestProjects={hideTestProjects} />
            </PageWrapper>
        )
    }

    if (
        isScopedProjectsLoading
        || (
            engagementsResult.isLoading
            || (!isAllEngagementsPage && projectResult.isLoading)
        )
    ) {
        return (
            <PageWrapper
                pageTitle={pageTitle}
                breadCrumb={[]}
                rightHeader={createEngagementAction}
                titleAction={titleAction}
            >
                {billingAccountExpiredNotice}
                {pageTabs}
                {testProjectsToggle}
                <LoadingSpinner />
            </PageWrapper>
        )
    }

    if (engagementsResult.error) {
        return (
            <PageWrapper
                pageTitle={pageTitle}
                breadCrumb={[]}
                rightHeader={createEngagementAction}
                titleAction={titleAction}
            >
                {billingAccountExpiredNotice}
                {pageTabs}
                {testProjectsToggle}
                <ErrorMessage
                    message={engagementsResult.error.message}
                    onRetry={() => {
                        engagementsResult.mutate()
                            .catch(() => undefined)
                    }}
                />
            </PageWrapper>
        )
    }

    return (
        <PageWrapper
            pageTitle={pageTitle}
            breadCrumb={[]}
            rightHeader={createEngagementAction}
            titleAction={titleAction}
        >
            {billingAccountExpiredNotice}
            {pageTabs}
            {testProjectsToggle}
            {isAssignmentsTab
                ? (
                    <EngagementAssignmentsTable
                        backUrl={assignmentsTabBackUrl}
                        rows={assignmentRows}
                    />
                )
                : (
                    <div className={styles.container}>
                        <EngagementsFilter
                            filters={filters}
                            showMemberHandleFilter={contextValue.isAdmin && isAllEngagementsPage}
                            showProjectNameFilter={isAllEngagementsPage}
                            onFiltersChange={handleFiltersChange}
                        />

                        <div className={styles.tableWrap}>
                            <table className={styles.table}>
                                <thead>
                                    <tr>
                                        {columns.map(column => (
                                            <th key={column.label}>
                                                {column.sortable && column.fieldName
                                                    ? (
                                                        <button
                                                            type='button'
                                                            className={styles.sortButton}
                                                            data-field-name={column.fieldName}
                                                            onClick={handleSortButtonClick}
                                                        >
                                                            {column.label}
                                                            {filters.sortBy === column.fieldName
                                                                ? getSortIndicator(
                                                                    filters.sortBy as (
                                                                        EngagementSortField | undefined
                                                                    ),
                                                                    (filters.sortOrder || 'asc') as SortOrder,
                                                                )
                                                                : ''}
                                                        </button>
                                                    )
                                                    : <span>{column.label}</span>}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {paginatedEngagements.length
                                        ? renderEngagementRows(
                                            paginatedEngagements,
                                            canEditEngagement,
                                            canDelete,
                                            setEngagementToDelete,
                                            assignmentsBackUrl,
                                            projectNameLookup,
                                            projectId,
                                            projectResult.project?.name || '',
                                        )
                                        : (
                                            <tr>
                                                <td colSpan={7} className={styles.emptyRow}>
                                                    No engagements found.
                                                </td>
                                            </tr>
                                        )}
                                </tbody>
                            </table>
                        </div>

                        {isAllEngagementsPage && filteredEngagements.length > 0 && (
                            <Pagination
                                page={page}
                                perPage={perPage}
                                total={filteredEngagements.length}
                                itemLabel='engagements'
                                onPageChange={setPage}
                                onPerPageChange={nextPerPage => {
                                    setPerPage(nextPerPage)
                                    setPage(1)
                                }}
                            />
                        )}

                        {engagementToDelete
                            ? (
                                <ConfirmationModal
                                    confirmButtonDanger
                                    confirmDisabled={isDeletingEngagement}
                                    confirmText={
                                        isDeletingEngagement
                                            ? 'Deleting...'
                                            : 'Delete'
                                    }
                                    message={
                                        'Are you sure you want to delete '
                                        + `"${engagementToDelete.title || 'this engagement'}"? `
                                        + 'This action cannot be undone.'
                                    }
                                    onCancel={handleDeleteCancel}
                                    onConfirm={() => {
                                        handleDeleteConfirm()
                                            .catch(() => undefined)
                                    }}
                                    title='Confirm Delete'
                                />
                            )
                            : undefined}
                    </div>
                )}
        </PageWrapper>
    )
}

export default EngagementsListPage
