/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports, react/jsx-no-bind */
/* eslint-disable unicorn/no-null */
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react'

import { ApprovedTimesheetRow } from '../../models'
import { useFetchApprovedTimesheets } from '../../hooks'
import { createApprovedTimesheetPayments } from '../../services/approved-timesheet-payments.service'
import { fetchProjectBillingAccount } from '../../services/projects.service'

import { ApprovedTimesheetsTab } from './ApprovedTimesheetsTab'

jest.mock('~/libs/ui', () => ({
    BaseModal: (props: {
        buttons: JSX.Element
        children: JSX.Element
        open: boolean
        title: string
    }) => (props.open
        ? (
            <div role='dialog' aria-label={props.title}>
                {props.children}
                {props.buttons}
            </div>
        )
        : <></>),
    Button: (props: { disabled?: boolean, label: string, onClick?: () => void }) => (
        <button disabled={props.disabled} onClick={props.onClick} type='button'>{props.label}</button>
    ),
    IconOutline: {
        ExternalLinkIcon: () => <></>,
        SearchIcon: () => <span>search-icon</span>,
    },
    InputCheckbox: (props: { checked: boolean, label: string, onClick: () => void }) => (
        <input
            aria-label={props.label}
            checked={props.checked}
            onChange={() => undefined}
            onClick={props.onClick}
            type='checkbox'
        />
    ),
    Tooltip: (props: { children: JSX.Element, content: string }) => (
        <span data-tooltip={props.content}>{props.children}</span>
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
    useFetchApprovedTimesheets: jest.fn(),
}))
jest.mock('../../services/approved-timesheet-payments.service', () => ({
    createApprovedTimesheetPayments: jest.fn(),
}))
jest.mock('../../services/projects.service', () => ({
    fetchProjectBillingAccount: jest.fn(),
}))
jest.mock('../../utils/toast.utils', () => ({
    showErrorToast: jest.fn(),
    showSuccessToast: jest.fn(),
}))
jest.mock('../ErrorMessage', () => ({
    ErrorMessage: (props: { message: string }) => <div>{props.message}</div>,
}))
jest.mock('../LoadingSpinner', () => ({
    LoadingSpinner: () => <div>Loading</div>,
}))
jest.mock('../Pagination', () => ({
    Pagination: (props: { onPageChange: (page: number) => void, page: number, total: number }) => (
        <div>
            {`Pagination: ${props.total}`}
            <button onClick={() => props.onPageChange(props.page + 1)} type='button'>Next page</button>
        </div>
    ),
}))

const mockedUseFetch = useFetchApprovedTimesheets as jest.MockedFunction<typeof useFetchApprovedTimesheets>
const mockedCreatePayments = createApprovedTimesheetPayments as jest.MockedFunction<
    typeof createApprovedTimesheetPayments
>
const mockedFetchBillingAccount = fetchProjectBillingAccount as jest.MockedFunction<
    typeof fetchProjectBillingAccount
>

function buildRow(overrides: Partial<ApprovedTimesheetRow> = {}): ApprovedTimesheetRow {
    return {
        agreementRate: '2000',
        approvalComment: 'Looks good',
        approvedAt: '2026-10-10T10:00:00.000Z',
        approvedBy: '2002',
        approvedByHandle: 'maryj',
        approvedByName: 'Mary Jones',
        assigneeHandle: 'johnsmith',
        assigneeId: '1001',
        assignmentId: 'asg1',
        engagementId: 'eng1',
        engagementTitle: 'Senior Frontend Engineer',
        entryIds: ['entry1'],
        hours: 8,
        hoursLeft: 120,
        id: 'row-1',
        paymentCycle: 'WEEKLY',
        projectId: '100',
        projectName: 'Acme Portal',
        ratePerHour: '50',
        standardHoursPerDay: 8,
        standardHoursPerWeek: null,
        workPeriodEnd: '2026-10-09',
        workPeriodStart: '2026-10-05',
        ...overrides,
    }
}

describe('ApprovedTimesheetsTab', () => {
    const mutate = jest.fn()
    const rows = [
        buildRow(),
        buildRow({
            approvalComment: null,
            approvedByName: null,
            assigneeHandle: 'janedoe',
            engagementTitle: 'Data Engineer',
            hoursLeft: null,
            id: 'row-2',
        }),
    ]

    beforeEach(() => {
        jest.clearAllMocks()
        mutate.mockResolvedValue(undefined)
        mockedUseFetch.mockReturnValue({
            error: undefined,
            isLoading: false,
            meta: { page: 1, perPage: 50, totalCount: 2, totalPages: 1 },
            mutate,
            rows,
        } as never)
    })

    it('asks for 50 rows per page by default', () => {
        render(<ApprovedTimesheetsTab />)

        expect(mockedUseFetch)
            .toHaveBeenCalledWith(expect.objectContaining({ page: 1, perPage: 50 }))
    })

    it('links the engagement name to the engagement and the work period to the timesheet, in new tabs', () => {
        render(<ApprovedTimesheetsTab />)

        const engagementLink = screen.getByRole('link', { name: 'Senior Frontend Engineer' })
        const [, periodLink] = Array.from(engagementLink.closest('tr')
            ?.querySelectorAll('a') ?? [])

        expect(engagementLink.getAttribute('href'))
            .toBe('/work/projects/100/engagements/eng1/view')
        expect(engagementLink.getAttribute('target'))
            .toBe('_blank')
        expect(periodLink.getAttribute('href'))
            .toBe('https://engagements.test/eng1/timesheets/asg1?status=APPROVED')
        expect(periodLink.getAttribute('target'))
            .toBe('_blank')
        expect(periodLink.getAttribute('rel'))
            .toBe('noreferrer noopener')
    })

    it('shows the read-only approval fields', () => {
        render(<ApprovedTimesheetsTab />)

        expect(screen.getByText('Senior Frontend Engineer'))
            .toBeTruthy()
        expect(screen.getByText('johnsmith'))
            .toBeTruthy()
        expect(screen.getByText('120'))
            .toBeTruthy()
        expect(screen.getAllByText('Oct 5, 2026 - Oct 9, 2026'))
            .toHaveLength(2)
        expect(screen.getByText('Mary Jones (maryj)'))
            .toBeTruthy()
        // Without a resolved name the approver falls back to the handle alone.
        expect(screen.getByText('maryj'))
            .toBeTruthy()
        expect(screen.getByText('Looks good'))
            .toBeTruthy()
    })

    it('sends the engagement and assignee filters to the API', async () => {
        render(<ApprovedTimesheetsTab />)

        fireEvent.change(screen.getByLabelText('Search approved timesheets by engagement name'), {
            target: { value: 'Data' },
        })
        fireEvent.change(screen.getByLabelText('Search approved timesheets by assigned member'), {
            target: { value: 'jane' },
        })

        await waitFor(() => expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(expect.objectContaining({
                assignee: 'jane',
                engagement: 'Data',
                page: 1,
            })))
    })

    it('hides paid timesheets by default and lists them once unchecked', () => {
        render(<ApprovedTimesheetsTab />)

        const hidePaid = screen.getByLabelText('Hide Paid Timesheets') as HTMLInputElement
        expect(hidePaid.checked)
            .toBe(true)
        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(expect.objectContaining({ includePaid: undefined }))

        fireEvent.click(hidePaid)

        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(expect.objectContaining({ includePaid: true, page: 1 }))
        expect((screen.getByLabelText('Hide Paid Timesheets') as HTMLInputElement).checked)
            .toBe(false)
    })

    it('does not let a paid timesheet be selected, alone or with the page', () => {
        mockedUseFetch.mockReturnValue({
            error: undefined,
            isLoading: false,
            meta: { page: 1, perPage: 50, totalCount: 2, totalPages: 1 },
            mutate,
            rows: [
                buildRow(),
                buildRow({
                    assigneeHandle: 'janedoe',
                    id: 'row-paid',
                    paid: true,
                    paidAt: '2026-10-20T10:00:00.000Z',
                    paymentReference: 'win-1',
                }),
            ],
        } as never)

        render(<ApprovedTimesheetsTab />)

        const paidRow = screen.getByText('janedoe')
            .closest('tr') as HTMLElement
        expect(paidRow.querySelector('input[type="checkbox"]'))
            .toBeNull()
        expect(paidRow.textContent)
            .toContain('Paid')

        fireEvent.click(screen.getByLabelText('Select all approved timesheets on this page'))

        expect(screen.getByText('1 selected'))
            .toBeTruthy()
    })

    it('labels a paid timesheet with its payment status, and still does not let it be selected', () => {
        mockedUseFetch.mockReturnValue({
            error: undefined,
            isLoading: false,
            meta: { page: 1, perPage: 50, totalCount: 2, totalPages: 1 },
            mutate,
            rows: [
                buildRow({
                    assigneeHandle: 'cancelleduser',
                    id: 'row-cancelled',
                    paid: true,
                    paymentReference: 'win-1',
                    paymentStatus: 'CANCELLED',
                }),
                buildRow({
                    assigneeHandle: 'onholduser',
                    id: 'row-on-hold',
                    paid: true,
                    paymentReference: 'win-2',
                    paymentStatus: 'ON_HOLD_ADMIN',
                }),
            ],
        } as never)

        render(<ApprovedTimesheetsTab />)

        const cancelledRow = screen.getByText('cancelleduser')
            .closest('tr') as HTMLElement
        expect(cancelledRow.textContent)
            .toContain('Cancelled')
        expect(cancelledRow.textContent)
            .not.toContain('Paid')
        expect(cancelledRow.querySelector('input[type="checkbox"]'))
            .toBeNull()
        expect(screen.getByText('onholduser')
            .closest('tr')?.textContent)
            .toContain('On Hold Admin')
    })

    it('disables Pay until a timesheet is selected', () => {
        render(<ApprovedTimesheetsTab />)

        expect((screen.getByText('Pay') as HTMLButtonElement).disabled)
            .toBe(true)

        fireEvent.click(screen.getByLabelText('Select all approved timesheets on this page'))

        expect(screen.getByText('2 selected'))
            .toBeTruthy()
        expect((screen.getByText('Pay') as HTMLButtonElement).disabled)
            .toBe(false)
    })

    it('creates payments for the selected timesheets with the remarks', async () => {
        mockedCreatePayments.mockResolvedValue([
            { paymentReference: 'win-1', row: rows[0], status: 'paid' },
        ])

        render(<ApprovedTimesheetsTab />)

        fireEvent.click(screen.getByLabelText('Select johnsmith Oct 5, 2026 - Oct 9, 2026'))
        fireEvent.click(screen.getByText('Pay'))

        expect(screen.getByText(
            'Add your remark and proceed to create payments for the selected timesheets',
        ))
            .toBeTruthy()

        fireEvent.change(screen.getByLabelText('Remarks (optional)'), {
            target: { value: 'Invoice https://example.com/1' },
        })

        await act(async () => {
            fireEvent.click(screen.getByText('Create Payments'))
        })

        expect(mockedCreatePayments)
            .toHaveBeenCalledWith([rows[0]], 'Invoice https://example.com/1')
        expect(mutate)
            .toHaveBeenCalled()
        expect(screen.getByText('0 selected'))
            .toBeTruthy()
    })

    it('breaks the selection down by engagement and assignee, with the fee', async () => {
        mockedFetchBillingAccount.mockImplementation(async projectId => {
            if (projectId === '100') {
                return { billingAccount: { active: true, id: 'ba-1', markup: 1.25 } } as never
            }

            throw new Error('Not found')
        })

        mockedUseFetch.mockReturnValue({
            error: undefined,
            isLoading: false,
            meta: { page: 1, perPage: 50, totalCount: 3, totalPages: 1 },
            mutate,
            rows: [
                buildRow({ hours: 30, id: 'row-1' }),
                // Same assignee, the following week: agreed hours cover both weeks.
                buildRow({
                    hours: 20,
                    id: 'row-3',
                    workPeriodEnd: '2026-10-16',
                    workPeriodStart: '2026-10-12',
                }),
                buildRow({
                    assigneeHandle: 'janedoe',
                    assignmentId: 'asg2',
                    engagementId: 'eng2',
                    engagementTitle: 'Data Engineer',
                    hours: 45,
                    id: 'row-2',
                    projectId: '200',
                }),
            ],
        } as never)

        render(<ApprovedTimesheetsTab />)

        fireEvent.click(screen.getByLabelText('Select all approved timesheets on this page'))
        fireEvent.click(screen.getByText('Pay'))

        const dialog = screen.getByRole('dialog')
        const readRows = (): string[] => Array.from(dialog.querySelectorAll('tbody tr'))
            .map(row => Array.from(row.querySelectorAll('th, td'))
                .map(cell => cell.textContent)
                .join(' | '))

        expect(Array.from(dialog.querySelectorAll('thead th'))
            .map(header => header.textContent))
            .toEqual(['Assignee', 'Hours', 'Amount', 'Fee'])
        // The fee is the amount times the project's billing account markup; a dash when it is unknown.
        await waitFor(() => expect(readRows())
            .toEqual([
                'Senior Frontend Engineer',
                'johnsmith | 50 | $2,500.00 | $3,125.00',
                'Data Engineer',
                'janedoe | 45 | $2,250.00 | -',
            ]))
        expect(mockedFetchBillingAccount)
            .toHaveBeenCalledTimes(2)
        // 50 hours over two 40-hour weeks is fine; 45 hours in one 40-hour week is flagged.
        expect(screen.getByText('50')
            .closest('[data-tooltip]'))
            .toBeNull()
        expect(screen.getByText('45')
            .closest('[data-tooltip]')
            ?.getAttribute('data-tooltip'))
            .toBe('45 hours is above the 40 agreed hours for the selected period')
    })

    it('stays on the next page while it loads, instead of going back to the first', () => {
        mockedUseFetch.mockImplementation(query => (query.page === 1
            ? {
                error: undefined,
                isLoading: false,
                meta: { page: 1, perPage: 50, totalCount: 120, totalPages: 3 },
                mutate,
                rows,
            }
            // The next page is not loaded yet, so there is no meta to clamp against.
            : {
                error: undefined,
                isLoading: true,
                meta: undefined,
                mutate,
                rows: [],
            }) as never)

        render(<ApprovedTimesheetsTab />)
        fireEvent.click(screen.getByRole('button', { name: 'Next page' }))

        expect(mockedUseFetch.mock.calls[mockedUseFetch.mock.calls.length - 1][0].page)
            .toBe(2)
    })
})
