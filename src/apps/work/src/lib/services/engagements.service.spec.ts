/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports */
import { xhrDeleteAsync, xhrGetAsync, xhrGetPaginatedAsync, xhrPostAsync } from '~/libs/core'

import {
    normalizeEngagement,
    toEngagementStatusApi,
} from '../utils'

import {
    createEngagement,
    fetchEngagements,
    fetchPendingApprovalTimesheets,
    fetchPendingSubmissionTimesheets,
    removeSelectedEngagementAssignment,
    returnPendingApprovalTimesheet,
} from './engagements.service'

jest.mock('~/config', () => ({
    EnvironmentConfig: {
        API: {
            V6: 'https://example.com/v6',
        },
    },
}), {
    virtual: true,
})
jest.mock('~/libs/core', () => ({
    xhrCreateInstance: jest.fn(() => ({
        defaults: {
            headers: {
                common: {},
            },
        },
    })),
    xhrDeleteAsync: jest.fn(),
    xhrGetAsync: jest.fn(),
    xhrGetPaginatedAsync: jest.fn(),
    xhrPatchAsync: jest.fn(),
    xhrPostAsync: jest.fn(),
    xhrPutAsync: jest.fn(),
}), {
    virtual: true,
})
jest.mock('../constants', () => ({
    ENGAGEMENTS_API_URL: 'https://example.com/engagements/engagements',
    ENGAGEMENTS_ROOT_API_URL: 'https://example.com/engagements',
}))
jest.mock('../utils', () => ({
    fromEngagementAnticipatedStartApi: jest.fn((value?: string) => value || ''),
    fromEngagementDateInputValue: jest.fn((value?: string) => (
        value
            ? `${value}T00:00:00.000Z`
            : undefined
    )),
    normalizeEngagement: jest.fn((engagement: unknown) => engagement),
    toEngagementAnticipatedStartApi: jest.fn((value?: string) => value || ''),
    toEngagementRoleApi: jest.fn((value?: string) => value || ''),
    toEngagementRoleLevelApi: jest.fn((value?: string) => value || ''),
    toEngagementStatusApi: jest.fn((value?: string) => value || ''),
    toEngagementWorkloadApi: jest.fn((value?: string) => value || ''),
}))
jest.mock('./skills.service', () => ({
    fetchSkillsByIds: jest.fn()
        .mockResolvedValue([]),
}))
jest.mock('./projects.service', () => ({
    fetchProjectById: jest.fn(),
}))

describe('fetchEngagements', () => {
    const mockedGetPaginatedAsync = xhrGetPaginatedAsync as jest.Mock
    const mockedNormalizeEngagement = normalizeEngagement as jest.Mock
    const mockedToEngagementStatusApi = toEngagementStatusApi as jest.Mock

    beforeEach(() => {
        jest.clearAllMocks()
        mockedGetPaginatedAsync.mockReset()
        mockedNormalizeEngagement.mockImplementation((engagement: unknown) => engagement)
        mockedToEngagementStatusApi.mockImplementation((value?: string) => value || '')
    })

    it('serializes projectIds as repeated query parameters', async () => {
        const expectedUrl = 'https://example.com/engagements/engagements'
            + '?includePrivate=true&projectIds=200&projectIds=300&page=1&perPage=20'

        mockedGetPaginatedAsync.mockResolvedValue({
            data: [],
            page: 1,
            perPage: 20,
            total: 0,
            totalPages: 0,
        })

        await fetchEngagements({
            includePrivate: true,
            projectIds: ['200', 300],
        }, {
            page: 1,
            perPage: 20,
        })

        expect(mockedGetPaginatedAsync)
            .toHaveBeenCalledWith(
                expectedUrl,
            )
    })

    it('fetches each selected engagement status with a single-status API request', async () => {
        mockedGetPaginatedAsync
            .mockResolvedValueOnce({
                data: [{ id: 'open-engagement' }],
                page: 1,
                perPage: 20,
                total: 1,
                totalPages: 1,
            })
            .mockResolvedValueOnce({
                data: [{ id: 'active-engagement' }],
                page: 1,
                perPage: 20,
                total: 1,
                totalPages: 1,
            })

        const result = await fetchEngagements({
            includePrivate: true,
            status: ['Open', 'Active'],
        }, {
            page: 1,
            perPage: 20,
        })

        expect(mockedGetPaginatedAsync)
            .toHaveBeenNthCalledWith(
                1,
                'https://example.com/engagements/engagements?status=Open&includePrivate=true&page=1&perPage=20',
            )
        expect(mockedGetPaginatedAsync)
            .toHaveBeenNthCalledWith(
                2,
                'https://example.com/engagements/engagements?status=Active&includePrivate=true&page=1&perPage=20',
            )
        expect(result)
            .toEqual({
                data: [
                    expect.objectContaining({ id: 'open-engagement' }),
                    expect.objectContaining({ id: 'active-engagement' }),
                ],
                metadata: {
                    page: 1,
                    perPage: 20,
                    total: 2,
                    totalPages: 1,
                },
            })
    })

    it('returns an empty result without calling the API when projectIds is empty', async () => {
        const result = await fetchEngagements({
            projectIds: [],
        }, {
            page: 1,
            perPage: 20,
        })

        expect(result)
            .toEqual({
                data: [],
                metadata: {
                    page: 1,
                    perPage: 20,
                    total: 0,
                    totalPages: 0,
                },
            })
        expect(mockedGetPaginatedAsync)
            .not.toHaveBeenCalled()
    })
})

describe('createEngagement', () => {
    it('sends new lead skills by name and standardized skills by id', async () => {
        const mockedXhrPostAsync = xhrPostAsync as jest.MockedFunction<typeof xhrPostAsync>
        const mockedNormalizeEngagement = normalizeEngagement as jest.Mock
        mockedXhrPostAsync.mockResolvedValue({ id: 'eng-1' } as never)
        mockedNormalizeEngagement.mockImplementation((engagement: unknown) => engagement)

        await createEngagement({
            skills: [
                { id: 'skill-java', name: 'Java' },
                { id: 'new:legacy skill', isNew: true, name: ' Legacy Skill ' },
            ],
        } as never)

        const payload = mockedXhrPostAsync.mock.calls[0][1] as Record<string, unknown>
        expect(payload.requiredSkills)
            .toEqual(['skill-java'])
        expect(payload.newSkillNames)
            .toEqual(['Legacy Skill'])
    })

    it('sends assignment durations as durationWeeks', async () => {
        const mockedXhrPostAsync = xhrPostAsync as jest.MockedFunction<typeof xhrPostAsync>
        const mockedNormalizeEngagement = normalizeEngagement as jest.Mock
        mockedXhrPostAsync.mockResolvedValue({ id: 'eng-1' } as never)
        mockedNormalizeEngagement.mockImplementation((engagement: unknown) => engagement)

        await createEngagement({
            assignmentDetails: [{
                durationWeeks: '12.4',
                memberHandle: 'member_one',
                ratePerHour: '10',
                standardHoursPerDay: '8',
                totalHours: '496',
            }],
            skills: [],
        } as never)

        const payload = mockedXhrPostAsync.mock.calls[mockedXhrPostAsync.mock.calls.length - 1][1] as {
            assignmentDetails: Array<Record<string, unknown>>
        }
        expect(payload.assignmentDetails[0])
            .toEqual(expect.objectContaining({
                durationWeeks: '12.4',
                memberHandle: 'member_one',
            }))
        expect(payload.assignmentDetails[0])
            .not
            .toHaveProperty('durationMonths')
    })
})

describe('removeSelectedEngagementAssignment', () => {
    it('deletes the selected assignment offer', async () => {
        const mockedDeleteAsync = xhrDeleteAsync as jest.Mock
        mockedDeleteAsync.mockResolvedValue(undefined)

        await removeSelectedEngagementAssignment('engagement-1', 'assignment-1')

        expect(mockedDeleteAsync)
            .toHaveBeenCalledWith(
                'https://example.com/engagements/engagements/engagement-1/assignments/assignment-1/offer',
            )
    })

    it('reports a failed removal with the API message', async () => {
        const mockedDeleteAsync = xhrDeleteAsync as jest.Mock
        mockedDeleteAsync.mockRejectedValue({
            response: {
                data: {
                    message: 'Only a selected assignment the member has not accepted yet can be removed.',
                },
            },
        })

        await expect(removeSelectedEngagementAssignment('engagement-1', 'assignment-1')).rejects
            .toThrow('Only a selected assignment the member has not accepted yet can be removed.')
    })
})

describe('fetchPendingSubmissionTimesheets', () => {
    it('asks only for engagements with a manager when Manager Assigned is on', async () => {
        const mockedGetAsync = xhrGetAsync as jest.Mock
        mockedGetAsync.mockResolvedValue({ data: [], meta: {} })

        await fetchPendingSubmissionTimesheets({
            fromDate: '2026-11-16',
            managerAssigned: true,
            page: 1,
            perPage: 50,
            toDate: '2026-11-20',
        })
        await fetchPendingSubmissionTimesheets({ fromDate: '2026-11-16', toDate: '2026-11-20' })

        expect(mockedGetAsync.mock.calls[0][0])
            .toBe('https://example.com/engagements/timesheets/pending-submission'
                + '?fromDate=2026-11-16&toDate=2026-11-20&managerAssigned=true&page=1&perPage=50')
        expect(mockedGetAsync.mock.calls[1][0])
            .toBe('https://example.com/engagements/timesheets/pending-submission'
                + '?fromDate=2026-11-16&toDate=2026-11-20')
    })
})

describe('returnPendingApprovalTimesheet', () => {
    it('returns the submission\'s entries with the reason as corrections and override reason', async () => {
        const mockedPostAsync = xhrPostAsync as jest.Mock
        mockedPostAsync.mockResolvedValue({})

        await returnPendingApprovalTimesheet(
            { assignmentId: 'asg-1', engagementId: 'eng-1', entryIds: ['e1', 'e2'] },
            'Split the hours by task',
        )

        expect(mockedPostAsync)
            .toHaveBeenCalledWith(
                'https://example.com/engagements/engagements/eng-1/assignments/asg-1/timesheets/return',
                {
                    entryIds: ['e1', 'e2'],
                    overrideReason: 'Split the hours by task',
                    returnComment: 'Split the hours by task',
                },
            )
    })
})

describe('fetchPendingApprovalTimesheets', () => {
    it('passes the submitted date sort order', async () => {
        const mockedGetAsync = xhrGetAsync as jest.Mock
        mockedGetAsync.mockResolvedValue({ data: [], meta: {} })

        await fetchPendingApprovalTimesheets({ page: 1, perPage: 50, sortOrder: 'desc' })

        expect(mockedGetAsync.mock.calls.at(-1)[0])
            .toBe('https://example.com/engagements/timesheets/pending-approval?page=1&perPage=50&sortOrder=desc')
    })
})
