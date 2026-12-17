/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports, react/jsx-no-bind */
/* eslint-disable unicorn/no-null */
import {
    act,
    fireEvent,
    render,
    screen,
    within,
} from '@testing-library/react'

import { useFetchPaidWorkPeriods } from '../../hooks'
import { PaidWorkPeriodRow } from '../../models'

import { PaidWorkPeriodsTab } from './PaidWorkPeriodsTab'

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
    useFetchPaidWorkPeriods: jest.fn(),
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

const mockedUseFetch = useFetchPaidWorkPeriods as jest.MockedFunction<typeof useFetchPaidWorkPeriods>

function buildRow(overrides: Partial<PaidWorkPeriodRow> = {}): PaidWorkPeriodRow {
    return {
        assigneeHandle: 'johnsmith',
        assigneeId: '1001',
        assignmentId: 'asg1',
        challengeFee: 120,
        engagementId: 'eng1',
        engagementTitle: 'Frontend Engineer',
        hours: 15.5,
        id: 'timesheet:asg1:win-1',
        memberPaymentAmount: 800,
        paidAt: '2026-11-10T09:00:00.000Z',
        paidBy: '2002',
        paidByHandle: 'maryj',
        paymentId: 'win-1',
        projectId: '100',
        source: 'TIMESHEET',
        workPeriodEnd: '2026-11-06',
        workPeriodStart: '2026-11-02',
        ...overrides,
    }
}

describe('PaidWorkPeriodsTab', () => {
    const mutate = jest.fn()

    function mockRows(
        rows: PaidWorkPeriodRow[],
        financeAvailable: boolean = true,
        totals: { challengeFee: number, memberPaymentAmount: number, total: number } | null = {
            challengeFee: 120,
            memberPaymentAmount: 1200,
            total: 1320,
        },
    ): void {
        mockedUseFetch.mockReturnValue({
            data: {
                data: rows,
                financeAvailable,
                meta: { page: 1, perPage: 50, totalCount: rows.length, totalPages: 1 },
                totals,
            },
            error: undefined,
            isLoading: false,
            mutate,
        } as never)
    }

    beforeEach(() => {
        jest.useFakeTimers()
        jest.setSystemTime(new Date(2026, 11, 17, 12))
        jest.clearAllMocks()
        mockRows([
            buildRow(),
            buildRow({
                challengeFee: null,
                id: 'payment:win-2',
                memberPaymentAmount: 400,
                paidAt: '2026-11-12T09:00:00.000Z',
                paidByHandle: null,
                paymentId: 'win-2',
                source: 'ASSIGNMENT',
                workPeriodEnd: '2026-11-12',
                workPeriodStart: '2026-11-12',
            }),
        ])
    })

    afterEach(() => {
        jest.useRealTimers()
    })

    it('lists each payment with its work period, paid date, who paid and the amounts', () => {
        render(<PaidWorkPeriodsTab />)

        expect(screen.getAllByRole('columnheader')
            .map(header => header.textContent))
            .toEqual([
                'Engagement Name',
                'Assignee',
                'Work Period',
                'Paid Date',
                'Paid By',
                'Member Payment Amount',
                'Challenge Fee Amount',
                'Total Member Payments & Challenge Fees',
            ])

        const [, timesheetRow, assignmentRow] = screen.getAllByRole('row')
        const timesheetCells = within(timesheetRow)
            .getAllByRole('cell')
            .map(cell => cell.textContent)
        expect(timesheetCells)
            .toEqual([
                'Frontend Engineer',
                'johnsmith',
                'Nov 2, 2026 - Nov 6, 2026',
                'Nov 10, 2026',
                'maryj',
                '$800.00',
                '$120.00',
                '$920.00',
            ])
        expect(within(timesheetRow)
            .getByRole('link', { name: 'Nov 2, 2026 - Nov 6, 2026' })
            .getAttribute('href'))
            .toBe('https://engagements.test/eng1/timesheets/asg1?status=APPROVED')

        // Paid without timesheets: one date, nothing to open, blanks where finance recorded nothing.
        expect(within(assignmentRow)
            .getAllByRole('cell')
            .map(cell => cell.textContent))
            .toEqual([
                'Frontend Engineer',
                'johnsmith',
                'Nov 12, 2026',
                'Nov 12, 2026',
                '-',
                '$400.00',
                '-',
                // A missing challenge fee adds nothing to the total.
                '$400.00',
            ])
        expect(within(assignmentRow)
            .queryByRole('link', { name: 'Nov 12, 2026' }))
            .toBeNull()
    })

    it('aligns the amount headers with the amounts under them', () => {
        render(<PaidWorkPeriodsTab />)

        const headers = screen.getAllByRole('columnheader')
        const [, timesheetRow] = screen.getAllByRole('row')
        const cells = within(timesheetRow)
            .getAllByRole('cell')
        const amountLabels = [
            'Member Payment Amount',
            'Challenge Fee Amount',
            'Total Member Payments & Challenge Fees',
        ]

        amountLabels.forEach(label => {
            const index = headers.findIndex(header => header.textContent === label)

            expect(headers[index].className)
                .toBe('numeric')
            expect(cells[index].className)
                .toBe('numeric')
        })
        expect(headers[0].className)
            .toBe('')
    })

    it('filters by engagement, assignee and work period', () => {
        render(<PaidWorkPeriodsTab excludeTestProjects />)

        fireEvent.change(screen.getByLabelText('Engagement name'), { target: { value: ' Frontend ' } })
        fireEvent.change(screen.getByLabelText('Assignee'), { target: { value: 'john' } })
        fireEvent.change(screen.getByLabelText('Work period from'), { target: { value: '2026-11-01' } })
        fireEvent.change(screen.getByLabelText('Work period to'), { target: { value: '2026-11-15' } })
        act(() => {
            jest.advanceTimersByTime(300)
        })

        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(
                {
                    assignee: 'john',
                    engagement: 'Frontend',
                    excludeTestProjects: true,
                    fromDate: '2026-11-01',
                    page: 1,
                    perPage: 50,
                    toDate: '2026-11-15',
                },
                true,
            )
    })

    it('does not request an inverted work period', () => {
        render(<PaidWorkPeriodsTab />)

        fireEvent.change(screen.getByLabelText('Work period from'), { target: { value: '2026-11-15' } })
        fireEvent.change(screen.getByLabelText('Work period to'), { target: { value: '2026-11-01' } })

        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(expect.anything(), false)
        expect(screen.getByText('The to date cannot be earlier than the from date.'))
            .toBeTruthy()
    })

    it('does not request a work period longer than 45 days', () => {
        render(<PaidWorkPeriodsTab />)

        fireEvent.change(screen.getByLabelText('Work period from'), { target: { value: '2026-10-01' } })
        fireEvent.change(screen.getByLabelText('Work period to'), { target: { value: '2026-11-15' } })

        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(expect.anything(), false)
        expect(screen.getByText('The work period cannot span more than 45 days.'))
            .toBeTruthy()
    })

    it('opens on the month so far', () => {
        render(<PaidWorkPeriodsTab />)

        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(
                expect.objectContaining({ fromDate: '2026-12-01', toDate: '2026-12-17' }),
                true,
            )
    })

    it('filters by paid date as well as work period', () => {
        render(<PaidWorkPeriodsTab />)

        fireEvent.change(screen.getByLabelText('Paid date from'), { target: { value: '2026-11-01' } })
        fireEvent.change(screen.getByLabelText('Paid date to'), { target: { value: '2026-11-30' } })

        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(
                expect.objectContaining({
                    fromDate: '2026-12-01',
                    page: 1,
                    paidFromDate: '2026-11-01',
                    paidToDate: '2026-11-30',
                    toDate: '2026-12-17',
                }),
                true,
            )
    })

    it('does not request a paid date range longer than 45 days', () => {
        render(<PaidWorkPeriodsTab />)

        fireEvent.change(screen.getByLabelText('Paid date from'), { target: { value: '2026-10-01' } })
        fireEvent.change(screen.getByLabelText('Paid date to'), { target: { value: '2026-11-15' } })

        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(expect.anything(), false)
        expect(screen.getByText('The paid date range cannot span more than 45 days.'))
            .toBeTruthy()
    })

    it('shows the totals of every matching row above the list', () => {
        render(<PaidWorkPeriodsTab />)

        const totals = within(screen.getByLabelText('Totals'))
        expect(totals.getByText('Total Member Payments').nextSibling?.textContent)
            .toBe('$1,200.00')
        expect(totals.getByText('Total Challenge Fees').nextSibling?.textContent)
            .toBe('$120.00')
        expect(totals.getByText('Total Member Payments & Challenge Fees').nextSibling?.textContent)
            .toBe('$1,320.00')
    })

    it('shows the totals as unknown when finance cannot be read', () => {
        mockRows([buildRow({ challengeFee: null, memberPaymentAmount: null })], false, null)

        render(<PaidWorkPeriodsTab />)

        const totals = within(screen.getByLabelText('Totals'))
        expect(totals.getByText('Total Member Payments').nextSibling?.textContent)
            .toBe('-')
        expect(totals.getByText('Total Member Payments & Challenge Fees').nextSibling?.textContent)
            .toBe('-')
    })

    it('says when payment details could not be read', () => {
        mockRows([buildRow({ challengeFee: null, memberPaymentAmount: null })], false)

        render(<PaidWorkPeriodsTab />)

        expect(screen.getByRole('status').textContent)
            .toContain('Payment details are unavailable right now')
    })
})
