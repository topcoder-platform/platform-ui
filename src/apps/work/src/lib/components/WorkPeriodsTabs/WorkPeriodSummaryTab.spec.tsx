/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports, react/jsx-no-bind */
/* eslint-disable unicorn/no-null */
import {
    act,
    fireEvent,
    render,
    screen,
} from '@testing-library/react'

import { useFetchWorkPeriodSummary } from '../../hooks'
import { WorkPeriodSummaryRow } from '../../models'

import { WorkPeriodSummaryTab } from './WorkPeriodSummaryTab'

jest.mock('~/libs/ui', () => ({
    IconOutline: {
        ExternalLinkIcon: () => <></>,
        SearchIcon: () => <></>,
    },
    // Only a complete YYYY-MM-DD value reports a change, the way the real picker reports a whole date.
    InputDatePicker: (props: { label: string, onChange: (date: Date | null) => void }) => (
        <input
            aria-label={props.label}
            onChange={event => {
                const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(event.target.value)

                if (match) {
                    props.onChange(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
                }
            }}
            type='text'
        />
    ),
}), {
    virtual: true,
})
jest.mock('../../../config/routes.config', () => ({
    rootRoute: '/work',
}))
jest.mock('../../constants', () => ({
    ENGAGEMENTS_APP_URL: 'https://engagements.test',
    TIMESHEETS_PAGE_SIZE: 50,
}))
jest.mock('../../hooks', () => ({
    useFetchWorkPeriodSummary: jest.fn(),
}))
jest.mock('../ErrorMessage', () => ({
    ErrorMessage: (props: { message: string }) => <div>{props.message}</div>,
}))
jest.mock('../LoadingSpinner', () => ({
    LoadingSpinner: () => <div>Loading</div>,
}))
jest.mock('../Pagination', () => ({
    Pagination: (props: { total: number }) => <div>{`Pagination: ${props.total}`}</div>,
}))

const mockedUseFetch = useFetchWorkPeriodSummary as jest.MockedFunction<typeof useFetchWorkPeriodSummary>

function buildRow(overrides: Partial<WorkPeriodSummaryRow> = {}): WorkPeriodSummaryRow {
    return {
        assigneeHandle: 'johnsmith',
        assigneeId: '1001',
        assignmentId: 'asg1',
        engagementId: 'eng-a',
        engagementTitle: 'Engagement A',
        id: 'asg1',
        periods: [],
        projectId: '100',
        ...overrides,
    }
}

describe('WorkPeriodSummaryTab', () => {
    beforeEach(() => {
        jest.useFakeTimers()
        jest.setSystemTime(new Date(2026, 10, 18, 12))
        jest.clearAllMocks()
        mockedUseFetch.mockReturnValue({
            data: {
                data: [
                    buildRow({
                        periods: [
                            { end: '2026-11-07', start: '2026-11-01', status: 'PAID' },
                            { end: '2026-11-12', start: '2026-11-08', status: 'PENDING_APPROVAL' },
                            { end: '2026-11-15', start: '2026-11-13', status: 'NOT_SUBMITTED' },
                        ],
                    }),
                    buildRow({
                        assigneeHandle: 'janedoe',
                        assignmentId: 'asg2',
                        id: 'asg2',
                        periods: [{ end: '2026-11-15', start: '2026-11-01', status: 'APPROVED' }],
                    }),
                    buildRow({
                        assignmentId: 'asg3',
                        engagementId: 'eng-b',
                        engagementTitle: 'Engagement B',
                        id: 'asg3',
                        periods: [{ end: '2026-11-15', start: '2026-11-01', status: 'PAID' }],
                    }),
                ],
                meta: { page: 1, perPage: 50, totalCount: 3, totalPages: 1 },
            },
            error: undefined,
            isLoading: false,
            mutate: jest.fn(),
        } as never)
    })

    afterEach(() => {
        jest.useRealTimers()
    })

    it('opens on the month so far', () => {
        render(<WorkPeriodSummaryTab />)

        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(
                expect.objectContaining({ fromDate: '2026-11-01', page: 1, toDate: '2026-11-18' }),
                true,
            )
    })

    it('lists each assignment\'s work periods and their state under its engagement', () => {
        render(<WorkPeriodSummaryTab />)

        const lines = screen.getAllByRole('row')
            .slice(1)
            .map(row => Array.from(row.querySelectorAll('th, td'))
                .map(cell => cell.textContent)
                .join(' | '))

        expect(lines)
            .toEqual([
                'Engagement A',
                'johnsmith | Nov 1, 2026 - Nov 7, 2026 | Paid',
                ' | Nov 8, 2026 - Nov 12, 2026 | Pending Approval',
                ' | Nov 13, 2026 - Nov 15, 2026 | Not Submitted',
                'janedoe | Nov 1, 2026 - Nov 15, 2026 | Approved',
                'Engagement B',
                'johnsmith | Nov 1, 2026 - Nov 15, 2026 | Paid',
            ])
        expect(screen.getByRole('link', { name: 'Engagement A' })
            .getAttribute('href'))
            .toBe('/work/projects/100/engagements/eng-a/view')
        expect(screen.getAllByRole('link', { name: 'Nov 1, 2026 - Nov 7, 2026' })[0]
            .getAttribute('href'))
            .toBe('https://engagements.test/eng-a/timesheets/asg1')
    })

    it('filters by engagement, assignee and work period', () => {
        render(<WorkPeriodSummaryTab excludeTestProjects />)

        fireEvent.change(screen.getByLabelText('Engagement name'), { target: { value: 'Engagement' } })
        fireEvent.change(screen.getByLabelText('Assignee'), { target: { value: 'jane' } })
        fireEvent.change(screen.getByLabelText('Work period from'), { target: { value: '2026-11-02' } })
        fireEvent.change(screen.getByLabelText('Work period to'), { target: { value: '2026-11-13' } })
        act(() => {
            jest.advanceTimersByTime(300)
        })

        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(
                {
                    assignee: 'jane',
                    engagement: 'Engagement',
                    excludeTestProjects: true,
                    fromDate: '2026-11-02',
                    page: 1,
                    perPage: 50,
                    toDate: '2026-11-13',
                },
                true,
            )
    })

    it('requests a work period of up to 45 days', () => {
        render(<WorkPeriodSummaryTab />)

        fireEvent.change(screen.getByLabelText('Work period from'), { target: { value: '2026-10-01' } })
        fireEvent.change(screen.getByLabelText('Work period to'), { target: { value: '2026-11-14' } })

        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(
                expect.objectContaining({ fromDate: '2026-10-01', toDate: '2026-11-14' }),
                true,
            )
    })

    it('does not request a period longer than 45 days', () => {
        render(<WorkPeriodSummaryTab />)

        fireEvent.change(screen.getByLabelText('Work period from'), { target: { value: '2026-10-01' } })
        fireEvent.change(screen.getByLabelText('Work period to'), { target: { value: '2026-11-15' } })

        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(expect.anything(), false)
        expect(screen.getByText('The work period cannot span more than 45 days.'))
            .toBeTruthy()
    })
})
