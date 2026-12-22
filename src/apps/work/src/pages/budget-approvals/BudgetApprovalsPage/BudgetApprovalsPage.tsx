import {
    ChangeEvent,
    FC,
    useContext,
    useMemo,
    useState,
} from 'react'
import { Link } from 'react-router-dom'
import Select, { SingleValue } from 'react-select'

import { PageWrapper } from '~/apps/review/src/lib/components/PageWrapper'
import { IconOutline } from '~/libs/ui'

import {
    CHALLENGE_APPROVAL_STATUS,
    CHALLENGE_STATUS,
    PAGE_SIZE,
    PROJECT_ROLES,
    PROJECT_STATUS,
} from '../../../lib/constants'
import { WorkAppContext } from '../../../lib/contexts'
import {
    Pagination,
    ProjectSearchSelect,
} from '../../../lib/components'
import {
    useFetchChallenges,
    UseFetchChallengesParams,
    UseFetchChallengesResult,
    useFetchProjects,
    useFetchProjectsByIds,
    UseFetchProjectsByIdsResult,
    UseFetchProjectsResult,
} from '../../../lib/hooks'
import {
    Challenge,
    WorkAppContextModel,
} from '../../../lib/models'

import styles from './BudgetApprovalsPage.module.scss'

interface ProjectOption {
    label: string
    value: string
}

function normalizeSearchValue(value: string): string {
    return value
        .trim()
        .toLowerCase()
}

function getProjectId(challenge: Challenge): string {
    return String(challenge.projectId || '')
}

function buildProjectPath(projectId: string): string {
    return `/projects/${encodeURIComponent(projectId)}/challenges`
}

function buildChallengePath(challenge: Challenge, projectId: string): string {
    if (projectId) {
        return `/projects/${encodeURIComponent(projectId)}/challenges/${encodeURIComponent(challenge.id)}/view`
    }

    return `/challenges/${encodeURIComponent(challenge.id)}`
}

function getProjectName(
    projectNames: Map<string, string>,
    projectId: string,
): string {
    return projectNames.get(projectId) || projectId || 'Unknown project'
}

// eslint-disable-next-line complexity
export const BudgetApprovalsPage: FC = () => {
    const {
        isAdmin,
        loginUserInfo,
    }: WorkAppContextModel = useContext(WorkAppContext)

    const [challengeNameSearch, setChallengeNameSearch] = useState<string>('')
    const [selectedProjectId, setSelectedProjectId] = useState<string>('')
    const [page, setPage] = useState<number>(1)
    const [perPage, setPerPage] = useState<number>(PAGE_SIZE)

    const userId = loginUserInfo?.userId

    /**
     * Non-admins are scoped to their Full Access projects, which needs their whole
     * (member-only) project list with members. Admins can see every project, so they
     * search projects on demand instead of loading them all.
     */
    const projectsResult: UseFetchProjectsResult = useFetchProjects({
        enabled: !isAdmin,
        includeMembers: true,
        memberOnly: true,
    })

    /**
     * For non-admins, restrict project options to projects where the user has
     * Full Access project membership.
     */
    const accessibleProjects = useMemo(
        () => {
            if (isAdmin) {
                return []
            }

            return projectsResult.projects.filter(project => {
                const normalizedUserId = userId !== undefined ? String(userId) : undefined

                if (!normalizedUserId || !Array.isArray(project.members)) {
                    return false
                }

                const memberRole = project.members
                    .find(m => m.userId !== undefined && String(m.userId) === normalizedUserId)
                    ?.role
                    ?.toLowerCase()
                    ?.trim()

                return memberRole === PROJECT_ROLES.MANAGER
            })
        },
        [isAdmin, projectsResult.projects, userId],
    )

    const fullWriteProjectIds = useMemo(
        () => accessibleProjects
            .filter(project => !!project.id)
            .map(project => String(project.id)),
        [accessibleProjects],
    )

    // For non-admins: pass all full-write project IDs when no specific project is selected,
    // or a single projectId when one is explicitly selected.
    // Fetch is enabled once we know whether the user is admin or have loaded their projects.
    const isProjectsReady = isAdmin || !projectsResult.isLoading
    const challengeFetchParams: UseFetchChallengesParams = {
        approvalStatus: CHALLENGE_APPROVAL_STATUS.PENDING_APPROVAL,
        enabled: isProjectsReady,
        name: normalizeSearchValue(challengeNameSearch) || undefined,
        page,
        perPage,
        projectId: selectedProjectId || undefined,
        projectIds: !isAdmin && !selectedProjectId ? fullWriteProjectIds : undefined,
        sortBy: 'updated',
        sortOrder: 'desc',
        status: CHALLENGE_STATUS.DRAFT,
    }

    const challengesResult: UseFetchChallengesResult = useFetchChallenges(challengeFetchParams)

    const memberProjectNames = useMemo(() => {
        const names = new Map<string, string>()

        projectsResult.projects.forEach(project => {
            const projectId = String(project.id || '')
            if (projectId && project.name) {
                names.set(projectId, project.name)
            }
        })

        return names
    }, [projectsResult.projects])

    // Look up names only for projects shown in the table that aren't already known.
    const unknownProjectIds = useMemo(
        () => challengesResult.challenges
            .map(getProjectId)
            .filter(projectId => !!projectId && !memberProjectNames.has(projectId)),
        [challengesResult.challenges, memberProjectNames],
    )
    const displayedProjectsResult: UseFetchProjectsByIdsResult = useFetchProjectsByIds(unknownProjectIds)

    const projectNames = useMemo(() => {
        const names = new Map(memberProjectNames)

        displayedProjectsResult.projects.forEach(project => {
            names.set(String(project.id), project.name)
        })

        return names
    }, [displayedProjectsResult.projects, memberProjectNames])

    const projectOptions = useMemo<ProjectOption[]>(
        () => accessibleProjects
            .filter(project => !!project.id)
            .map(project => ({
                label: project.name || String(project.id),
                value: String(project.id),
            })),
        [accessibleProjects],
    )

    const selectedProjectOption = useMemo<ProjectOption | undefined>(
        () => projectOptions.find(opt => opt.value === selectedProjectId) ?? undefined,
        [projectOptions, selectedProjectId],
    )

    function handleChallengeNameSearch(event: ChangeEvent<HTMLInputElement>): void {
        setChallengeNameSearch(event.target.value)
        setPage(1)
    }

    function handleProjectIdChange(projectId: string | undefined): void {
        setSelectedProjectId(projectId ?? '')
        setPage(1)
    }

    function handleProjectSelect(option: SingleValue<ProjectOption>): void {
        handleProjectIdChange(option?.value)
    }

    function handlePageChange(newPage: number): void {
        setPage(newPage)
    }

    function handlePerPageChange(newPerPage: number): void {
        setPerPage(newPerPage)
        setPage(1)
    }

    const errorMessage = challengesResult.error?.message || projectsResult.error?.message
    const totalPendingApprovals = challengesResult.metadata.total ?? 0
    const shouldShowPagination = !errorMessage && totalPendingApprovals > 0

    return (
        <PageWrapper
            pageTitle='Budget Approvals'
            breadCrumb={[]}
        >
            {errorMessage
                ? <div className={styles.errorBanner}>{errorMessage}</div>
                : undefined}

            <div className={styles.searchRow}>
                <div className={styles.searchField}>
                    <label htmlFor='budget-approvals-project-select'>Project</label>
                    {isAdmin
                        ? (
                            <ProjectSearchSelect
                                inputId='budget-approvals-project-select'
                                onChange={handleProjectIdChange}
                                placeholder='Search project name'
                                status={PROJECT_STATUS.ACTIVE}
                                value={selectedProjectId || undefined}
                            />
                        )
                        : (
                            <Select
                                inputId='budget-approvals-project-select'
                                className='react-select-container'
                                classNamePrefix='select'
                                isClearable
                                isLoading={projectsResult.isLoading}
                                onChange={handleProjectSelect}
                                options={projectOptions}
                                placeholder='Search project name'
                                value={selectedProjectOption}
                            />
                        )}
                </div>
                <div className={styles.searchField}>
                    <label htmlFor='budget-approvals-challenge-search'>Challenge name</label>
                    <input
                        id='budget-approvals-challenge-search'
                        className={styles.searchInput}
                        onChange={handleChallengeNameSearch}
                        placeholder='Search challenge name'
                        type='text'
                        value={challengeNameSearch}
                    />
                </div>
            </div>

            <div className={styles.summaryRow}>
                {totalPendingApprovals}
                {' '}
                pending approvals
            </div>

            <table className={styles.table}>
                <thead>
                    <tr>
                        <th>Project Name</th>
                        <th>Challenge Name</th>
                        <th className={styles.actionHeader}>Action</th>
                    </tr>
                </thead>
                <tbody>
                    {challengesResult.challenges.length === 0
                        ? (
                            <tr>
                                <td colSpan={3} className={styles.emptyCell}>
                                    {challengesResult.isLoading || (!isAdmin && projectsResult.isLoading) ? (
                                        'Loading ...'
                                    ) : (
                                        'No pending budget approvals found.'
                                    )}
                                </td>
                            </tr>
                        )
                        : challengesResult.challenges.map(challenge => {
                            const projectId = getProjectId(challenge)
                            const projectName = getProjectName(projectNames, projectId)
                            const challengePath = buildChallengePath(challenge, projectId)

                            return (
                                <tr key={challenge.id}>
                                    <td>
                                        <Link className={styles.nameLink} to={buildProjectPath(projectId)}>
                                            {projectName}
                                        </Link>
                                    </td>
                                    <td>
                                        <Link className={styles.nameLink} to={challengePath}>{challenge.name}</Link>
                                    </td>
                                    <td className={styles.actionCell}>
                                        <Link
                                            aria-label={`Open ${challenge.name} details`}
                                            className={styles.actionLink}
                                            to={challengePath}
                                        >
                                            <IconOutline.ExternalLinkIcon className={styles.actionIcon} />
                                        </Link>
                                    </td>
                                </tr>
                            )
                        })}
                </tbody>
            </table>

            {shouldShowPagination
                ? (
                    <Pagination
                        itemLabel='pending approvals'
                        onPageChange={handlePageChange}
                        onPerPageChange={handlePerPageChange}
                        page={challengesResult.metadata.page ?? page}
                        perPage={challengesResult.metadata.perPage ?? perPage}
                        total={totalPendingApprovals}
                    />
                )
                : undefined}
        </PageWrapper>
    )
}

export default BudgetApprovalsPage
