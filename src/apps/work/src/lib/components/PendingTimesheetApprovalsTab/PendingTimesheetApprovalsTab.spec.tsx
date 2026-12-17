/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports, react/jsx-no-bind */
/* eslint-disable unicorn/no-null */
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react'

import { PendingApprovalTimesheetRow } from '../../models'
import { useFetchPendingApprovalTimesheets } from '../../hooks'
import { returnPendingApprovalTimesheet, sendPendingApprovalReminders } from '../../services'
import {
    showErrorToast,
    showInfoToast,
    showSuccessToast,
} from '../../utils/toast.utils'

import { PendingTimesheetApprovalsTab } from './PendingTimesheetApprovalsTab'

jest.mock('~/libs/ui', () => ({
    Button: (props: { disabled?: boolean, label: string, onClick?: () => void }) => (
        <button disabled={props.disabled} onClick={props.onClick} type='button'>{props.label}</button>
    ),
    IconOutline: {
        ExternalLinkIcon: () => <></>,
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
    InputText: (props: {
        label: string
        name: string
        onChange: (event: { target: { value: string } }) => void
        value?: string
    }) => (
        <label>
            <span>{props.label}</span>
            <input aria-label={props.label} name={props.name} onChange={props.onChange} value={props.value} />
        </label>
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
    useFetchPendingApprovalTimesheets: jest.fn(),
}))
jest.mock('../../services', () => ({
    returnPendingApprovalTimesheet: jest.fn(),
    sendPendingApprovalReminders: jest.fn(),
}))
jest.mock('../../utils/toast.utils', () => ({
    showErrorToast: jest.fn(),
    showInfoToast: jest.fn(),
    showSuccessToast: jest.fn(),
}))
jest.mock('../ConfirmationModal', () => ({
    ConfirmationModal: (props: {
        children?: JSX.Element
        confirmDisabled?: boolean
        confirmText: string
        message: string
        onCancel: () => void
        onConfirm: () => void
        title: string
    }) => (
        <div role='dialog' aria-label={props.title}>
            <p>{props.message}</p>
            {props.children}
            <button disabled={props.confirmDisabled} onClick={props.onConfirm} type='button'>
                {`Confirm ${props.confirmText}`}
            </button>
            <button onClick={props.onCancel} type='button'>Cancel</button>
        </div>
    ),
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

const mockedUseFetch = useFetchPendingApprovalTimesheets as jest.MockedFunction<
    typeof useFetchPendingApprovalTimesheets
>
const mockedSendReminders = sendPendingApprovalReminders as jest.MockedFunction<
    typeof sendPendingApprovalReminders
>
const mockedReturn = returnPendingApprovalTimesheet as jest.MockedFunction<
    typeof returnPendingApprovalTimesheet
>

function buildRow(overrides: Partial<PendingApprovalTimesheetRow> = {}): PendingApprovalTimesheetRow {
    return {
        approvers: [
            { handle: 'maryj', name: 'Mary Jones', userId: '2002' },
            { handle: 'petek', name: null, userId: '2003' },
        ],
        assigneeHandle: 'johnsmith',
        assigneeId: '1001',
        assignmentId: 'asg1',
        engagementId: 'eng1',
        engagementTitle: 'Senior Frontend Engineer',
        entryIds: ['entry1'],
        hours: 8,
        id: 'row-1',
        projectId: '100',
        submittedAt: '2026-10-10T10:00:00.000Z',
        workPeriodEnd: '2026-10-09',
        workPeriodStart: '2026-10-05',
        ...overrides,
    }
}

describe('PendingTimesheetApprovalsTab', () => {
    const mutate = jest.fn()
    const rows = [
        buildRow(),
        buildRow({
            approvers: [],
            assigneeHandle: 'janedoe',
            assignmentId: 'asg2',
            engagementTitle: 'Data Engineer',
            id: 'row-2',
        }),
        buildRow({
            id: 'row-3',
            submittedAt: '2026-10-17T10:00:00.000Z',
            workPeriodEnd: '2026-10-16',
            workPeriodStart: '2026-10-12',
        }),
    ]

    beforeEach(() => {
        jest.clearAllMocks()
        mutate.mockResolvedValue(undefined)
        mockedUseFetch.mockReturnValue({
            error: undefined,
            isLoading: false,
            meta: { page: 1, perPage: 50, totalCount: 3, totalPages: 1 },
            mutate,
            rows,
        })
    })

    it('shows when a reminder was last sent, and nothing when none was', () => {
        mockedUseFetch.mockReturnValue({
            error: undefined,
            isLoading: false,
            meta: { page: 1, perPage: 50, totalCount: 1, totalPages: 1 },
            mutate,
            rows: [
                buildRow({ reminderSentAt: '2026-11-20T10:00:00.000Z' }),
                buildRow({ id: 'row-2', reminderSentAt: null }),
            ],
        } as never)

        render(<PendingTimesheetApprovalsTab />)

        expect(screen.getByRole('columnheader', { name: 'Reminder Sent Date' }))
            .toBeTruthy()
        const [, sentRow, unsentRow] = screen.getAllByRole('row')
        expect(sentRow.lastElementChild?.textContent)
            .toBe('Nov 20, 2026')
        expect(unsentRow.lastElementChild?.textContent)
            .toBe('')
    })

    it('lists engagement, assignee, work period, submitted date, and approvers', () => {
        render(<PendingTimesheetApprovalsTab />)

        expect(screen.getAllByText('Senior Frontend Engineer'))
            .toHaveLength(2)
        expect(screen.getByText('janedoe'))
            .toBeTruthy()
        expect(screen.getAllByText('Oct 5, 2026 - Oct 9, 2026'))
            .toHaveLength(2)
        expect(screen.getByText('Oct 12, 2026 - Oct 16, 2026'))
            .toBeTruthy()
        expect(screen.getByText('Oct 17, 2026'))
            .toBeTruthy()
        expect(screen.getAllByText('Mary Jones (maryj), petek'))
            .toHaveLength(2)
        expect(screen.getByText('No manager assigned'))
            .toBeTruthy()
        expect(screen.getByText('Pagination: 3'))
            .toBeTruthy()
    })

    it('links the engagement name to the engagement and the work period to the timesheet, in new tabs', () => {
        render(<PendingTimesheetApprovalsTab />)

        const engagementLink = screen.getByRole('link', { name: 'Data Engineer' })
        const [, periodLink] = Array.from(engagementLink.closest('tr')
            ?.querySelectorAll('a') ?? [])

        expect(engagementLink.getAttribute('href'))
            .toBe('/work/projects/100/engagements/eng1/view')
        expect(engagementLink.getAttribute('target'))
            .toBe('_blank')
        expect(periodLink.getAttribute('href'))
            .toBe('https://engagements.test/eng1/timesheets/asg2')
        expect(periodLink.getAttribute('target'))
            .toBe('_blank')
        expect(periodLink.getAttribute('rel'))
            .toBe('noreferrer noopener')
    })

    it('filters by engagement name and work period', async () => {
        render(<PendingTimesheetApprovalsTab excludeTestProjects />)

        fireEvent.change(screen.getByLabelText('Engagement name'), {
            target: { value: ' Frontend ' },
        })
        fireEvent.change(screen.getByLabelText('Work period from'), { target: { value: '2026-10-01' } })
        fireEvent.change(screen.getByLabelText('Work period to'), { target: { value: '2026-10-31' } })

        await waitFor(() => {
            expect(mockedUseFetch)
                .toHaveBeenLastCalledWith(
                    {
                        engagement: 'Frontend',
                        excludeTestProjects: true,
                        fromDate: '2026-10-01',
                        page: 1,
                        perPage: 50,
                        sortOrder: 'asc',
                        toDate: '2026-10-31',
                    },
                    true,
                )
        })
    })

    it('sorts by submitted date, oldest first, and flips the order from the column header', () => {
        render(<PendingTimesheetApprovalsTab />)

        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(expect.objectContaining({ sortOrder: 'asc' }), true)

        const header = screen.getByRole('button', { name: /Submitted Date/ })
        expect(header.closest('th')
            ?.getAttribute('aria-sort'))
            .toBe('ascending')

        fireEvent.click(header)

        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, sortOrder: 'desc' }), true)
        expect(screen.getByRole('button', { name: /Submitted Date/ })
            .closest('th')
            ?.getAttribute('aria-sort'))
            .toBe('descending')
    })

    it('does not request an inverted work period', () => {
        render(<PendingTimesheetApprovalsTab />)

        fireEvent.change(screen.getByLabelText('Work period from'), { target: { value: '2026-10-31' } })
        fireEvent.change(screen.getByLabelText('Work period to'), { target: { value: '2026-10-01' } })

        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(expect.anything(), false)
        expect(screen.getByText('The to date cannot be earlier than the from date.'))
            .toBeTruthy()
    })

    it('does not request a work period longer than 45 days', () => {
        render(<PendingTimesheetApprovalsTab />)

        fireEvent.change(screen.getByLabelText('Work period from'), { target: { value: '2026-10-01' } })
        fireEvent.change(screen.getByLabelText('Work period to'), { target: { value: '2026-11-15' } })

        expect(mockedUseFetch)
            .toHaveBeenLastCalledWith(expect.anything(), false)
        expect(screen.getByText('The work period cannot span more than 45 days.'))
            .toBeTruthy()
    })

    it('sends one reminder request for the selected assignments and reports the result', async () => {
        mockedSendReminders.mockResolvedValue({
            engagementsWithoutManagers: [{ engagementId: 'eng2', engagementTitle: 'Data Engineer' }],
            recipients: [
                { handle: 'maryj', sent: true, userId: '2002' },
                { handle: 'petek', sent: false, userId: '2003' },
            ],
            sentCount: 1,
            skippedAssignmentIds: [],
        })

        render(<PendingTimesheetApprovalsTab />)

        expect(screen.getByRole('button', { name: 'Send Reminder' }))
            .toHaveProperty('disabled', true)

        fireEvent.click(screen.getByLabelText('Select all pending timesheets on this page'))

        expect(screen.getByText('3 selected'))
            .toBeTruthy()

        fireEvent.click(screen.getByRole('button', { name: 'Send Reminder' }))

        expect(screen.getByRole('dialog', { name: 'Send Approval Reminders' }).textContent)
            .toContain('3 selected timesheets? Each assigned manager gets one email (2 managers).')

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Confirm Send Reminder' }))
        })

        // Two rows share an assignment, so it is only named once.
        expect(mockedSendReminders)
            .toHaveBeenCalledWith(['asg1', 'asg2'])
        expect(showSuccessToast)
            .toHaveBeenCalledWith('Reminder sent to 1 manager')
        expect(showErrorToast)
            .toHaveBeenCalledWith('Could not send a reminder to petek.')
        expect(showErrorToast)
            .toHaveBeenCalledWith(
                'No manager is assigned to Data Engineer, so nobody was reminded about it.',
            )
        expect(screen.queryByRole('dialog'))
            .toBeNull()
        expect(screen.getByText('0 selected'))
            .toBeTruthy()
        expect(mutate)
            .toHaveBeenCalled()
    })

    it('tells the administrator when selected timesheets no longer need a reminder', async () => {
        mockedSendReminders.mockResolvedValue({
            engagementsWithoutManagers: [],
            recipients: [],
            sentCount: 0,
            skippedAssignmentIds: ['asg2'],
        })

        render(<PendingTimesheetApprovalsTab />)

        fireEvent.click(screen.getByLabelText('Select janedoe Oct 5, 2026 - Oct 9, 2026'))
        fireEvent.click(screen.getByRole('button', { name: 'Send Reminder' }))

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Confirm Send Reminder' }))
        })

        expect(mockedSendReminders)
            .toHaveBeenCalledWith(['asg2'])
        expect(showInfoToast)
            .toHaveBeenCalledWith(
                '1 selected timesheet no longer awaiting approval, so no reminder was needed.',
            )
    })

    it('keeps the selection when sending fails', async () => {
        mockedSendReminders.mockRejectedValue(new Error('Timesheet approval reminder emails are not configured.'))

        render(<PendingTimesheetApprovalsTab />)

        fireEvent.click(screen.getByLabelText('Select janedoe Oct 5, 2026 - Oct 9, 2026'))
        fireEvent.click(screen.getByRole('button', { name: 'Send Reminder' }))

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Confirm Send Reminder' }))
        })

        expect(showErrorToast)
            .toHaveBeenCalledWith('Timesheet approval reminder emails are not configured.')
        expect(screen.getByText('1 selected'))
            .toBeTruthy()
        expect(screen.getByRole('dialog', { name: 'Send Approval Reminders' }))
            .toBeTruthy()
    })

    it('returns the selected timesheets for corrections with a mandatory reason', async () => {
        mockedReturn.mockResolvedValue(undefined)

        render(<PendingTimesheetApprovalsTab />)

        expect(screen.getByRole('button', { name: 'Return for Corrections' }))
            .toHaveProperty('disabled', true)

        fireEvent.click(screen.getByLabelText('Select johnsmith Oct 5, 2026 - Oct 9, 2026'))
        fireEvent.click(screen.getByLabelText('Select janedoe Oct 5, 2026 - Oct 9, 2026'))
        fireEvent.click(screen.getByRole('button', { name: 'Return for Corrections' }))

        const dialog = screen.getByRole('dialog', { name: 'Return for Corrections' })
        expect(dialog.textContent)
            .toContain('Data Engineer - janedoe - Oct 5, 2026 - Oct 9, 2026 - 8 hours')
        expect(screen.getByRole('button', { name: 'Confirm Return for Corrections' }))
            .toHaveProperty('disabled', true)

        fireEvent.change(screen.getByLabelText('Corrections required'), {
            target: { value: ' Split the hours by task ' },
        })

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Confirm Return for Corrections' }))
        })

        expect(mockedReturn)
            .toHaveBeenCalledWith(rows[0], 'Split the hours by task')
        expect(mockedReturn)
            .toHaveBeenCalledWith(rows[1], 'Split the hours by task')
        expect(showSuccessToast)
            .toHaveBeenCalledWith('Returned 2 timesheets for corrections')
        expect(screen.queryByRole('dialog'))
            .toBeNull()
        expect(screen.getByText('0 selected'))
            .toBeTruthy()
        expect(mutate)
            .toHaveBeenCalled()
    })

    it('keeps the timesheets that could not be returned selected', async () => {
        mockedReturn
            .mockResolvedValueOnce(undefined)
            .mockRejectedValueOnce(new Error('Only submitted entries can be returned for corrections.'))

        render(<PendingTimesheetApprovalsTab />)

        fireEvent.click(screen.getByLabelText('Select johnsmith Oct 5, 2026 - Oct 9, 2026'))
        fireEvent.click(screen.getByLabelText('Select janedoe Oct 5, 2026 - Oct 9, 2026'))
        fireEvent.click(screen.getByRole('button', { name: 'Return for Corrections' }))
        fireEvent.change(screen.getByLabelText('Corrections required'), {
            target: { value: 'Split the hours by task' },
        })

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Confirm Return for Corrections' }))
        })

        expect(showSuccessToast)
            .toHaveBeenCalledWith('Returned 1 timesheet for corrections')
        expect(showErrorToast)
            .toHaveBeenCalledWith(
                'Could not return janedoe (Oct 5, 2026 - Oct 9, 2026): '
                + 'Only submitted entries can be returned for corrections.',
            )
        expect(screen.getByText('1 selected'))
            .toBeTruthy()
        expect(screen.getByRole('dialog', { name: 'Return for Corrections' }))
            .toBeTruthy()
    })

    it('shows an empty state', () => {
        mockedUseFetch.mockReturnValue({
            error: undefined,
            isLoading: false,
            meta: { page: 1, perPage: 50, totalCount: 0, totalPages: 0 },
            mutate,
            rows: [],
        })

        render(<PendingTimesheetApprovalsTab />)

        expect(screen.getByText('No timesheets are pending approval.'))
            .toBeTruthy()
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

        render(<PendingTimesheetApprovalsTab />)
        fireEvent.click(screen.getByRole('button', { name: 'Next page' }))

        expect(mockedUseFetch.mock.calls[mockedUseFetch.mock.calls.length - 1][0].page)
            .toBe(2)
    })
})
