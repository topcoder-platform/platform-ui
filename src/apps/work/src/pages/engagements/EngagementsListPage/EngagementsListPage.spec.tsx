/* eslint-disable no-var, global-require, @typescript-eslint/no-var-requires */
/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports */
import type { Context, PropsWithChildren, ReactNode } from 'react'
import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { WorkAppContextModel } from '../../../lib/models/WorkAppContextModel.model'
import {
    useFetchEngagements,
    useFetchProject,
    useFetchProjects,
} from '../../../lib/hooks'
import { deleteEngagement } from '../../../lib/services'
import {
    canCreateEngagement,
    canViewAllEngagements,
    checkTalentManager,
    formatEngagementStatus,
    getAssignedMembersCount,
    showErrorToast,
    showSuccessToast,
} from '../../../lib/utils'

import { EngagementsListPage } from './EngagementsListPage'

var mockWorkAppContext: Context<WorkAppContextModel>

jest.mock('~/apps/review/src/lib/components/PageWrapper', () => ({
    PageWrapper: (
        props: PropsWithChildren<{ pageTitle?: string; rightHeader?: ReactNode; titleAction?: ReactNode }>,
    ) => (
        <div>
            <div data-testid='page-right-header'>{props.rightHeader}</div>
            <h1>{props.pageTitle}</h1>
            {props.titleAction}
            <div data-testid='page-content'>{props.children}</div>
        </div>
    ),
}), {
    virtual: true,
})
jest.mock('~/libs/ui', () => ({
    Button: (props: {
        disabled?: boolean
        label: string
        onClick?: () => void
        primary?: boolean
        secondary?: boolean
    }) => (
        <button
            data-primary={props.primary ? 'true' : 'false'}
            data-secondary={props.secondary ? 'true' : 'false'}
            disabled={props.disabled}
            onClick={props.onClick}
            type='button'
        >
            {props.label}
        </button>
    ),
    IconOutline: {
        DocumentTextIcon: () => <span>document-icon</span>,
        ExternalLinkIcon: () => <span>external-link-icon</span>,
        PencilIcon: () => <span>pencil-icon</span>,
        UserIcon: () => <span>user-icon</span>,
    },
    InputCheckbox: (props: {
        checked?: boolean
        label: string
        onClick?: () => void
    }) => (
        <label>
            <input
                checked={!!props.checked}
                onClick={props.onClick}
                readOnly
                type='checkbox'
            />
            {props.label}
        </label>
    ),
}), {
    virtual: true,
})
jest.mock('../../../lib/constants', () => ({
    ENGAGEMENTS_APP_URL: 'https://engagements.example.com',
    PAGE_SIZE: 10,
    PROJECT_STATUS: {
        ACTIVE: 'active',
    },
}))
jest.mock('../../../config/routes.config', () => ({
    rootRoute: '/work',
}))
jest.mock('../../../lib/components', () => ({
    ApprovedTimesheetsTab: (props: { excludeTestProjects?: boolean }) => (
        <div
            data-exclude-test-projects={props.excludeTestProjects ? 'true' : 'false'}
            data-testid='approved-timesheets-tab'
        />
    ),
    ConfirmationModal: (props: {
        cancelText?: string
        confirmDisabled?: boolean
        confirmText?: string
        message: string
        onCancel: () => void
        onConfirm: () => void
        title: string
    }) => (
        <div role='dialog'>
            <h2>{props.title}</h2>
            <p>{props.message}</p>
            <button onClick={props.onCancel} type='button'>
                {props.cancelText || 'Cancel'}
            </button>
            <button
                disabled={props.confirmDisabled}
                onClick={props.onConfirm}
                type='button'
            >
                {props.confirmText || 'Confirm'}
            </button>
        </div>
    ),
    EngagementAssignmentsTable: (props: {
        backUrl: string
        rows: Array<{
            assignment: { id: number | string; memberHandle: string }
            customerName: string
            engagement: { title?: string }
            projectId: string
            projectName: string
        }>
    }) => (
        <div data-testid='assignments-table' data-back-url={props.backUrl}>
            {props.rows.map(row => (
                <div
                    key={row.assignment.id}
                    data-customer-name={row.customerName}
                    data-testid='assignment-row'
                >
                    {`${row.assignment.memberHandle} | ${row.engagement.title} | ${row.projectName}`}
                </div>
            ))}
        </div>
    ),
    EngagementLeadsPanel: () => <div data-testid='engagement-leads-panel' />,
    EngagementsFilter: function MockEngagementsFilter(props: {
        filters: { memberHandle?: string; status?: string[]; title?: string }
        onFiltersChange: (nextFilters: { memberHandle?: string; status?: string[]; title?: string }) => void
        showMemberHandleFilter?: boolean
    }) {
        function handleApplyTitleFilter(): void {
            props.onFiltersChange({
                ...props.filters,
                title: 'test pro',
            })
        }

        function handleApplyStatusFilter(): void {
            props.onFiltersChange({
                ...props.filters,
                status: ['Open', 'Active'],
            })
        }

        function handleApplyMemberHandleFilter(): void {
            props.onFiltersChange({
                ...props.filters,
                memberHandle: 'assigned_member',
            })
        }

        return (
            <div>
                <button
                    type='button'
                    onClick={handleApplyTitleFilter}
                >
                    Apply title filter
                </button>
                <button
                    type='button'
                    onClick={handleApplyStatusFilter}
                >
                    Apply status filter
                </button>
                {props.showMemberHandleFilter && (
                    <button type='button' onClick={handleApplyMemberHandleFilter}>
                        Apply member handle filter
                    </button>
                )}
            </div>
        )
    },
    ErrorMessage: (props: { message: string }) => <div>{props.message}</div>,
    LoadingSpinner: () => <div>Loading</div>,
    Pagination: () => <div>Pagination</div>,
    PaidWorkPeriodsTab: (props: { excludeTestProjects?: boolean }) => (
        <div
            data-exclude-test-projects={props.excludeTestProjects ? 'true' : 'false'}
            data-testid='paid-work-periods-tab'
        />
    ),
    PendingTimesheetApprovalsTab: (props: { excludeTestProjects?: boolean }) => (
        <div
            data-exclude-test-projects={props.excludeTestProjects ? 'true' : 'false'}
            data-testid='pending-timesheet-approvals-tab'
        />
    ),
    PendingTimesheetSubmissionsTab: (props: { excludeTestProjects?: boolean }) => (
        <div
            data-exclude-test-projects={props.excludeTestProjects ? 'true' : 'false'}
            data-testid='pending-timesheet-submissions-tab'
        />
    ),
    ProjectBillingAccountExpiredNotice: () => <div>Billing Notice</div>,
    ProjectListTabs: () => <div>Project Tabs</div>,
    ProjectStatus: (props: { status: string }) => <div>{`Project Status: ${props.status}`}</div>,
    WorkPeriodSummaryTab: (props: { excludeTestProjects?: boolean }) => (
        <div
            data-exclude-test-projects={props.excludeTestProjects ? 'true' : 'false'}
            data-testid='work-period-summary-tab'
        />
    ),
}))
jest.mock('../../../lib/contexts', () => {
    const React = require('react') as typeof import('react')

    mockWorkAppContext = React.createContext<WorkAppContextModel>({
        isAdmin: false,
        isAnonymous: false,
        isCopilot: false,
        isManager: false,
        isReadOnly: false,
        loginUserInfo: undefined,
        userRoles: [],
    })

    return {
        WorkAppContext: mockWorkAppContext,
    }
})
jest.mock('../../../lib/hooks', () => ({
    useFetchEngagements: jest.fn(),
    useFetchProject: jest.fn(),
    useFetchProjects: jest.fn(),
}))
jest.mock('../../../lib/services', () => ({
    deleteEngagement: jest.fn(),
}))
jest.mock('../../../lib/utils', () => ({
    canCreateEngagement: jest.fn(() => false),
    canViewAllEngagements: jest.fn((roles: string[] = []) => (
        roles.includes('administrator') || roles.includes('talent manager')
    )),
    checkCanManageProject: jest.fn(() => false),
    checkTalentManager: jest.fn((roles: string[] = []) => roles.includes('talent manager')),
    extractErrorMessage: jest.fn(
        (error: { message?: string } | undefined, fallback: string) => error?.message || fallback,
    ),
    formatEngagementStatus: jest.fn((status?: string) => status || ''),
    getApplicationsCount: jest.fn(() => 0),
    getAssignedMembersCount: jest.fn(() => 0),
    getEngagementStatusPillVariant: jest.fn(() => 'gray'),
    showErrorToast: jest.fn(),
    showSuccessToast: jest.fn(),
}))

const mockedDeleteEngagement = deleteEngagement as jest.Mock
const mockedUseFetchEngagements = useFetchEngagements as jest.Mock
const mockedUseFetchProject = useFetchProject as jest.Mock
const mockedUseFetchProjects = useFetchProjects as jest.Mock
const mockedCanCreateEngagement = canCreateEngagement as jest.Mock
const mockedCanViewAllEngagements = canViewAllEngagements as jest.Mock
const mockedCheckTalentManager = checkTalentManager as jest.Mock
const mockedFormatEngagementStatus = formatEngagementStatus as jest.Mock
const mockedGetAssignedMembersCount = getAssignedMembersCount as jest.Mock
const mockedShowErrorToast = showErrorToast as jest.Mock
const mockedShowSuccessToast = showSuccessToast as jest.Mock

const defaultContextValue: WorkAppContextModel = {
    isAdmin: true,
    isAnonymous: false,
    isCopilot: false,
    isManager: false,
    isReadOnly: false,
    loginUserInfo: {
        email: 'admin@example.com',
        exp: 0,
        handle: 'admin-user',
        iat: 0,
        roles: ['administrator'],
        userId: 12345,
    } as WorkAppContextModel['loginUserInfo'],
    userRoles: ['administrator'],
}

const projectManagerContextValue: WorkAppContextModel = {
    ...defaultContextValue,
    isAdmin: false,
    isManager: true,
    loginUserInfo: {
        ...defaultContextValue.loginUserInfo,
        roles: ['project manager'],
    } as WorkAppContextModel['loginUserInfo'],
    userRoles: ['project manager'],
}
const talentManagerContextValue: WorkAppContextModel = {
    ...defaultContextValue,
    isAdmin: false,
    isManager: true,
    loginUserInfo: {
        ...defaultContextValue.loginUserInfo,
        roles: ['talent manager'],
    } as WorkAppContextModel['loginUserInfo'],
    userRoles: ['talent manager'],
}

const copilotContextValue: WorkAppContextModel = {
    ...defaultContextValue,
    isAdmin: false,
    isCopilot: true,
    isManager: false,
    loginUserInfo: {
        ...defaultContextValue.loginUserInfo,
        roles: ['copilot'],
    } as WorkAppContextModel['loginUserInfo'],
    userRoles: ['copilot'],
}

const sampleEngagement = {
    anticipatedStart: 'IMMEDIATE',
    applications: [],
    assignedMemberHandles: [],
    assignments: [],
    compensationRange: '$1000-$2000',
    countries: [],
    createdAt: '2026-03-25T00:00:00.000Z',
    description: 'Engagement description',
    durationWeeks: 4,
    id: 111,
    isPrivate: true,
    projectId: 200,
    requiredMemberCount: 1,
    role: 'SOFTWARE_DEVELOPER',
    skills: [],
    status: 'Open',
    timezones: [],
    title: 'Test private mar 25',
    updatedAt: '2026-03-25T00:00:00.000Z',
    workload: 'FULL_TIME',
}

const olderEngagement = {
    ...sampleEngagement,
    anticipatedStart: 'IMMEDIATE',
    createdAt: '2026-03-24T00:00:00.000Z',
    id: 112,
    title: 'Older engagement',
    updatedAt: '2026-03-24T00:00:00.000Z',
}

const newerEngagement = {
    ...sampleEngagement,
    anticipatedStart: 'FEW_WEEKS',
    createdAt: '2026-03-26T00:00:00.000Z',
    id: 113,
    title: 'Newer engagement',
    updatedAt: '2026-03-26T00:00:00.000Z',
}

function renderPage(
    route: string,
    path: string,
    contextValue: WorkAppContextModel = defaultContextValue,
): void {
    const MockWorkAppContext = mockWorkAppContext

    render(
        <MockWorkAppContext.Provider value={contextValue}>
            <MemoryRouter initialEntries={[route]}>
                <Routes>
                    <Route path={path} element={<EngagementsListPage />} />
                </Routes>
            </MemoryRouter>
        </MockWorkAppContext.Provider>,
    )
}

describe('EngagementsListPage', () => {
    beforeEach(() => {
        jest.clearAllMocks()

        mockedCanViewAllEngagements.mockImplementation((roles: string[] = []) => (
            roles.includes('administrator') || roles.includes('talent manager')
        ))
        mockedCheckTalentManager.mockImplementation((roles: string[] = []) => roles.includes('talent manager'))
        mockedUseFetchEngagements.mockReturnValue({
            engagements: [],
            error: undefined,
            isLoading: false,
            mutate: jest.fn(),
        })
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: undefined,
        })
        mockedUseFetchProjects.mockReturnValue({
            error: undefined,
            isLoading: false,
            isValidating: false,
            projects: [],
        })
        mockedDeleteEngagement.mockResolvedValue(undefined)
        mockedFormatEngagementStatus.mockImplementation((status?: string) => status || '')
    })

    it('blocks copilot users from opening project engagement routes directly', () => {
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: {
                id: 200,
                name: 'Payment Testing',
                status: 'active',
            },
        })

        renderPage('/projects/200/engagements', '/projects/:projectId/engagements', copilotContextValue)

        expect(screen.getByRole('heading', { level: 1, name: 'Payment Testing' }))
            .toBeTruthy()
        expect(screen.getByText('Project Tabs'))
            .toBeTruthy()
        expect(screen.getByText('You need Admin or Talent Manager role to view engagements.'))
            .toBeTruthy()
        expect(mockedUseFetchEngagements)
            .toHaveBeenLastCalledWith(
                '200',
                {
                    includePrivate: false,
                    projectId: '200',
                    projectIds: undefined,
                    sortBy: undefined,
                    sortOrder: undefined,
                    status: undefined,
                },
                {
                    enabled: false,
                },
            )
    })

    it('keeps the project name unchanged for project-scoped engagement tabs', () => {
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: {
                id: 200,
                name: 'Payment Testing',
                status: 'active',
            },
        })

        renderPage('/projects/200/engagements', '/projects/:projectId/engagements')

        expect(screen.getByRole('heading', { level: 1, name: 'Payment Testing' }))
            .toBeTruthy()
        expect(screen.queryByText('Payment Testing Engagements'))
            .toBeNull()
    })

    it('renders the project status badge in the project-scoped header actions', () => {
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: {
                id: 200,
                name: 'Payment Testing',
                status: 'active',
            },
        })

        renderPage('/projects/200/engagements', '/projects/:projectId/engagements')

        expect(screen.getByText('Project Status: active'))
            .toBeTruthy()
    })

    it('renders create engagement in the page header and removes create challenge from the page', () => {
        mockedCanCreateEngagement.mockReturnValue(true)
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: {
                id: 200,
                name: 'Payment Testing',
                status: 'active',
            },
        })

        renderPage('/projects/200/engagements', '/projects/:projectId/engagements')

        const pageRightHeader = screen.getByTestId('page-right-header')
        const pageContent = screen.getByTestId('page-content')
        const createEngagementButton = within(pageRightHeader)
            .getByRole('button', { name: 'Create Engagement' })

        expect(within(pageRightHeader)
            .queryByRole('button', { name: 'Create Challenge' }))
            .toBeNull()
        expect(screen.queryByRole('button', { name: 'Create Challenge' }))
            .toBeNull()
        expect(within(pageContent)
            .queryByRole('button', { name: 'Create Engagement' }))
            .toBeNull()
        expect(createEngagementButton.getAttribute('data-primary'))
            .toBe('true')
        expect(createEngagementButton.getAttribute('data-secondary'))
            .toBe('false')
    })

    it('keeps the name filter out of engagement fetch requests', async () => {
        renderPage('/engagements', '/engagements')

        fireEvent.click(screen.getByRole('button', { name: 'Apply title filter' }))

        await waitFor(() => {
            expect(mockedUseFetchEngagements)
                .toHaveBeenLastCalledWith(
                    undefined,
                    {
                        includePrivate: true,
                        projectId: undefined,
                        sortBy: 'createdAt',
                        sortOrder: 'desc',
                        status: undefined,
                    },
                    {
                        enabled: true,
                    },
                )
        })
    })

    it('passes selected engagement statuses to engagement fetch requests', async () => {
        renderPage('/engagements', '/engagements')

        fireEvent.click(screen.getByRole('button', { name: 'Apply status filter' }))

        await waitFor(() => {
            expect(mockedUseFetchEngagements)
                .toHaveBeenLastCalledWith(
                    undefined,
                    {
                        includePrivate: true,
                        projectId: undefined,
                        sortBy: 'createdAt',
                        sortOrder: 'desc',
                        status: ['Open', 'Active'],
                    },
                    {
                        enabled: true,
                    },
                )
        })
    })

    it('renders the engagement view link without the legacy opportunities path segment', () => {
        mockedUseFetchEngagements.mockReturnValue({
            engagements: [
                {
                    id: 'plJi6KV_jDjdtowUlQbFx',
                    isPrivate: false,
                    projectId: 200,
                    projectName: 'Payment Testing',
                    status: 'open',
                    title: 'Test engagement',
                },
            ],
            error: undefined,
            isLoading: false,
            mutate: jest.fn(),
        })

        renderPage('/engagements', '/engagements')

        expect(screen.getByRole('link', { name: /View Post/i })
            .getAttribute('href'))
            .toBe('https://engagements.example.com/plJi6KV_jDjdtowUlQbFx')
    })

    it('links engagement titles to the details page on the all engagements route', () => {
        mockedUseFetchEngagements.mockReturnValue({
            engagements: [sampleEngagement],
            error: undefined,
            isLoading: false,
            mutate: jest.fn(),
        })

        renderPage('/engagements', '/engagements')

        expect(screen.getByRole('link', { name: sampleEngagement.title })
            .getAttribute('href'))
            .toBe('/work/projects/200/engagements/111/view')
    })

    it('links engagement titles to the details page on project engagement routes', () => {
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: {
                id: 200,
                name: 'Payment Testing',
                status: 'active',
            },
        })
        mockedUseFetchEngagements.mockReturnValue({
            engagements: [
                {
                    ...sampleEngagement,
                    projectId: undefined,
                },
            ],
            error: undefined,
            isLoading: false,
            mutate: jest.fn(),
        })

        renderPage('/projects/200/engagements', '/projects/:projectId/engagements')

        expect(screen.getByRole('link', { name: sampleEngagement.title })
            .getAttribute('href'))
            .toBe('/work/projects/200/engagements/111/view')
    })

    it('links zero assigned member counts to the assignees page when completed assignments exist', () => {
        mockedGetAssignedMembersCount.mockReturnValue(0)
        mockedUseFetchEngagements.mockReturnValue({
            engagements: [
                {
                    ...sampleEngagement,
                    assignments: [
                        {
                            agreementRate: '1000',
                            endDate: '2026-04-30T00:00:00.000Z',
                            engagementId: 111,
                            id: 'assignment-1',
                            memberHandle: 'finished_member',
                            memberId: 123,
                            otherRemarks: '',
                            startDate: '2026-04-01T00:00:00.000Z',
                            status: 'COMPLETED',
                            termsAccepted: true,
                        },
                    ],
                },
            ],
            error: undefined,
            isLoading: false,
            mutate: jest.fn(),
        })

        renderPage('/engagements', '/engagements')

        const row = screen.getByText(sampleEngagement.title)
            .closest('tr') as HTMLTableRowElement
        const zeroCountLinks = within(row)
            .getAllByRole('link', { name: '0' })

        expect(zeroCountLinks.some(link => (
            link.getAttribute('href') === '/work/projects/200/engagements/111/assignments'
        )))
            .toBe(true)
    })

    it('scopes all-engagements fetches to member projects for talent managers', async () => {
        mockedUseFetchProjects.mockReturnValue({
            error: undefined,
            isLoading: false,
            isValidating: false,
            projects: [
                {
                    id: 200,
                    name: 'Payment Testing',
                },
                {
                    id: '300',
                    name: 'API Rollout',
                },
            ],
        })

        renderPage('/engagements', '/engagements', talentManagerContextValue)

        await waitFor(() => {
            expect(mockedUseFetchProjects)
                .toHaveBeenCalledWith({
                    enabled: true,
                    memberOnly: true,
                })
            expect(mockedUseFetchEngagements)
                .toHaveBeenLastCalledWith(
                    undefined,
                    {
                        includePrivate: true,
                        projectId: undefined,
                        projectIds: ['200', '300'],
                        sortBy: 'createdAt',
                        sortOrder: 'desc',
                        status: undefined,
                    },
                    {
                        enabled: true,
                    },
                )
        })
    })

    describe('assignments tab', () => {
        const engagementWithAssignments = {
            ...sampleEngagement,
            assignments: [
                {
                    id: 'a1',
                    memberHandle: 'first_member',
                    status: 'ASSIGNED',
                },
                {
                    id: 'a2',
                    memberHandle: 'second_member',
                    status: 'COMPLETED',
                },
            ],
            projectName: 'Payment Testing',
        }

        it('shows the engagements tab by default on the all engagements page', () => {
            mockedUseFetchEngagements.mockReturnValue({
                engagements: [engagementWithAssignments],
                error: undefined,
                isLoading: false,
                mutate: jest.fn(),
            })

            renderPage('/engagements', '/engagements')

            expect(screen.getByRole('tab', { name: 'Engagements' })
                .getAttribute('aria-selected'))
                .toBe('true')
            expect(screen.getByRole('tab', { name: 'Assignments' })
                .getAttribute('aria-selected'))
                .toBe('false')
            expect(screen.queryByTestId('assignments-table'))
                .toBeNull()
            expect(screen.getByRole('heading', { name: 'All Engagements' }))
                .toBeTruthy()
        })

        it('lists every assignment of every engagement when the assignments tab is selected', () => {
            mockedUseFetchEngagements.mockReturnValue({
                engagements: [
                    engagementWithAssignments,
                    {
                        ...olderEngagement,
                        assignments: [{
                            id: 'a3',
                            memberHandle: 'third_member',
                            status: 'SELECTED',
                        }],
                        projectName: 'API Rollout',
                    },
                ],
                error: undefined,
                isLoading: false,
                mutate: jest.fn(),
            })

            renderPage('/engagements', '/engagements')
            fireEvent.click(screen.getByRole('tab', { name: 'Assignments' }))

            expect(screen.getByRole('heading', { name: 'All Assignments' }))
                .toBeTruthy()
            expect(screen.getAllByTestId('assignment-row')
                .map(row => row.textContent))
                .toEqual([
                    'first_member | Test private mar 25 | Payment Testing',
                    'second_member | Test private mar 25 | Payment Testing',
                    'third_member | Older engagement | API Rollout',
                ])
            expect(screen.getByTestId('assignments-table')
                .getAttribute('data-back-url'))
                .toBe('/work/engagements?tab=assignments')
        })

        it('shows engagement leads on the leads tab without loading engagements', () => {
            renderPage('/engagements', '/engagements')
            fireEvent.click(screen.getByRole('tab', { name: 'Leads' }))

            expect(screen.getByRole('tab', { name: 'Leads' })
                .getAttribute('aria-selected'))
                .toBe('true')
            expect(screen.getByRole('heading', { name: 'Leads' }))
                .toBeTruthy()
            expect(screen.getByTestId('engagement-leads-panel'))
                .toBeTruthy()
            expect(mockedUseFetchEngagements.mock.calls.at(-1)?.[2])
                .toEqual(expect.objectContaining({ enabled: false }))
        })

        it('opens the leads tab from the url', () => {
            renderPage('/engagements?tab=leads&leadType=wipro-direct', '/engagements')

            expect(screen.getByTestId('engagement-leads-panel'))
                .toBeTruthy()
        })

        it('opens the assignments tab from the url', () => {
            mockedUseFetchEngagements.mockReturnValue({
                engagements: [engagementWithAssignments],
                error: undefined,
                isLoading: false,
                mutate: jest.fn(),
            })

            renderPage('/engagements?tab=assignments', '/engagements')

            expect(screen.getByRole('tab', { name: 'Assignments' })
                .getAttribute('aria-selected'))
                .toBe('true')
            expect(screen.getAllByTestId('assignment-row'))
                .toHaveLength(2)
        })

        it('does not narrow assignments by the engagement status filter', async () => {
            renderPage('/engagements', '/engagements')

            fireEvent.click(screen.getByRole('button', { name: 'Apply status filter' }))
            await waitFor(() => {
                expect(mockedUseFetchEngagements.mock.lastCall?.[1])
                    .toEqual(expect.objectContaining({ status: ['Open', 'Active'] }))
            })

            fireEvent.click(screen.getByRole('tab', { name: 'Assignments' }))

            await waitFor(() => {
                expect(mockedUseFetchEngagements.mock.lastCall?.[1])
                    .toEqual(expect.objectContaining({ status: undefined }))
            })
        })

        it('keeps talent managers scoped to their member projects', async () => {
            mockedUseFetchProjects.mockReturnValue({
                error: undefined,
                isLoading: false,
                isValidating: false,
                projects: [{
                    id: 200,
                    name: 'Payment Testing',
                }],
            })

            renderPage('/engagements?tab=assignments', '/engagements', talentManagerContextValue)

            expect(screen.getByTestId('assignments-table'))
                .toBeTruthy()
            await waitFor(() => {
                expect(mockedUseFetchEngagements)
                    .toHaveBeenLastCalledWith(
                        undefined,
                        expect.objectContaining({
                            includePrivate: true,
                            projectIds: ['200'],
                        }),
                        {
                            enabled: true,
                        },
                    )
            })
        })

        it('passes the project customer to the assignment rows', () => {
            mockedUseFetchEngagements.mockReturnValue({
                engagements: [{
                    ...engagementWithAssignments,
                    project: {
                        customer: 'Acme Corp',
                        id: '200',
                        name: 'Payment Testing',
                    },
                }],
                error: undefined,
                isLoading: false,
                mutate: jest.fn(),
            })

            renderPage('/engagements?tab=assignments', '/engagements')

            expect(screen.getAllByTestId('assignment-row')
                .map(row => row.getAttribute('data-customer-name')))
                .toEqual(['Acme Corp', 'Acme Corp'])
        })

        it('asks for last paid dates only on the assignments tab', async () => {
            renderPage('/engagements', '/engagements')

            expect(mockedUseFetchEngagements.mock.lastCall?.[1].includeLastPaidAt)
                .toBeUndefined()

            fireEvent.click(screen.getByRole('tab', { name: 'Assignments' }))

            await waitFor(() => {
                expect(mockedUseFetchEngagements.mock.lastCall?.[1])
                    .toEqual(expect.objectContaining({ includeLastPaidAt: true }))
            })
        })

        it('hides test projects on every tab once checked', async () => {
            renderPage('/engagements', '/engagements')

            expect(mockedUseFetchEngagements.mock.lastCall?.[1].excludeTestProjects)
                .toBeUndefined()

            fireEvent.click(screen.getByRole('checkbox', { name: 'Hide test projects' }))

            await waitFor(() => {
                expect(mockedUseFetchEngagements.mock.lastCall?.[1])
                    .toEqual(expect.objectContaining({ excludeTestProjects: true }))
            })

            fireEvent.click(screen.getByRole('tab', { name: 'Assignments' }))

            await waitFor(() => {
                expect(mockedUseFetchEngagements.mock.lastCall?.[1])
                    .toEqual(expect.objectContaining({
                        excludeTestProjects: true,
                        includeLastPaidAt: true,
                    }))
            })

            fireEvent.click(screen.getByRole('tab', { name: 'Work Periods' }))
            fireEvent.click(screen.getByRole('tab', { name: 'Approved Timesheets' }))

            expect(screen.getByTestId('approved-timesheets-tab')
                .getAttribute('data-exclude-test-projects'))
                .toBe('true')
        })

        it('groups the timesheet tabs under a Work Periods tab', () => {
            renderPage('/engagements', '/engagements')

            expect(screen.getAllByRole('tab')
                .map(tab => tab.textContent))
                .toEqual(['Engagements', 'Assignments', 'Work Periods', 'Leads'])

            fireEvent.click(screen.getByRole('tab', { name: 'Work Periods' }))

            const timesheetTabs = screen.getByRole('tablist', { name: 'Work Periods' })

            expect(Array.from(timesheetTabs.querySelectorAll('[role="tab"]'))
                .map(tab => tab.textContent))
                .toEqual([
                    'Summary',
                    'Pending Timesheet Submissions',
                    'Pending Timesheet Approvals',
                    'Approved Timesheets',
                    'Paid Work Periods',
                ])
            expect(screen.getByRole('tab', { name: 'Work Periods' })
                .getAttribute('aria-selected'))
                .toBe('true')
            // Opens on the first tab, the summary.
            expect(screen.getByTestId('work-period-summary-tab'))
                .toBeTruthy()
            expect(screen.getByRole('heading', { name: 'Work Period Summary' }))
                .toBeTruthy()

            fireEvent.click(screen.getByRole('tab', { name: 'Pending Timesheet Approvals' }))

            expect(screen.getByTestId('pending-timesheet-approvals-tab'))
                .toBeTruthy()
            expect(screen.getByRole('tab', { name: 'Pending Timesheet Approvals' })
                .getAttribute('aria-selected'))
                .toBe('true')
            expect(screen.getByRole('tab', { name: 'Work Periods' })
                .getAttribute('aria-selected'))
                .toBe('true')

            fireEvent.click(screen.getByRole('tab', { name: 'Paid Work Periods' }))

            expect(screen.getByTestId('paid-work-periods-tab'))
                .toBeTruthy()
            expect(screen.getByRole('heading', { name: 'Paid Work Periods' }))
                .toBeTruthy()
        })

        it.each([
            ['pending-timesheet-submissions', 'pending-timesheet-submissions-tab'],
            ['pending-timesheet-approvals', 'pending-timesheet-approvals-tab'],
            ['approved-timesheets', 'approved-timesheets-tab'],
            ['paid-work-periods', 'paid-work-periods-tab'],
            ['work-period-summary', 'work-period-summary-tab'],
            // Links made while the tab was called Timesheets still open it.
            ['timesheets', 'work-period-summary-tab'],
            ['work-periods', 'work-period-summary-tab'],
        ])('opens ?tab=%s inside the Work Periods tab', (tab, testId) => {
            renderPage(`/engagements?tab=${tab}`, '/engagements')

            expect(screen.getByTestId(testId))
                .toBeTruthy()
            expect(screen.getByRole('tab', { name: 'Work Periods' })
                .getAttribute('aria-selected'))
                .toBe('true')
        })

        it('hides the administrator-only tabs under Work Periods from everyone else', () => {
            renderPage('/engagements', '/engagements', talentManagerContextValue)

            fireEvent.click(screen.getByRole('tab', { name: 'Work Periods' }))

            const timesheetTabs = screen.getByRole('tablist', { name: 'Work Periods' })

            expect(Array.from(timesheetTabs.querySelectorAll('[role="tab"]'))
                .map(tab => tab.textContent))
                .toEqual(['Summary', 'Approved Timesheets', 'Paid Work Periods'])
            expect(screen.getByTestId('work-period-summary-tab'))
                .toBeTruthy()
        })

        it.each([
            'pending-timesheet-submissions',
            'pending-timesheet-approvals',
        ])('keeps ?tab=%s from non-administrators', tab => {
            renderPage(`/engagements?tab=${tab}`, '/engagements', talentManagerContextValue)

            expect(screen.queryByTestId(`${tab}-tab`))
                .toBeNull()
            expect(screen.queryByRole('tablist', { name: 'Work Periods' }))
                .toBeNull()
            expect(screen.getByRole('tab', { name: 'Engagements' })
                .getAttribute('aria-selected'))
                .toBe('true')
        })

        it('does not offer the leads tab on project engagement routes', () => {
            renderPage('/projects/100/engagements?tab=leads', '/projects/:projectId/engagements')

            expect(screen.queryByRole('tab', { name: 'Leads' }))
                .toBeNull()
            expect(screen.queryByTestId('engagement-leads-panel'))
                .toBeNull()
        })

        it('does not offer the tabs on project engagement routes', () => {
            renderPage(
                '/projects/200/engagements?tab=assignments',
                '/projects/:projectId/engagements',
            )

            expect(screen.queryByRole('tab', { name: 'Assignments' }))
                .toBeNull()
            expect(screen.queryByTestId('assignments-table'))
                .toBeNull()
            expect(screen.getByText('Project Tabs'))
                .toBeTruthy()
            expect(screen.queryByRole('checkbox', { name: 'Hide test projects' }))
                .toBeNull()
        })
    })

    it('waits for talent manager project scope before loading all engagements', () => {
        mockedUseFetchProjects.mockReturnValue({
            error: undefined,
            isLoading: true,
            isValidating: false,
            projects: [],
        })

        renderPage('/engagements', '/engagements', talentManagerContextValue)

        expect(screen.getByText('Loading'))
            .toBeTruthy()
        expect(mockedUseFetchEngagements)
            .toHaveBeenLastCalledWith(
                undefined,
                {
                    includePrivate: true,
                    projectId: undefined,
                    projectIds: [],
                    sortBy: 'createdAt',
                    sortOrder: 'desc',
                    status: undefined,
                },
                {
                    enabled: false,
                },
            )
    })

    it('renders delete actions for admins on the all engagements page', () => {
        mockedUseFetchEngagements.mockReturnValue({
            engagements: [sampleEngagement],
            error: undefined,
            isLoading: false,
            mutate: jest.fn(),
        })

        renderPage('/engagements', '/engagements')

        const row = screen.getByText(sampleEngagement.title)
            .closest('tr') as HTMLTableRowElement

        expect(within(row)
            .getByRole('button', { name: 'Delete' }))
            .toBeTruthy()
    })

    it('orders all engagements by newest created date first', () => {
        mockedUseFetchEngagements.mockReturnValue({
            engagements: [olderEngagement, newerEngagement],
            error: undefined,
            isLoading: false,
            mutate: jest.fn(),
        })

        renderPage('/engagements', '/engagements')

        const rows = screen.getAllByRole('row')
            .slice(1)

        expect(within(rows[0])
            .getByText('Newer engagement'))
            .toBeTruthy()
        expect(within(rows[1])
            .getByText('Older engagement'))
            .toBeTruthy()
    })

    it('finds assigned engagements by member handle on the admin list', () => {
        mockedUseFetchEngagements.mockReturnValue({
            engagements: [
                { ...sampleEngagement, assignedMemberHandles: ['Assigned_Member'] },
                { ...olderEngagement, assignedMemberHandles: ['other_member'] },
            ],
            error: undefined,
            isLoading: false,
            mutate: jest.fn(),
        })

        renderPage('/engagements', '/engagements')
        fireEvent.click(screen.getByRole('button', { name: 'Apply member handle filter' }))

        expect(screen.getByText(sampleEngagement.title))
            .toBeTruthy()
        expect(screen.queryByText(olderEngagement.title))
            .toBeNull()
    })

    it('does not render delete actions for non-admin talent managers', () => {
        mockedUseFetchEngagements.mockReturnValue({
            engagements: [sampleEngagement],
            error: undefined,
            isLoading: false,
            mutate: jest.fn(),
        })

        renderPage('/engagements', '/engagements', talentManagerContextValue)

        const row = screen.getByText(sampleEngagement.title)
            .closest('tr') as HTMLTableRowElement

        expect(within(row)
            .queryByRole('button', { name: 'Delete' }))
            .toBeNull()
    })

    it('blocks project managers from opening project engagement routes directly', () => {
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: {
                id: 200,
                name: 'Payment Testing',
                status: 'active',
            },
        })
        mockedUseFetchEngagements.mockReturnValue({
            engagements: [sampleEngagement],
            error: undefined,
            isLoading: false,
            mutate: jest.fn(),
        })

        renderPage('/projects/200/engagements', '/projects/:projectId/engagements', projectManagerContextValue)

        expect(screen.getByRole('heading', { level: 1, name: 'Payment Testing' }))
            .toBeTruthy()
        expect(screen.getByText('Project Tabs'))
            .toBeTruthy()
        expect(screen.getByText('You need Admin or Talent Manager role to view engagements.'))
            .toBeTruthy()
        expect(screen.queryByText(sampleEngagement.title))
            .toBeNull()
        expect(mockedUseFetchEngagements)
            .toHaveBeenLastCalledWith(
                '200',
                {
                    includePrivate: false,
                    projectId: '200',
                    projectIds: undefined,
                    sortBy: undefined,
                    sortOrder: undefined,
                    status: undefined,
                },
                {
                    enabled: false,
                },
            )
        expect(mockedUseFetchProject)
            .toHaveBeenCalledWith('200')
    })

    it('deletes the selected engagement and refreshes the list', async () => {
        const mutate = jest.fn()
            .mockResolvedValue(undefined)

        mockedUseFetchEngagements.mockReturnValue({
            engagements: [sampleEngagement],
            error: undefined,
            isLoading: false,
            mutate,
        })

        renderPage('/engagements', '/engagements')

        fireEvent.click(screen.getByRole('button', { name: 'Delete' }))

        const confirmationDialog = screen.getByRole('dialog')
        fireEvent.click(within(confirmationDialog)
            .getByRole('button', { name: 'Delete' }))

        await waitFor(() => {
            expect(mockedDeleteEngagement)
                .toHaveBeenCalledWith(sampleEngagement.id)
            expect(mutate)
                .toHaveBeenCalled()
        })
        expect(mockedShowSuccessToast)
            .toHaveBeenCalledWith('Engagement deleted successfully.')
        expect(mockedShowErrorToast)
            .not.toHaveBeenCalled()
    })
})
