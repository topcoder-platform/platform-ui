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
    useFetchChallengeTypes,
    useFetchChallenges,
    useFetchProject,
} from '../../../lib/hooks'
import {
    buildProjectLandingPath,
    canCreateEngagement,
    checkCanEditProjectDetails,
    checkProjectAccess,
    getAuthAccessToken,
} from '../../../lib/utils'

import { ChallengesListPage } from './ChallengesListPage'

var mockWorkAppContext: Context<WorkAppContextModel>

jest.mock('~/config', () => ({
    EnvironmentConfig: new Proxy({}, {
        get: (): string => 'https://www.topcoder-dev.com',
    }),
}), { virtual: true })
jest.mock('@topcoder-platform/tc-auth-lib', () => ({
    decodeToken: jest.fn(),
}))
jest.mock('../../../lib/services/resources.service', () => ({
    fetchResourceRoles: jest.fn(),
    fetchResources: jest.fn(),
}))
jest.mock('~/apps/admin/src/lib/components/common/TableLoading', () => ({
    TableLoading: () => <div>Loading</div>,
}), {
    virtual: true,
})
jest.mock('~/apps/review/src/lib/components/PageWrapper', () => ({
    PageWrapper: (
        props: PropsWithChildren<{ pageTitle?: string; rightHeader?: ReactNode; titleAction?: ReactNode }>,
    ) => (
        <div>
            <div data-testid='page-right-header'>{props.rightHeader}</div>
            <h1>{props.pageTitle}</h1>
            <div data-testid='page-title-action'>{props.titleAction}</div>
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
        PencilIcon: () => <span>pencil-icon</span>,
        UserIcon: () => <span>user-icon</span>,
    },
}), {
    virtual: true,
})
jest.mock('../../../lib', () => ({
    COPILOTS_APP_URL: 'https://copilots.example.com',
    PAGE_SIZE: 10,
    PROJECT_STATUS: {
        ACTIVE: 'active',
        CANCELLED: 'cancelled',
        COMPLETED: 'completed',
    },
}))
jest.mock('../../../lib/components', () => ({
    ChallengesFilter: (props: {
        dashboardMode?: boolean
        onResetFilters?: () => void
        projectSearchMemberOnly?: boolean
    }) => (
        <button
            data-dashboard-mode={String(!!props.dashboardMode)}
            data-project-search-member-only={String(!!props.projectSearchMemberOnly)}
            data-testid='challenges-filter'
            onClick={props.onResetFilters}
            type='button'
        >
            Reset Filters
        </button>
    ),
    ChallengesTable: () => <div>Challenges Table</div>,
    CopilotOpportunitiesModal: (props: { onClose: () => void; projectId: string }) => (
        <div data-testid='copilot-opportunities-modal'>
            <span>{`Copilot Requests for ${props.projectId}`}</span>
            <button onClick={props.onClose} type='button'>
                Close Copilot Requests
            </button>
        </div>
    ),
    ErrorMessage: (props: { message: string }) => <div>{props.message}</div>,
    Pagination: (props: { onPerPageChange: (perPage: number) => void }) => {
        function handlePerPageChange(): void {
            props.onPerPageChange(25)
        }

        return (
            <button onClick={handlePerPageChange} type='button'>
                Rows 25
            </button>
        )
    },
    ProjectBillingAccountExpiredNotice: () => <div>Billing Notice</div>,
    ProjectListTabs: () => <div>Project Tabs</div>,
    ProjectStatus: () => <div>Project Status</div>,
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
    useFetchChallenges: jest.fn(),
    useFetchChallengeTypes: jest.fn(),
    useFetchProject: jest.fn(),
}))
jest.mock('../../../lib/utils', () => ({
    buildProjectLandingPath: jest.fn((project: { id?: string | number }) => `/projects/${project.id}/challenges`),
    canCreateEngagement: jest.fn(() => false),
    checkCanEditProjectDetails: jest.fn(() => false),
    checkCanManageProject: jest.fn(() => false),
    checkProjectAccess: jest.fn((
        _userRoles: string[],
        _userId: number | string | undefined,
        project?: { id?: string | number },
    ) => !!project),
    getAuthAccessToken: jest.fn(() => 'token'),
    getStatusText: jest.fn((status?: string) => status || ''),
}))

const mockedBuildProjectLandingPath = buildProjectLandingPath as jest.Mock
const mockedCheckProjectAccess = checkProjectAccess as jest.Mock
const mockedUseFetchChallenges = useFetchChallenges as jest.Mock
const mockedUseFetchChallengeTypes = useFetchChallengeTypes as jest.Mock
const mockedUseFetchProject = useFetchProject as jest.Mock
const mockedCanCreateEngagement = canCreateEngagement as jest.Mock
const mockedCheckCanEditProjectDetails = checkCanEditProjectDetails as jest.Mock
const mockedGetAuthAccessToken = getAuthAccessToken as jest.Mock

const defaultContextValue: WorkAppContextModel = {
    isAdmin: false,
    isAnonymous: false,
    isCopilot: true,
    isManager: false,
    isReadOnly: false,
    loginUserInfo: {
        email: 'copilot@example.com',
        exp: 0,
        handle: 'copilot-user',
        iat: 0,
        roles: ['copilot'],
        userId: 12345,
    } as WorkAppContextModel['loginUserInfo'],
    userRoles: ['copilot'],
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
                    <Route path={path} element={<ChallengesListPage />} />
                </Routes>
            </MemoryRouter>
        </MockWorkAppContext.Provider>,
    )
}

function getLastFetchChallengesParams(): Record<string, unknown> {
    return mockedUseFetchChallenges.mock.calls[mockedUseFetchChallenges.mock.calls.length - 1][0]
}

describe('ChallengesListPage', () => {
    beforeEach(() => {
        jest.clearAllMocks()

        mockedCanCreateEngagement.mockReturnValue(false)
        mockedCheckCanEditProjectDetails.mockReturnValue(false)
        mockedCheckProjectAccess.mockImplementation((
            _userRoles: string[],
            _userId: number | string | undefined,
            project?: { id?: string | number },
        ) => !!project)
        mockedUseFetchChallenges.mockReturnValue({
            challenges: [],
            error: undefined,
            isLoading: false,
            isValidating: false,
            metadata: {
                page: 1,
                perPage: 10,
                total: 0,
                totalPages: 0,
            },
            mutate: jest.fn(),
        })
        mockedUseFetchChallengeTypes.mockReturnValue({
            challengeTypes: [],
            error: undefined,
            isLoading: false,
        })
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: undefined,
        })
        mockedBuildProjectLandingPath.mockImplementation(
            (project: { id?: string | number }) => `/projects/${project.id}/challenges`,
        )
        mockedGetAuthAccessToken.mockReturnValue('token')
    })

    it('scopes dashboard challenge queries to the logged-in member for non-privileged users', () => {
        renderPage('/challenges', '/challenges')

        expect(mockedUseFetchChallenges)
            .toHaveBeenCalledWith(expect.objectContaining({
                enabled: true,
                memberId: 12345,
                projectId: undefined,
            }))
    })

    it('limits the project filter search to member projects for non-privileged users', () => {
        renderPage('/challenges', '/challenges')

        const filter = screen.getByTestId('challenges-filter')

        expect(filter.getAttribute('data-dashboard-mode'))
            .toBe('true')
        expect(filter.getAttribute('data-project-search-member-only'))
            .toBe('true')
    })

    it('lets admins search every project in the project filter', () => {
        renderPage(
            '/challenges',
            '/challenges',
            {
                ...defaultContextValue,
                isAdmin: true,
                isCopilot: false,
                userRoles: ['administrator'],
            },
        )

        expect(screen.getByTestId('challenges-filter')
            .getAttribute('data-project-search-member-only'))
            .toBe('false')
    })

    it('waits for member scope before fetching dashboard challenges for non-privileged users', () => {
        renderPage(
            '/challenges',
            '/challenges',
            {
                ...defaultContextValue,
                loginUserInfo: undefined,
            },
        )

        expect(mockedUseFetchChallenges)
            .toHaveBeenCalledWith(expect.objectContaining({
                enabled: false,
                memberId: undefined,
                projectId: undefined,
            }))
        expect(screen.getByText('Loading'))
            .toBeTruthy()
    })

    it('does not scope project challenge queries by member id', () => {
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: {
                id: 200,
                members: [
                    {
                        userId: 12345,
                    },
                ],
                name: 'Authorized Project',
                status: 'active',
            },
        })

        renderPage('/projects/200/challenges', '/projects/:projectId/challenges')

        const fetchParams = mockedUseFetchChallenges.mock.calls[0][0]

        expect(fetchParams.projectId)
            .toBe('200')
        expect(fetchParams.memberId)
            .toBeUndefined()
        expect(fetchParams.enabled)
            .toBe(true)
    })

    it('hides project edit action when a copilot can manage but cannot edit project details', () => {
        const project = {
            id: 200,
            members: [
                {
                    role: 'copilot',
                    userId: 12345,
                },
            ],
            name: 'Authorized Project',
            status: 'active',
        }

        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project,
        })

        renderPage('/projects/200/challenges', '/projects/:projectId/challenges')

        expect(mockedCheckCanEditProjectDetails)
            .toHaveBeenCalledWith(['copilot'], 12345, project)
        expect(within(screen.getByTestId('page-title-action'))
            .queryByRole('link', { name: 'Edit project' }))
            .toBeNull()
    })

    it('shows project edit action when project detail editing is allowed', () => {
        mockedCheckCanEditProjectDetails.mockReturnValue(true)
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: {
                id: 200,
                members: [
                    {
                        role: 'manager',
                        userId: 12345,
                    },
                ],
                name: 'Authorized Project',
                status: 'active',
            },
        })

        renderPage('/projects/200/challenges', '/projects/:projectId/challenges')

        expect(within(screen.getByTestId('page-title-action'))
            .getByRole('link', { name: 'Edit project' })
            .getAttribute('href'))
            .toBe('/projects/200/edit')
    })

    it.each(['Talent Manager', 'Topcoder Talent Manager'])('loads project challenges for non-member %s users', role => {
        mockedCheckProjectAccess.mockImplementation(jest.requireActual('../../../lib/utils/permissions.utils')
            .checkProjectAccess)
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: {
                id: 200,
                members: [{ userId: 99999 }],
                name: 'Non-internal Project',
                status: 'active',
            },
        })

        renderPage('/projects/200/challenges', '/projects/:projectId/challenges', {
            ...defaultContextValue,
            isCopilot: false,
            isManager: true,
            userRoles: [role],
        })

        expect(mockedUseFetchChallenges)
            .toHaveBeenCalledWith(expect.objectContaining({
                enabled: true,
                memberId: undefined,
                projectId: '200',
            }))
        expect(screen.getByText('Challenges Table'))
            .toBeTruthy()
        expect(screen.queryByText('You don’t have access to this project. Please contact support@topcoder.com.'))
            .toBeNull()
    })

    it('waits for project access before fetching project challenges', () => {
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: true,
            project: undefined,
        })

        renderPage('/projects/200/challenges', '/projects/:projectId/challenges')

        expect(mockedUseFetchChallenges)
            .toHaveBeenCalledWith(expect.objectContaining({
                enabled: false,
                projectId: '200',
            }))
        expect(screen.getByText('Loading'))
            .toBeTruthy()
    })

    it('blocks project challenge details when the project cannot be loaded', () => {
        mockedUseFetchProject.mockReturnValue({
            error: new Error('Forbidden'),
            isLoading: false,
            project: undefined,
        })
        mockedCheckProjectAccess.mockReturnValue(false)

        renderPage('/projects/200/challenges', '/projects/:projectId/challenges')

        expect(mockedUseFetchChallenges)
            .toHaveBeenCalledWith(expect.objectContaining({
                enabled: false,
                projectId: '200',
            }))
        expect(screen.getByText('You don’t have access to this project. Please contact support@topcoder.com.'))
            .toBeTruthy()
        expect(screen.queryByText('Challenges Table'))
            .toBeNull()
    })

    it('blocks project challenge details when the caller is not a project member', () => {
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: {
                id: 200,
                members: [
                    {
                        userId: 99999,
                    },
                ],
                name: 'Restricted Project',
                status: 'active',
            },
        })
        mockedCheckProjectAccess.mockReturnValue(false)

        renderPage('/projects/200/challenges', '/projects/:projectId/challenges')

        expect(mockedUseFetchChallenges)
            .toHaveBeenCalledWith(expect.objectContaining({
                enabled: false,
                projectId: '200',
            }))
        expect(screen.getByText('You don’t have access to this project. Please contact support@topcoder.com.'))
            .toBeTruthy()
        expect(screen.queryByText('Restricted Project'))
            .toBeNull()
        expect(screen.queryByText('Challenges Table'))
            .toBeNull()
    })

    it('redirects invited users from the challenges route to the invitation modal route', async () => {
        const MockWorkAppContext = mockWorkAppContext

        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: {
                id: 200,
                name: 'Invited Project',
                status: 'active',
            },
        })
        mockedBuildProjectLandingPath.mockReturnValue('/projects/200/invitations')

        render(
            <MockWorkAppContext.Provider value={defaultContextValue}>
                <MemoryRouter initialEntries={['/projects/200/challenges']}>
                    <Routes>
                        <Route path='/projects/:projectId/challenges' element={<ChallengesListPage />} />
                        <Route path='/projects/:projectId/invitations' element={<div>Invitation Page</div>} />
                    </Routes>
                </MemoryRouter>
            </MockWorkAppContext.Provider>,
        )

        await waitFor(() => {
            expect(screen.getByText('Invitation Page'))
                .not
                .toBeNull()
        })
    })

    it('resets rows per page to the default value when filters are reset', async () => {
        mockedUseFetchChallenges.mockReturnValue({
            challenges: [],
            error: undefined,
            isLoading: false,
            isValidating: false,
            metadata: {
                page: 1,
                perPage: 10,
                total: 30,
                totalPages: 3,
            },
            mutate: jest.fn(),
        })

        renderPage('/challenges', '/challenges')

        fireEvent.click(screen.getByRole('button', { name: 'Rows 25' }))

        await waitFor(() => {
            expect(getLastFetchChallengesParams())
                .toEqual(expect.objectContaining({
                    page: 1,
                    perPage: 25,
                }))
        })

        fireEvent.click(screen.getByRole('button', { name: 'Reset Filters' }))

        await waitFor(() => {
            expect(getLastFetchChallengesParams())
                .toEqual(expect.objectContaining({
                    page: 1,
                    perPage: 10,
                }))
        })
    })

    it('renders the challenge count before project actions and keeps create engagement in the header', () => {
        mockedCanCreateEngagement.mockReturnValue(true)
        mockedUseFetchChallenges.mockReturnValue({
            challenges: [],
            error: undefined,
            isLoading: false,
            isValidating: false,
            metadata: {
                page: 1,
                perPage: 10,
                total: 1,
                totalPages: 1,
            },
            mutate: jest.fn(),
        })
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: {
                billingAccountId: 80001059,
                billingAccountName: 'Platform Dev - Two',
                id: 200,
                name: 'Payment Testing',
                status: 'active',
            },
        })

        renderPage(
            '/projects/200/challenges',
            '/projects/:projectId/challenges',
            {
                ...defaultContextValue,
                isCopilot: false,
                isManager: true,
                loginUserInfo: {
                    ...defaultContextValue.loginUserInfo,
                    roles: ['manager'],
                } as WorkAppContextModel['loginUserInfo'],
                userRoles: ['manager'],
            },
        )

        const pageRightHeader = screen.getByTestId('page-right-header')
        const pageContent = screen.getByTestId('page-content')
        const projectTabs = within(pageContent)
            .getByText('Project Tabs')
        const totalChallenges = within(pageContent)
            .getByText('1 challenges')
        const requestCopilotLink = within(pageContent)
            .getByRole('link', { name: 'Request Copilot' })
        const createChallengeButton = within(pageContent)
            .getByRole('button', { name: 'Create Challenge' })
        const createEngagementButton = within(pageRightHeader)
            .getByRole('button', { name: 'Create Engagement' })

        expect(within(pageRightHeader)
            .queryByRole('button', { name: 'Create Challenge' }))
            .toBeNull()
        expect(createChallengeButton.getAttribute('data-primary'))
            .toBe('true')
        expect(createChallengeButton.getAttribute('data-secondary'))
            .toBe('false')
        expect(createEngagementButton.getAttribute('data-primary'))
            .toBe('false')
        expect(createEngagementButton.getAttribute('data-secondary'))
            .toBe('true')
        expect(projectTabs.compareDocumentPosition(requestCopilotLink))
            .toBe(Node.DOCUMENT_POSITION_FOLLOWING)
        expect(totalChallenges.compareDocumentPosition(requestCopilotLink))
            .toBe(Node.DOCUMENT_POSITION_FOLLOWING)
        expect(projectTabs.compareDocumentPosition(createChallengeButton))
            .toBe(Node.DOCUMENT_POSITION_FOLLOWING)
        expect(totalChallenges.compareDocumentPosition(createChallengeButton))
            .toBe(Node.DOCUMENT_POSITION_FOLLOWING)
        expect(requestCopilotLink.compareDocumentPosition(createChallengeButton))
            .toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it('renders the copilot actions for a project without a billing account', () => {
        mockedUseFetchChallenges.mockReturnValue({
            challenges: [],
            error: undefined,
            isLoading: false,
            isValidating: false,
            metadata: {
                page: 1,
                perPage: 10,
                total: 0,
                totalPages: 0,
            },
            mutate: jest.fn(),
        })
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: {
                id: 200,
                name: 'Payment Testing',
                status: 'active',
            },
        })

        renderPage(
            '/projects/200/challenges',
            '/projects/:projectId/challenges',
            {
                ...defaultContextValue,
                isCopilot: false,
                isManager: true,
                loginUserInfo: {
                    ...defaultContextValue.loginUserInfo,
                    roles: ['manager'],
                } as WorkAppContextModel['loginUserInfo'],
                userRoles: ['manager'],
            },
        )

        const pageContent = screen.getByTestId('page-content')

        expect(within(pageContent)
            .getByRole('link', { name: 'Request Copilot' })
            .getAttribute('href'))
            .toBe('https://copilots.example.com/requests/new?projectId=200')
        expect(within(pageContent)
            .queryByRole('button', { name: 'View Request' }))
            .not
            .toBeNull()
    })

    it('toggles the copilot opportunities modal from the View Request action', () => {
        mockedUseFetchChallenges.mockReturnValue({
            challenges: [],
            error: undefined,
            isLoading: false,
            isValidating: false,
            metadata: {
                page: 1,
                perPage: 10,
                total: 0,
                totalPages: 0,
            },
            mutate: jest.fn(),
        })
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: {
                id: 200,
                name: 'Payment Testing',
                status: 'active',
            },
        })

        renderPage(
            '/projects/200/challenges',
            '/projects/:projectId/challenges',
            {
                ...defaultContextValue,
                isAdmin: true,
                isCopilot: false,
                loginUserInfo: {
                    ...defaultContextValue.loginUserInfo,
                    roles: ['administrator'],
                } as WorkAppContextModel['loginUserInfo'],
                userRoles: ['administrator'],
            },
        )

        expect(screen.queryByTestId('copilot-opportunities-modal'))
            .toBeNull()

        fireEvent.click(screen.getByRole('button', { name: 'View Request' }))

        expect(screen.getByTestId('copilot-opportunities-modal').textContent)
            .toContain('Copilot Requests for 200')

        fireEvent.click(screen.getByRole('button', { name: 'Close Copilot Requests' }))

        expect(screen.queryByTestId('copilot-opportunities-modal'))
            .toBeNull()
    })

    it('hides the copilot actions for completed projects', () => {
        mockedUseFetchChallenges.mockReturnValue({
            challenges: [],
            error: undefined,
            isLoading: false,
            isValidating: false,
            metadata: {
                page: 1,
                perPage: 10,
                total: 0,
                totalPages: 0,
            },
            mutate: jest.fn(),
        })
        mockedUseFetchProject.mockReturnValue({
            error: undefined,
            isLoading: false,
            project: {
                billingAccountId: 80001059,
                id: 200,
                name: 'Payment Testing',
                status: 'completed',
            },
        })

        renderPage(
            '/projects/200/challenges',
            '/projects/:projectId/challenges',
            {
                ...defaultContextValue,
                isCopilot: false,
                isManager: true,
                loginUserInfo: {
                    ...defaultContextValue.loginUserInfo,
                    roles: ['manager'],
                } as WorkAppContextModel['loginUserInfo'],
                userRoles: ['manager'],
            },
        )

        const pageContent = screen.getByTestId('page-content')

        expect(within(pageContent)
            .queryByRole('link', { name: 'Request Copilot' }))
            .toBeNull()
        expect(within(pageContent)
            .queryByRole('button', { name: 'View Request' }))
            .toBeNull()
    })
})
