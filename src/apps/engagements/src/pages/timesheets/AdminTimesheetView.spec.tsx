/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports,
   unicorn/no-null -- the entry fixture mirrors the API payload, which uses null for absent values */
import '@testing-library/jest-dom'

import React from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'react-toastify'

import type { TimesheetEntry, TimesheetView } from '../../lib/models'
import { TimesheetEntryStatus, TimesheetViewerRole } from '../../lib/models'
import {
    approveTimesheetEntries,
    deleteTimesheetEntries,
    getTimesheet,
    getTimesheetEntryAudit,
    reopenTimesheetEntries,
    revertTimesheetEntriesToDraft,
    saveTimesheetEntries,
    submitTimesheetEntries,
} from '../../lib/services'

import AdminTimesheetView from './AdminTimesheetView'

jest.mock('react-toastify', () => ({
    toast: { error: jest.fn(), success: jest.fn() },
}))

jest.mock('~/libs/ui', () => ({
    BaseModal: (props: {
        buttons?: React.ReactNode
        children: React.ReactNode
        open: boolean
        title?: string
    }) => (props.open
        ? (
            <div role='dialog'>
                <h2>{props.title}</h2>
                {props.children}
                {props.buttons}
            </div>
        )
        : <></>),
    Button: (props: {
        disabled?: boolean
        label: string
        onClick?: () => void
    }) => (
        <button disabled={props.disabled} onClick={props.onClick} type='button'>
            {props.label}
        </button>
    ),
    InputDatePicker: (props: {
        date?: Date
        disabled?: boolean
        label: string
        onChange: (date: Date | null) => void
    }) => {
        const handleChange = function handleChange(
            event: React.ChangeEvent<HTMLInputElement>,
        ): void {
            const value = event.target.value
            if (!value) {
                props.onChange(null)
                return
            }

            const [year, month, day] = value.split('-')
                .map(Number)
            props.onChange(new Date(year, month - 1, day))
        }

        return (
            <label>
                {props.label}
                <input
                    disabled={props.disabled}
                    onChange={handleChange}
                    type='date'
                    value={props.date
                        ? `${props.date.getFullYear()}-${String(props.date.getMonth() + 1)
                            .padStart(2, '0')}-${String(props.date.getDate())
                            .padStart(2, '0')}`
                        : ''}
                />
            </label>
        )
    },
    InputSelect: (props: {
        label: string
        onChange: (event: React.ChangeEvent<HTMLInputElement>) => void
        options: Array<{ label?: React.ReactNode, value: string }>
        value?: string
    }) => (
        <label>
            {props.label}
            <select
                onChange={function onChange(event: React.ChangeEvent<HTMLSelectElement>) {
                    props.onChange({
                        target: { value: event.target.value },
                    } as React.ChangeEvent<HTMLInputElement>)
                }}
                value={props.value}
            >
                {props.options.map(option => (
                    <option key={option.value} value={option.value}>
                        {option.label ?? option.value}
                    </option>
                ))}
            </select>
        </label>
    ),
    LoadingSpinner: () => <div>loading</div>,
    // A working stand-in for the shared confirmation hook: confirm() opens a dialog and resolves with
    // the button pressed.
    useConfirmationModal: () => {
        // jest.mock factories cannot close over imports, so React is required here.
        // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
        const mockReact: typeof import('react') = require('react')

        const [pending, setPending] = mockReact.useState<{
            content: string
            resolve:(confirmed: boolean) => void
            title: string
        } | undefined>()

        return {
            confirm: (props: { content: string, title: string }) => new Promise<boolean>(resolve => {
                setPending({ ...props, resolve })
            }),
            modal: pending && (
                <div role='alertdialog'>
                    <h2>{pending.title}</h2>
                    <p>{pending.content}</p>
                    <button
                        onClick={function onContinue() {
                            setPending(undefined)
                            pending.resolve(true)
                        }}
                        type='button'
                    >
                        Continue
                    </button>
                    <button
                        onClick={function onCancel() {
                            setPending(undefined)
                            pending.resolve(false)
                        }}
                        type='button'
                    >
                        Cancel
                    </button>
                </div>
            ),
        }
    },
}), { virtual: true })

// The audit modal links handles to profiles; jest has no path alias for `~/config`.
jest.mock('~/config', () => ({
    EnvironmentConfig: { URLS: { USER_PROFILE: 'https://profiles.example' } },
}), { virtual: true })

jest.mock('../../lib/services', () => ({
    approveTimesheetEntries: jest.fn(),
    deleteTimesheetEntries: jest.fn(),
    getTimesheet: jest.fn(),
    getTimesheetEntryAudit: jest.fn()
        .mockResolvedValue([]),
    reopenTimesheetEntries: jest.fn(),
    revertTimesheetEntriesToDraft: jest.fn(),
    saveTimesheetEntries: jest.fn(),
    submitTimesheetEntries: jest.fn(),
}))

const mockApprove = approveTimesheetEntries as jest.MockedFunction<typeof approveTimesheetEntries>
const mockGetTimesheet = getTimesheet as jest.MockedFunction<typeof getTimesheet>
const mockDelete = deleteTimesheetEntries as jest.MockedFunction<typeof deleteTimesheetEntries>
const mockReopen = reopenTimesheetEntries as jest.MockedFunction<typeof reopenTimesheetEntries>
const mockRevert = revertTimesheetEntriesToDraft as jest.MockedFunction<
    typeof revertTimesheetEntriesToDraft
>
const mockSave = saveTimesheetEntries as jest.MockedFunction<typeof saveTimesheetEntries>
const mockSubmit = submitTimesheetEntries as jest.MockedFunction<typeof submitTimesheetEntries>
const mockGetAudit = getTimesheetEntryAudit as jest.MockedFunction<typeof getTimesheetEntryAudit>

const entry = (overrides: Partial<TimesheetEntry> = {}): TimesheetEntry => ({
    approvalComment: null,
    approvedAt: null,
    approvedByHandle: null,
    hoursWorked: '8.50',
    id: 'entry-1',
    isPaid: false,
    outsideAssignmentWindow: false,
    remarks: 'Sprint planning',
    reopenComment: null,
    reopenedAt: null,
    status: TimesheetEntryStatus.DRAFT,
    submittedAt: null,
    workDate: '2026-09-07',
    ...overrides,
} as TimesheetEntry)

const timesheet = (entries: TimesheetEntry[]): TimesheetView => ({
    assignment: {
        endDate: '2026-09-30',
        hoursLeft: null,
        id: 'asg-1',
        memberHandle: 'johnsmith',
        memberId: '1001',
        memberName: 'John Smith',
        standardHoursPerDay: 8,
        startDate: '2026-09-01',
        status: 'ASSIGNED',
        totalHours: null,
    },
    engagementId: 'eng-1',
    engagementTitle: 'Senior Frontend Engineer',
    entries,
    managers: [{ handle: 'maryj', name: 'Mary Jones', userId: '2002' }],
    viewerRole: TimesheetViewerRole.ADMINISTRATOR,
})

const renderView = (entries: TimesheetEntry[]): {
    onTimesheetChange: jest.Mock
} & ReturnType<typeof render> => {
    const onTimesheetChange = jest.fn()
    const utils = render(
        <AdminTimesheetView
            onTimesheetChange={onTimesheetChange}
            timesheet={timesheet(entries)}
        />,
    )

    return { onTimesheetChange, ...utils }
}

const switchToApprovedStatus = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
    await user.selectOptions(screen.getByLabelText('Status'), TimesheetEntryStatus.APPROVED)
}

describe('AdminTimesheetView', () => {
    beforeEach(() => {
        jest.clearAllMocks()
        mockGetTimesheet.mockResolvedValue(timesheet([entry()]))
        mockGetAudit.mockResolvedValue([])
    })

    it('shows only the entries returned for corrections under Returned for Corrections', async () => {
        const user = userEvent.setup()
        renderView([
            entry({ status: TimesheetEntryStatus.SUBMITTED }),
            entry({
                id: 'entry-2',
                returnComment: 'Split the hours by task',
                returnedAt: '2026-09-09T10:00:00.000Z',
                returnedByHandle: 'maryj',
                workDate: '2026-09-08',
            }),
        ])

        await user.selectOptions(screen.getByLabelText('Status'), 'RETURNED')

        expect(screen.queryByLabelText('Hours worked on 07-09-2026'))
            .toBeNull()
        expect(screen.getByLabelText('Hours worked on 08-09-2026'))
            .toBeInTheDocument()
        // Returned entries are drafts, so they come from the same load as Pending Approval.
        expect(mockGetTimesheet)
            .toHaveBeenLastCalledWith('eng-1', 'asg-1', {
                fromDate: undefined,
                status: undefined,
                toDate: undefined,
            })
    })

    it('leaves the entries returned for corrections out of Pending Approval', () => {
        renderView([
            entry({ status: TimesheetEntryStatus.SUBMITTED }),
            entry({
                id: 'entry-2',
                returnComment: 'Split the hours by task',
                returnedAt: '2026-09-09T10:00:00.000Z',
                returnedByHandle: 'maryj',
                workDate: '2026-09-08',
            }),
        ])

        expect(screen.getByLabelText('Hours worked on 07-09-2026'))
            .toBeInTheDocument()
        expect(screen.queryByLabelText('Hours worked on 08-09-2026'))
            .toBeNull()
    })

    it('lets an administrator edit any row, including a submitted one', () => {
        renderView([entry({ status: TimesheetEntryStatus.SUBMITTED })])

        expect(screen.getByLabelText('Hours worked on 07-09-2026'))
            .toBeEnabled()
        expect(screen.getByLabelText('Remarks for 07-09-2026'))
            .toBeEnabled()
    })

    it('saves a draft edit without a reason, because nobody is being overridden', async () => {
        const user = userEvent.setup()
        mockSave.mockResolvedValue(timesheet([entry({ hoursWorked: '9.00' })]))
        renderView([entry()])

        const hoursInput = screen.getByLabelText('Hours worked on 07-09-2026')
        await user.clear(hoursInput)
        await user.type(hoursInput, '9')
        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Save' }))

        await waitFor(() => {
            expect(mockSave)
                .toHaveBeenCalledWith('eng-1', 'asg-1', {
                    entries: [{ hoursWorked: '9', remarks: 'Sprint planning', workDate: '2026-09-07' }],
                    overrideReason: undefined,
                })
        })
        expect(toast.success)
            .toHaveBeenCalledWith('Timesheet saved.')
    })

    it('offers Save only once an edited row is selected', async () => {
        const user = userEvent.setup()
        renderView([
            entry(),
            entry({ id: 'entry-2', workDate: '2026-09-08' }),
        ])

        const hoursInput = screen.getByLabelText('Hours worked on 07-09-2026')
        await user.clear(hoursInput)
        await user.type(hoursInput, '9')

        expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()

        // Selecting an unedited row still leaves nothing to save.
        await user.click(screen.getByLabelText('Select 08-09-2026'))
        expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()

        await user.click(screen.getByLabelText('Select 07-09-2026'))
        expect(screen.getByRole('button', { name: 'Save' }))
            .toBeInTheDocument()
        expect(toast.success).not.toHaveBeenCalled()
    })

    it('lets an administrator add a date range and save those entries on behalf of the member', async () => {
        const user = userEvent.setup()
        mockSave.mockResolvedValue(timesheet([
            entry({
                hoursWorked: '8.00',
                id: 'new-entry-1',
                remarks: null,
                workDate: '2026-09-08',
            }),
            entry({
                hoursWorked: '8.00',
                id: 'new-entry-2',
                remarks: null,
                workDate: '2026-09-09',
            }),
        ]))
        renderView([])

        await user.click(screen.getByRole('button', { name: 'Add entries' }))
        await user.clear(screen.getByLabelText('From Date'))
        await user.type(screen.getByLabelText('From Date'), '2026-09-08')
        await user.clear(screen.getByLabelText('To Date'))
        await user.type(screen.getByLabelText('To Date'), '2026-09-09')
        await user.click(screen.getByRole('button', { name: 'Confirm' }))

        const mondayHours = await screen.findByLabelText('Hours worked on 08-09-2026')
        const tuesdayHours = await screen.findByLabelText('Hours worked on 09-09-2026')
        await user.type(mondayHours, '8')
        await user.type(tuesdayHours, '8')
        await user.click(screen.getByRole('button', { name: 'Save' }))

        await waitFor(() => {
            expect(mockSave)
                .toHaveBeenCalledWith('eng-1', 'asg-1', {
                    entries: [
                        { hoursWorked: '8', remarks: undefined, workDate: '2026-09-08' },
                        { hoursWorked: '8', remarks: undefined, workDate: '2026-09-09' },
                    ],
                    overrideReason: undefined,
                })
        })
    })

    it('switches to Pending Approval when entries are added from the Approved view', async () => {
        const user = userEvent.setup()
        const approved = entry({ id: 'approved-1', status: TimesheetEntryStatus.APPROVED })
        const submitted = entry({
            id: 'submitted-1',
            status: TimesheetEntryStatus.SUBMITTED,
            workDate: '2026-09-08',
        })
        mockGetTimesheet.mockImplementation(async (engagementId, assignmentId, filters) => (
            timesheet(filters?.status === TimesheetEntryStatus.APPROVED
                ? [approved]
                : [approved, submitted])
        ))
        // Feeds reloads back in the way the page does, so the view sees what each filter loads.
        const StatefulView: React.FC = () => {
            const [view, setView] = React.useState<TimesheetView>(timesheet([approved]))

            return (
                <AdminTimesheetView
                    initialStatus={TimesheetEntryStatus.APPROVED}
                    onTimesheetChange={setView}
                    timesheet={view}
                />
            )
        }

        render(<StatefulView />)
        await screen.findByLabelText('Hours worked on 07-09-2026')

        await user.click(screen.getByRole('button', { name: 'Add entries' }))
        const dialog = screen.getByRole('dialog')
        expect(within(dialog)
            .getByText('New entries are added in the Pending Approval view.'))
            .toBeInTheDocument()
        await user.clear(within(dialog)
            .getByLabelText('From Date'))
        await user.type(within(dialog)
            .getByLabelText('From Date'), '2026-09-08')
        await user.clear(within(dialog)
            .getByLabelText('To Date'))
        await user.type(within(dialog)
            .getByLabelText('To Date'), '2026-09-09')
        await user.click(within(dialog)
            .getByRole('button', { name: 'Confirm' }))

        expect(await screen.findByLabelText('Hours worked on 09-09-2026'))
            .toBeInTheDocument()
        expect(screen.getByLabelText('Status'))
            .toHaveValue(TimesheetEntryStatus.SUBMITTED)
        // The submitted entry loaded with the Pending Approval view is kept, not duplicated.
        expect(screen.getAllByLabelText('Hours worked on 08-09-2026'))
            .toHaveLength(1)
        expect(screen.queryByLabelText('Hours worked on 07-09-2026')).not.toBeInTheDocument()
        expect(screen.getByLabelText('Select 09-09-2026'))
            .toBeChecked()
    })

    it('deletes a member\'s draft once the administrator confirms', async () => {
        const user = userEvent.setup()
        mockDelete.mockResolvedValue(timesheet([]))
        const { onTimesheetChange }: { onTimesheetChange: jest.Mock } = renderView([entry()])

        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Delete (1)' }))

        const dialog = screen.getByRole('alertdialog')
        expect(within(dialog)
            .getByText('The member\'s draft entry will be permanently deleted.'))
            .toBeInTheDocument()
        await user.click(within(dialog)
            .getByRole('button', { name: 'Continue' }))

        await waitFor(() => {
            expect(mockDelete)
                .toHaveBeenCalledWith('eng-1', 'asg-1', { entryIds: ['entry-1'] })
        })
        expect(onTimesheetChange)
            .toHaveBeenCalledWith(timesheet([]))
    })

    it('drops rows added but never saved without calling the API', async () => {
        const user = userEvent.setup()
        renderView([])

        await user.click(screen.getByRole('button', { name: 'Add entries' }))
        await user.clear(screen.getByLabelText('From Date'))
        await user.type(screen.getByLabelText('From Date'), '2026-09-08')
        await user.clear(screen.getByLabelText('To Date'))
        await user.type(screen.getByLabelText('To Date'), '2026-09-08')
        await user.click(screen.getByRole('button', { name: 'Confirm' }))
        await screen.findByLabelText('Hours worked on 08-09-2026')

        await user.click(screen.getByRole('button', { name: 'Delete (1)' }))

        expect(screen.queryByLabelText('Hours worked on 08-09-2026')).not.toBeInTheDocument()
        expect(mockDelete).not.toHaveBeenCalled()
    })

    it('does not offer delete for a submitted or paid entry', async () => {
        const user = userEvent.setup()
        renderView([
            entry({ id: 'submitted', status: TimesheetEntryStatus.SUBMITTED }),
            entry({ id: 'paid', isPaid: true, workDate: '2026-09-08' }),
        ])

        await user.click(screen.getByLabelText('Select 07-09-2026'))
        expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument()

        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByLabelText('Select 08-09-2026'))
        expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument()
    })

    it('keeps an approved row editable so a correction can be typed', async () => {
        const user = userEvent.setup()
        renderView([entry({ status: TimesheetEntryStatus.APPROVED })])

        await switchToApprovedStatus(user)

        expect(screen.getByLabelText('Hours worked on 07-09-2026'))
            .toBeEnabled()
        expect(screen.getByLabelText('Select 07-09-2026'))
            .toBeEnabled()
    })

    it('requires a reason before correcting an approved entry', async () => {
        const user = userEvent.setup()
        mockSave.mockResolvedValue(timesheet([entry({ status: TimesheetEntryStatus.APPROVED })]))
        renderView([entry({ status: TimesheetEntryStatus.APPROVED })])
        await switchToApprovedStatus(user)

        await user.type(screen.getByLabelText('Remarks for 07-09-2026'), ' correction')
        await user.click(screen.getByLabelText('Select 07-09-2026'))

        await user.click(screen.getByRole('button', { name: 'Save' }))

        const dialog = screen.getByRole('dialog')
        expect(within(dialog)
            .getByText('Correct timesheet entries'))
            .toBeInTheDocument()
        expect(within(dialog)
            .getByRole('button', { name: 'Save correction' }))
            .toBeDisabled()
        expect(mockSave).not.toHaveBeenCalled()

        await user.type(within(dialog)
            .getByLabelText('Override reason'), 'Payroll correction')
        await user.click(within(dialog)
            .getByRole('button', { name: 'Save correction' }))

        await waitFor(() => {
            expect(mockSave)
                .toHaveBeenCalledWith('eng-1', 'asg-1', expect.objectContaining({
                    overrideReason: 'Payroll correction',
                }))
        })
    })

    it('requires remarks before submitting on the member’s behalf', async () => {
        const user = userEvent.setup()
        renderView([entry({ id: 'e1', remarks: null })])

        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Submit on behalf (1)' }))

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(screen.getByText('Remarks are required before submitting.'))
            .toBeInTheDocument()
        expect(mockSubmit).not.toHaveBeenCalled()
    })

    it('requires a reason before submitting on the member’s behalf', async () => {
        const user = userEvent.setup()
        mockSubmit.mockResolvedValue(timesheet([entry({ status: TimesheetEntryStatus.SUBMITTED })]))
        renderView([entry({ id: 'e1' })])

        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Submit on behalf (1)' }))

        const dialog = screen.getByRole('dialog')
        expect(within(dialog)
            .getByText('Submit on the member’s behalf'))
            .toBeInTheDocument()
        expect(mockSubmit).not.toHaveBeenCalled()

        await user.type(within(dialog)
            .getByLabelText('Override reason'), 'Portal outage')
        await user.click(within(dialog)
            .getByRole('button', { name: 'Submit on behalf' }))

        await waitFor(() => {
            expect(mockSubmit)
                .toHaveBeenCalledWith('eng-1', 'asg-1', {
                    entryIds: ['e1'],
                    overrideReason: 'Portal outage',
                })
        })
    })

    it('requires a reason before reopening an approved entry', async () => {
        const user = userEvent.setup()
        mockReopen.mockResolvedValue(timesheet([entry({ status: TimesheetEntryStatus.DRAFT })]))
        renderView([entry({ id: 'e1', status: TimesheetEntryStatus.APPROVED })])
        await switchToApprovedStatus(user)

        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Reopen (1)' }))

        const dialog = screen.getByRole('dialog')
        expect(within(dialog)
            .getByText('Reopen approved entries'))
            .toBeInTheDocument()
        expect(mockReopen).not.toHaveBeenCalled()

        await user.type(within(dialog)
            .getByLabelText('Override reason'), 'Wrong hours reported')
        await user.click(within(dialog)
            .getByRole('button', { name: 'Reopen' }))

        await waitFor(() => {
            expect(mockReopen)
                .toHaveBeenCalledWith('eng-1', 'asg-1', {
                    entryIds: ['e1'],
                    overrideReason: 'Wrong hours reported',
                })
        })
    })

    it('requires a reason before reverting submitted entries to draft', async () => {
        const user = userEvent.setup()
        const reverted = timesheet([
            entry({ id: 'e1', status: TimesheetEntryStatus.DRAFT }),
            entry({ id: 'e2', status: TimesheetEntryStatus.DRAFT, workDate: '2026-09-08' }),
        ])
        mockRevert.mockResolvedValue(reverted)
        const { onTimesheetChange }: { onTimesheetChange: jest.Mock } = renderView([
            entry({ id: 'e1', status: TimesheetEntryStatus.SUBMITTED }),
            entry({
                hoursWorked: '4.00',
                id: 'e2',
                status: TimesheetEntryStatus.SUBMITTED,
                workDate: '2026-09-08',
            }),
        ])

        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByLabelText('Select 08-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Revert to Draft (2)' }))

        const dialog = screen.getByRole('dialog')
        expect(within(dialog)
            .getByText('Revert to Draft'))
            .toBeInTheDocument()
        expect(within(dialog)
            .getByText(/You are about to revert below timesheet entries to Draft status\./))
            .toBeInTheDocument()
        expect(within(dialog)
            .getByText('Total Hours: 12.5'))
            .toBeInTheDocument()
        expect(within(dialog)
            .getByText('Number of Entries: 2'))
            .toBeInTheDocument()
        expect(within(dialog)
            .getByRole('button', { name: 'Confirm' }))
            .toBeDisabled()

        await user.type(within(dialog)
            .getByLabelText('Reason'), 'Submitted for the wrong week')
        await user.click(within(dialog)
            .getByRole('button', { name: 'Confirm' }))

        await waitFor(() => {
            expect(mockRevert)
                .toHaveBeenCalledWith('eng-1', 'asg-1', {
                    entryIds: ['e1', 'e2'],
                    reason: 'Submitted for the wrong week',
                })
        })
        expect(onTimesheetChange)
            .toHaveBeenCalledWith(reverted)
    })

    it('offers revert to draft only when every selected row is submitted', async () => {
        const user = userEvent.setup()
        renderView([
            entry({ id: 'e1', status: TimesheetEntryStatus.SUBMITTED }),
            entry({ id: 'e2', status: TimesheetEntryStatus.DRAFT, workDate: '2026-09-08' }),
        ])

        await user.click(screen.getByLabelText('Select 07-09-2026'))
        expect(screen.getByRole('button', { name: 'Revert to Draft (1)' }))
            .toBeEnabled()

        await user.click(screen.getByLabelText('Select 08-09-2026'))
        expect(screen.queryByRole('button', { name: /^Revert to Draft/ }))
            .not.toBeInTheDocument()
    })

    it('requires both a comment and a reason to approve on a manager’s behalf', async () => {
        const user = userEvent.setup()
        mockApprove.mockResolvedValue({ approved: ['e1'], skipped: [] })
        renderView([entry({ id: 'e1', status: TimesheetEntryStatus.SUBMITTED })])

        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Approve on behalf (1)' }))

        const dialog = screen.getByRole('dialog')
        await user.type(within(dialog)
            .getByLabelText('Approval comment'), 'Approved for week 37')
        // The comment alone is not enough: acting for a manager needs a recorded reason too.
        expect(within(dialog)
            .getByRole('button', { name: 'Approve' }))
            .toBeDisabled()

        await user.type(
            within(dialog)
                .getByLabelText(/Override reason/),
            'Manager on leave',
        )
        await user.click(within(dialog)
            .getByRole('button', { name: 'Approve' }))

        await waitFor(() => {
            expect(mockApprove)
                .toHaveBeenCalledWith('eng-1', 'asg-1', {
                    approvalComment: 'Approved for week 37',
                    entryIds: ['e1'],
                    overrideReason: 'Manager on leave',
                })
        })
    })

    it('saves pending edits before submitting on behalf', async () => {
        const user = userEvent.setup()
        mockSave.mockResolvedValue(timesheet([
            entry({
                hoursWorked: '8.00',
                id: 'new-entry',
                remarks: null,
                status: TimesheetEntryStatus.DRAFT,
                workDate: '2026-09-08',
            }),
        ]))
        mockSubmit.mockResolvedValue(timesheet([
            entry({
                id: 'new-entry',
                status: TimesheetEntryStatus.SUBMITTED,
                workDate: '2026-09-08',
            }),
        ]))
        renderView([
            entry({
                id: 'draft-entry',
                status: TimesheetEntryStatus.DRAFT,
                workDate: '2026-09-08',
            }),
        ])

        const hoursInput = await screen.findByLabelText('Hours worked on 08-09-2026')
        await user.clear(hoursInput)
        await user.type(hoursInput, '8')
        await user.click(screen.getByLabelText('Select 08-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Submit on behalf (1)' }))

        const dialog = screen.getByRole('dialog')
        await user.type(within(dialog)
            .getByLabelText('Override reason'), 'Portal outage')
        await user.click(within(dialog)
            .getByRole('button', { name: 'Submit on behalf' }))

        await waitFor(() => {
            expect(mockSave)
                .toHaveBeenCalledTimes(1)
            expect(mockSubmit)
                .toHaveBeenCalledWith('eng-1', 'asg-1', {
                    entryIds: ['new-entry'],
                    overrideReason: 'Portal outage',
                })
        })
    })

    it('saves pending edits before approving on behalf', async () => {
        const user = userEvent.setup()
        mockSave.mockResolvedValue(timesheet([
            entry({
                id: 'e1',
                remarks: 'Clarified work notes',
                status: TimesheetEntryStatus.SUBMITTED,
            }),
        ]))
        mockApprove.mockResolvedValue({ approved: ['e1'], skipped: [] })
        renderView([entry({ id: 'e1', status: TimesheetEntryStatus.SUBMITTED })])

        await user.type(screen.getByLabelText('Remarks for 07-09-2026'), ' updated')
        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Approve on behalf (1)' }))

        const dialog = screen.getByRole('dialog')
        await user.type(within(dialog)
            .getByLabelText('Approval comment'), 'Approved for week 37')
        await user.type(within(dialog)
            .getByLabelText(/Override reason/), 'Manager on leave')
        await user.click(within(dialog)
            .getByRole('button', { name: 'Approve' }))

        await waitFor(() => {
            expect(mockSave)
                .toHaveBeenCalledTimes(1)
            expect(mockApprove)
                .toHaveBeenCalledWith('eng-1', 'asg-1', {
                    approvalComment: 'Approved for week 37',
                    entryIds: ['e1'],
                    overrideReason: 'Manager on leave',
                })
        })
        // The correction is saved with the same reason, so its audit record explains it.
        expect(mockSave.mock.calls[0][2])
            .toEqual(expect.objectContaining({ overrideReason: 'Manager on leave' }))
    })

    it('sends only the selected rows when approving, leaving other edits unsent', async () => {
        const user = userEvent.setup()
        const submitted = [
            entry({ id: 'e1', status: TimesheetEntryStatus.SUBMITTED }),
            entry({ id: 'e2', status: TimesheetEntryStatus.SUBMITTED, workDate: '2026-09-08' }),
        ]
        mockSave.mockResolvedValue(timesheet(submitted))
        mockApprove.mockResolvedValue({ approved: ['e1'], skipped: [] })
        renderView(submitted)

        // Both rows are edited, but only the first is selected.
        await user.type(screen.getByLabelText('Remarks for 07-09-2026'), ' updated')
        await user.type(screen.getByLabelText('Remarks for 08-09-2026'), ' not this one')
        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Approve on behalf (1)' }))
        // The unselected edit is about to be dropped; accept that.
        await user.click(within(await screen.findByRole('alertdialog'))
            .getByRole('button', { name: 'Continue' }))

        const dialog = await screen.findByRole('dialog')
        await user.type(within(dialog)
            .getByLabelText('Approval comment'), 'Approved for week 37')
        await user.type(within(dialog)
            .getByLabelText(/Override reason/), 'Manager on leave')
        await user.click(within(dialog)
            .getByRole('button', { name: 'Approve' }))

        await waitFor(() => {
            expect(mockApprove)
                .toHaveBeenCalledWith('eng-1', 'asg-1', expect.objectContaining({ entryIds: ['e1'] }))
        })
        expect(mockSave)
            .toHaveBeenCalledTimes(1)
        expect(mockSave.mock.calls[0][2].entries)
            .toEqual([
                { hoursWorked: '8.50', remarks: 'Sprint planning updated', workDate: '2026-09-07' },
            ])
    })

    it('warns before an action when unselected rows have unsaved edits, and stops on cancel', async () => {
        const user = userEvent.setup()
        renderView([
            entry({ id: 'e1', status: TimesheetEntryStatus.SUBMITTED }),
            entry({ id: 'e2', status: TimesheetEntryStatus.SUBMITTED, workDate: '2026-09-08' }),
        ])

        await user.type(screen.getByLabelText('Remarks for 08-09-2026'), ' not this one')
        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Approve on behalf (1)' }))

        const warning = await screen.findByRole('alertdialog')
        expect(within(warning)
            .getByText(/1 row that is not selected has unsaved edits/))
            .toBeInTheDocument()

        await user.click(within(warning)
            .getByRole('button', { name: 'Cancel' }))

        expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
        // Cancelling leaves the approval dialog closed and nothing sent.
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(mockApprove).not.toHaveBeenCalled()
    })

    it('goes on with the action once the warning is accepted', async () => {
        const user = userEvent.setup()
        renderView([
            entry({ id: 'e1', status: TimesheetEntryStatus.SUBMITTED }),
            entry({ id: 'e2', status: TimesheetEntryStatus.SUBMITTED, workDate: '2026-09-08' }),
        ])

        await user.type(screen.getByLabelText('Remarks for 08-09-2026'), ' not this one')
        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Approve on behalf (1)' }))
        await user.click(within(await screen.findByRole('alertdialog'))
            .getByRole('button', { name: 'Continue' }))

        expect(await screen.findByRole('dialog'))
            .toBeInTheDocument()
        expect(screen.getByLabelText('Approval comment'))
            .toBeInTheDocument()
    })

    it('does not warn when every edited row is selected', async () => {
        const user = userEvent.setup()
        renderView([
            entry({ id: 'e1', status: TimesheetEntryStatus.SUBMITTED }),
            entry({ id: 'e2', status: TimesheetEntryStatus.SUBMITTED, workDate: '2026-09-08' }),
        ])

        await user.type(screen.getByLabelText('Remarks for 07-09-2026'), ' updated')
        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Approve on behalf (1)' }))

        expect(await screen.findByRole('dialog'))
            .toBeInTheDocument()
        expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    it('does not save anything before approving when the selected rows are unedited', async () => {
        const user = userEvent.setup()
        const submitted = [
            entry({ id: 'e1', status: TimesheetEntryStatus.SUBMITTED }),
            entry({ id: 'e2', status: TimesheetEntryStatus.SUBMITTED, workDate: '2026-09-08' }),
        ]
        mockApprove.mockResolvedValue({ approved: ['e1'], skipped: [] })
        renderView(submitted)

        await user.type(screen.getByLabelText('Remarks for 08-09-2026'), ' not this one')
        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Approve on behalf (1)' }))
        // The unselected edit is about to be dropped; accept that.
        await user.click(within(await screen.findByRole('alertdialog'))
            .getByRole('button', { name: 'Continue' }))

        const dialog = await screen.findByRole('dialog')
        await user.type(within(dialog)
            .getByLabelText('Approval comment'), 'Approved for week 37')
        await user.type(within(dialog)
            .getByLabelText(/Override reason/), 'Manager on leave')
        await user.click(within(dialog)
            .getByRole('button', { name: 'Approve' }))

        await waitFor(() => {
            expect(mockApprove)
                .toHaveBeenCalledWith('eng-1', 'asg-1', expect.objectContaining({ entryIds: ['e1'] }))
        })
        expect(mockSave).not.toHaveBeenCalled()
    })

    it('puts the totals above the actions, with the main action on the right', async () => {
        const user = userEvent.setup()
        renderView([entry({ id: 'e1' })])

        await user.type(screen.getByLabelText('Remarks for 07-09-2026'), ' updated')
        await user.click(screen.getByLabelText('Select 07-09-2026'))

        const totals = screen.getByText(/Total Selected Days/)
        const actionLabels = screen.getAllByRole('button')
            .filter(button => ['Audit history', 'Save', 'Submit on behalf (1)'].includes(
                button.textContent ?? '',
            ))
        expect(actionLabels.map(button => button.textContent))
            .toEqual(['Audit history', 'Save', 'Submit on behalf (1)'])
        // The totals come first in the document, so they render above the button row.
        const inDocumentOrder = [totals, ...actionLabels]
        expect(Array.from(document.body.querySelectorAll('*'))
            .filter(element => inDocumentOrder.includes(element as HTMLElement)))
            .toEqual(inDocumentOrder)
    })

    it('offers reopen only for approved rows and submit only for drafts', async () => {
        const user = userEvent.setup()
        renderView([entry({ id: 'e1', status: TimesheetEntryStatus.SUBMITTED })])

        await user.click(screen.getByLabelText('Select 07-09-2026'))

        expect(screen.queryByRole('button', { name: /^Reopen/ }))
            .not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /^Submit on behalf/ }))
            .not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Approve on behalf (1)' }))
            .toBeEnabled()
    })

    it('opens the audit history for a single selected row', async () => {
        const user = userEvent.setup()
        renderView([entry({ id: 'e1' })])

        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Audit history' }))
        await waitFor(() => {
            expect(screen.getByRole('dialog'))
                .toBeInTheDocument()
        })

        expect(screen.getByRole('dialog'))
            .toHaveTextContent('Audit history - 07-09-2026')
    })

    it('badges a reopened row', () => {
        renderView([entry({ reopenedAt: '2026-09-14T00:00:00.000Z' })])

        expect(screen.getByText('Reopened'))
            .toBeInTheDocument()
    })

    it('surfaces the API message when an override fails', async () => {
        const user = userEvent.setup()
        mockReopen.mockRejectedValue({
            response: { data: { message: 'Only approved timesheet entries can be reopened.' } },
        })
        renderView([entry({ id: 'e1', status: TimesheetEntryStatus.APPROVED })])
        await switchToApprovedStatus(user)

        await user.click(screen.getByLabelText('Select 07-09-2026'))
        await user.click(screen.getByRole('button', { name: 'Reopen (1)' }))
        await user.type(
            within(screen.getByRole('dialog'))
                .getByLabelText('Override reason'),
            'Wrong hours',
        )
        await user.click(within(screen.getByRole('dialog'))
            .getByRole('button', { name: 'Reopen' }))

        expect(await screen.findByRole('alert'))
            .toHaveTextContent('Only approved timesheet entries can be reopened.')
    })
})
