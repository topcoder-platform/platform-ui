/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports, react/jsx-no-bind */
import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

import { fetchAssignmentPaymentSplits } from '../../services/payments.service'

import {
    EngagementAssignmentRow,
    EngagementAssignmentsTable,
} from './EngagementAssignmentsTable'

jest.mock('react-select', () => ({
    __esModule: true,
    default: (props: {
        inputId: string
        onChange: (value: { label: string; value: string } | undefined) => void
        options: Array<{ label: string; value: string }>
        value?: { label: string; value: string }
    }) => (
        <select
            data-testid={props.inputId}
            onChange={event => props.onChange(
                props.options.find(option => option.value === event.target.value),
            )}
            value={props.value?.value}
        >
            {props.options.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
            ))}
        </select>
    ),
}))
jest.mock('~/libs/ui', () => ({
    IconOutline: {
        ExternalLinkIcon: () => <span>external-link-icon</span>,
        SearchIcon: () => <span>search-icon</span>,
    },
}), {
    virtual: true,
})
jest.mock('../../../config/routes.config', () => ({
    rootRoute: '/work',
}))
jest.mock('../../constants', () => ({
    ENGAGEMENTS_APP_URL: 'https://engagements.example.com',
    PAGE_SIZE: 10,
}))
// The utils barrel reaches into platform libs; the table needs only the date and payment helpers.
jest.mock('../../utils', () => ({
    ...jest.requireActual('../../utils/date.utils'),
    ...jest.requireActual('../../utils/payment.utils'),
}))
jest.mock('../../services/payments.service', () => ({
    fetchAssignmentPaymentSplits: jest.fn(),
}))
jest.mock('../Pagination', () => ({
    Pagination: (props: { total: number }) => <div>{`Pagination: ${props.total}`}</div>,
}))

function buildRow(
    id: string,
    memberHandle: string,
    status: string,
    engagementTitle: string,
    projectName: string,
    customerName: string = '',
    assignment: Partial<EngagementAssignmentRow['assignment']> = {},
): EngagementAssignmentRow {
    return {
        assignment: {
            agreementRate: '',
            endDate: '2026-12-31T00:00:00.000Z',
            engagementId: `eng-${id}`,
            id,
            memberHandle,
            memberId: 1,
            otherRemarks: '',
            ratePerHour: '50',
            startDate: '2026-10-01T00:00:00.000Z',
            status,
            termsAccepted: true,
            ...assignment,
        },
        customerName,
        engagement: {
            id: `eng-${id}`,
            title: engagementTitle,
        } as EngagementAssignmentRow['engagement'],
        projectId: `p-${id}`,
        projectName,
    }
}

const rows: EngagementAssignmentRow[] = [
    buildRow('a1', 'first_member', 'ASSIGNED', 'React Developer', 'Payment Testing', 'Acme Corp', {
        endDate: '2026-11-30T00:00:00.000Z',
        lastPaidAt: '2026-10-20T00:00:00.000Z',
        paymentCycle: 'MONTHLY',
        startDate: '2026-09-01T00:00:00.000Z',
    }),
    buildRow('a2', 'second_member', 'SELECTED', 'Data Engineer', 'API Rollout', 'Globex', {
        paymentCycle: 'WEEKLY',
        startDate: '2026-11-01T00:00:00.000Z',
    }),
    buildRow('a3', 'third_member', 'COMPLETED', 'React Reviewer', 'API Rollout', '', {
        endDate: '2027-01-31T00:00:00.000Z',
        lastPaidAt: '2026-08-05T00:00:00.000Z',
        paymentCycle: 'FORTNIGHTLY',
    }),
]

function selectStatus(status: string): void {
    fireEvent.change(screen.getByTestId('work-assignments-status'), {
        target: { value: status },
    })
}

/**
 * Renders the table with every status shown, since most cases check rows of several statuses.
 */
function renderTable(tableRows: EngagementAssignmentRow[] = rows): void {
    render(
        <MemoryRouter>
            <EngagementAssignmentsTable backUrl='/work/engagements?tab=assignments' rows={tableRows} />
        </MemoryRouter>,
    )
    selectStatus('all')
}

function getMemberHandles(): string[] {
    return screen.getAllByRole('row')
        .slice(1)
        .map(row => within(row)
            .getAllByRole('cell')[0].textContent || '')
}

const mockedFetchPayments = fetchAssignmentPaymentSplits as jest.MockedFunction<
    typeof fetchAssignmentPaymentSplits
>

describe('EngagementAssignmentsTable', () => {
    beforeEach(() => {
        mockedFetchPayments.mockReset()
        mockedFetchPayments.mockResolvedValue([])
    })

    it('shows hours left from the total hours less the hours already paid', async () => {
        mockedFetchPayments.mockImplementation(async assignmentId => (assignmentId === 'a1'
            ? [
                { details: [{ hoursWorked: '40', status: 'PAID' }] },
                { details: [{ hoursWorked: '8', status: 'CANCELLED' }] },
            ]
            : Promise.reject(new Error('finance is down'))) as never)

        renderTable([
            buildRow('a1', 'first_member', 'ASSIGNED', 'React Developer', 'Payment Testing', '', {
                totalHours: '160',
            }),
            buildRow('a2', 'second_member', 'ASSIGNED', 'Data Engineer', 'API Rollout', '', {
                totalHours: '80',
            }),
            buildRow('a3', 'third_member', 'ASSIGNED', 'React Reviewer', 'API Rollout'),
        ])

        const cellsOf = (index: number): string[] => within(screen.getAllByRole('row')[index])
            .getAllByRole('cell')
            .map(cell => cell.textContent || '')

        expect(cellsOf(1)[3])
            .toBe('Loading...')

        // Only the paid, not the cancelled, hours count; a failed lookup says so; no total means no figure.
        await waitFor(() => expect(cellsOf(1)[3])
            .toBe('120'))
        expect(cellsOf(2)[3])
            .toBe('Unavailable')
        expect(cellsOf(3)[3])
            .toBe('-')
        expect(mockedFetchPayments.mock.calls.map(([assignmentId]) => assignmentId))
            .toEqual(['a1', 'a2'])
    })

    it('shows the assignment columns in order', () => {
        renderTable()

        expect(screen.getAllByRole('columnheader')
            .map(header => header.textContent))
            .toEqual([
                'Assignee',
                'Account',
                'Status',
                'Hours Left',
                'End Date',
                'Wipro ID End Date',
                'Last Paid Date',
                'Payment Cycle',
                'Actions',
            ])
    })

    it('works out the end date from the start date and duration in weeks', () => {
        renderTable([
            buildRow('a1', 'first_member', 'ASSIGNED', 'React Developer', 'Payment Testing', '', {
                durationWeeks: 2,
                endDate: '2027-06-30T00:00:00.000Z',
                startDate: '2026-11-02T00:00:00.000Z',
            }),
            // Without a duration, the end date stored on the assignment.
            buildRow('a2', 'second_member', 'ASSIGNED', 'Data Engineer', 'API Rollout', '', {
                durationWeeks: undefined,
                endDate: '2027-01-31T00:00:00.000Z',
            }),
        ])

        const endDates = screen.getAllByRole('row')
            .slice(1)
            .map(row => within(row)
                .getAllByRole('cell')[4].textContent)

        expect(endDates)
            .toEqual(['Nov 16, 2026', 'Jan 31, 2027'])
    })

    it('sorts by Wipro ID end date with assignments without one last', () => {
        renderTable([
            buildRow('a1', 'first_member', 'ASSIGNED', 'React Developer', 'Payment Testing', '', {
                wiproIdEndDate: '2027-03-01T00:00:00.000Z',
            }),
            buildRow('a2', 'second_member', 'ASSIGNED', 'Data Engineer', 'API Rollout'),
            buildRow('a3', 'third_member', 'ASSIGNED', 'React Reviewer', 'API Rollout', '', {
                wiproIdEndDate: '2026-12-15T00:00:00.000Z',
            }),
        ])

        fireEvent.click(screen.getByRole('button', { name: 'Wipro ID End Date' }))
        expect(getMemberHandles())
            .toEqual(['third_member', 'first_member', 'second_member'])
        expect(within(screen.getAllByRole('row')[1])
            .getAllByRole('cell')[5].textContent)
            .toBe('Dec 15, 2026')

        fireEvent.click(screen.getByRole('button', { name: /Wipro ID End Date/ }))
        expect(getMemberHandles())
            .toEqual(['first_member', 'third_member', 'second_member'])
    })

    it('shows only assigned assignments by default', () => {
        render(
            <MemoryRouter>
                <EngagementAssignmentsTable backUrl='/work/engagements?tab=assignments' rows={rows} />
            </MemoryRouter>,
        )

        expect((screen.getByTestId('work-assignments-status') as HTMLSelectElement).value)
            .toBe('ASSIGNED')
        expect(getMemberHandles())
            .toEqual(['first_member'])
    })

    it('renders one row per assignment with its customer, engagement, and project', () => {
        renderTable()

        expect(getMemberHandles())
            .toEqual(['first_member', 'second_member', 'third_member'])

        const [, firstRow, secondRow, thirdRow] = screen.getAllByRole('row')
        const firstCells = within(firstRow)
            .getAllByRole('cell')
        expect(firstCells[1].textContent)
            .toBe('Acme Corp')
        expect(firstCells[6].textContent)
            .toBe('Oct 20, 2026')
        expect(within(secondRow)
            .getAllByRole('cell')[6].textContent)
            .toBe('-')
        expect(within(thirdRow)
            .getAllByRole('cell')[1].textContent)
            .toBe('-')
        expect(within(firstRow)
            .getByRole('link', { name: 'Project' })
            .getAttribute('href'))
            .toBe('/work/projects/p-a1/challenges')
        expect(within(firstRow)
            .queryByRole('link', { name: 'Payment Testing' }))
            .toBeNull()
        // The engagement title column is gone; the engagement opens from Actions.
        expect(within(firstRow)
            .queryByText('React Developer'))
            .toBeNull()
        expect(within(firstRow)
            .getByRole('link', { name: 'Engagement' })
            .getAttribute('href'))
            .toBe('/work/projects/p-a1/engagements/eng-a1/view')
        expect(within(firstRow)
            .getByRole('link', { name: 'Assignment' })
            .getAttribute('href'))
            .toBe('/work/projects/p-a1/engagements/eng-a1/assignments')
        expect(within(firstRow)
            .getByText('Assigned'))
            .toBeTruthy()
        expect(screen.getByText('Pagination: 3'))
            .toBeTruthy()
    })

    it('links a timesheet only for assignments that can have one', () => {
        renderTable()

        const [, assignedRow, selectedRow] = screen.getAllByRole('row')

        expect(within(assignedRow)
            .getByRole('link', { name: /Timesheet/ })
            .getAttribute('href'))
            .toBe('https://engagements.example.com/eng-a1/timesheets/a1')
        expect(within(selectedRow)
            .queryByRole('link', { name: /Timesheet/ }))
            .toBeNull()
    })

    it('filters by assignment status', () => {
        renderTable()

        selectStatus('SELECTED')

        expect(getMemberHandles())
            .toEqual(['second_member'])
    })

    it('searches by project name', () => {
        renderTable()

        fireEvent.change(screen.getByLabelText('Search assignments by project or customer name'), {
            target: { value: 'api roll' },
        })

        expect(getMemberHandles())
            .toEqual(['second_member', 'third_member'])
    })

    it('searches by customer name', () => {
        renderTable()

        fireEvent.change(screen.getByLabelText('Search assignments by project or customer name'), {
            target: { value: 'globex' },
        })

        expect(getMemberHandles())
            .toEqual(['second_member'])
    })

    it.each([
        ['Payment Cycle', ['second_member', 'third_member', 'first_member']],
    ])('sorts by %s and reverses on a second click', (label, ascending) => {
        renderTable()

        fireEvent.click(screen.getByRole('button', { name: label }))
        expect(getMemberHandles())
            .toEqual(ascending)

        fireEvent.click(screen.getByRole('button', { name: new RegExp(label) }))
        expect(getMemberHandles())
            .toEqual([...ascending].reverse())
    })

    it('sorts by end date with assignments without one last', () => {
        renderTable([
            buildRow('a1', 'first_member', 'ASSIGNED', 'React Developer', 'Payment Testing', '', {
                durationWeeks: 4,
                startDate: '2026-11-02T00:00:00.000Z',
            }),
            buildRow('a2', 'second_member', 'ASSIGNED', 'Data Engineer', 'API Rollout', '', {
                endDate: '',
            }),
            buildRow('a3', 'third_member', 'ASSIGNED', 'React Reviewer', 'API Rollout', '', {
                endDate: '2026-11-20T00:00:00.000Z',
            }),
        ])

        fireEvent.click(screen.getByRole('button', { name: 'End Date' }))
        expect(getMemberHandles())
            .toEqual(['third_member', 'first_member', 'second_member'])

        fireEvent.click(screen.getByRole('button', { name: /^End Date/ }))
        expect(getMemberHandles())
            .toEqual(['first_member', 'third_member', 'second_member'])
    })

    it('sorts by hours left across every page, loading the hours it needs', async () => {
        // Twelve assignments, so two sit past the first page of ten; a12 has the fewest hours left.
        const paidHours: Record<string, number> = { a11: 70, a12: 150 }
        mockedFetchPayments.mockImplementation(async assignmentId => {
            const id = String(assignmentId)
            const hoursWorked = String(paidHours[id] ?? Number(id.slice(1)))

            return [{ details: [{ hoursWorked, status: 'PAID' }] }] as never
        })

        renderTable([
            ...Array.from({ length: 12 }, (_, index) => buildRow(
                `a${index + 1}`,
                `member_${index + 1}`,
                'ASSIGNED',
                'React Developer',
                'Payment Testing',
                '',
                { totalHours: '160' },
            )),
            buildRow('a13', 'no_total_member', 'ASSIGNED', 'Data Engineer', 'API Rollout'),
        ])

        await waitFor(() => expect(mockedFetchPayments)
            .toHaveBeenCalledTimes(10))

        fireEvent.click(screen.getByRole('button', { name: 'Hours Left' }))

        await waitFor(() => expect(getMemberHandles()[0])
            .toBe('member_12'))
        expect(mockedFetchPayments.mock.calls.map(([assignmentId]) => assignmentId))
            .toEqual(expect.arrayContaining(['a11', 'a12']))
        expect(mockedFetchPayments)
            .toHaveBeenCalledTimes(12)
        expect(getMemberHandles()
            .slice(0, 3))
            .toEqual(['member_12', 'member_11', 'member_10'])

        fireEvent.click(screen.getByRole('button', { name: /Hours Left/ }))
        expect(getMemberHandles()[0])
            .toBe('member_1')
    })

    it('sorts by last paid date with never-paid assignments last', () => {
        renderTable()

        fireEvent.click(screen.getByRole('button', { name: 'Last Paid Date' }))
        expect(getMemberHandles())
            .toEqual(['third_member', 'first_member', 'second_member'])

        fireEvent.click(screen.getByRole('button', { name: /Last Paid Date/ }))
        expect(getMemberHandles())
            .toEqual(['first_member', 'third_member', 'second_member'])
    })

    it('searches by engagement name', () => {
        renderTable()

        fireEvent.change(screen.getByLabelText('Search assignments by engagement name'), {
            target: { value: 'react' },
        })

        expect(getMemberHandles())
            .toEqual(['first_member', 'third_member'])
    })

    it('combines the filters', () => {
        renderTable()

        fireEvent.change(screen.getByLabelText('Search assignments by project or customer name'), {
            target: { value: 'api' },
        })
        fireEvent.change(screen.getByLabelText('Search assignments by engagement name'), {
            target: { value: 'react' },
        })

        expect(getMemberHandles())
            .toEqual(['third_member'])
    })

    it('shows an empty state when nothing matches', () => {
        renderTable()

        fireEvent.change(screen.getByLabelText('Search assignments by engagement name'), {
            target: { value: 'nothing like this' },
        })

        expect(screen.getByText('No assignments found.'))
            .toBeTruthy()
        expect(screen.queryByText(/Pagination/))
            .toBeNull()
    })
})
