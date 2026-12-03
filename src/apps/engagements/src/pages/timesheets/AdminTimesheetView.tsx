import { ChangeEvent, FC, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import classNames from 'classnames'

import {
    BaseModal,
    Button,
    InputDatePicker,
    InputSelect,
    useConfirmationModal,
} from '~/libs/ui'

import type { TimesheetAssignment, TimesheetView } from '../../lib/models'
import { TimesheetEntryStatus } from '../../lib/models'
import {
    approveTimesheetEntries,
    deleteTimesheetEntries,
    getTimesheet,
    reopenTimesheetEntries,
    revertTimesheetEntriesToDraft,
    saveTimesheetEntries,
    submitTimesheetEntries,
} from '../../lib/services'
import type { TimesheetFieldErrors, TimesheetReviewStatus, TimesheetRow } from '../../lib/utils'
import {
    buildRowsFromEntries,
    clearTimesheetFieldErrors,
    findMissingRemarksErrors,
    formatDisplayDate,
    formatHoursLabel,
    generateWorkDates,
    getDayLabel,
    hasEnteredHours,
    hasFutureWorkDate,
    hasRowValidationError,
    isRowDeletable,
    isRowReturned,
    sumSelectedTotals,
    TIMESHEET_FUTURE_WORK_PERIOD_MESSAGE,
    toWorkDateString,
    validateDateRange,
    validateEntryRange,
} from '../../lib/utils'
import { TimesheetApproveModal } from '../../components/timesheet-approve-modal'
import { TimesheetAuditModal } from '../../components/timesheet-audit-modal'
import { TimesheetGrid } from '../../components/timesheet-grid'
import { TimesheetReasonModal } from '../../components/timesheet-reason-modal'

import styles from './TimesheetsPage.module.scss'

interface AdminTimesheetViewProps {
    timesheet: TimesheetView
    onTimesheetChange: (timesheet: TimesheetView) => void
    /** Status filter to open on - the one the landing list was showing. Defaults to Pending Approval. */
    initialStatus?: TimesheetReviewStatus
}

/** Which override the reason dialog is collecting a reason for. */
type PendingOverride = 'correct' | 'reopen' | 'revert' | 'submit'
/**
 * Entries returned for corrections are drafts with a `returnedAt`, not a status of their own, so this
 * filter value exists only in the view: it shows the returned drafts out of the Pending Approval load.
 */
const RETURNED_FILTER = 'RETURNED'

type StatusFilter = TimesheetReviewStatus | typeof RETURNED_FILTER

interface OverrideCopy {
    confirmLabel: string
    description: string
    /** Label of the reason field; the modal's `Override reason` when unset. */
    reasonLabel?: string
    /** Whether the modal lists the selected hours and entry count. */
    showTotals?: boolean
    title: string
}

const OVERRIDE_COPY: Record<PendingOverride, OverrideCopy> = {
    correct: {
        confirmLabel: 'Save correction',
        description:
            'You are correcting timesheet entries on the member’s behalf. '
            + 'The previous values and statuses are preserved in the audit trail.',
        title: 'Correct timesheet entries',
    },
    reopen: {
        confirmLabel: 'Reopen',
        description:
            'You are reopening approved entries, which overrides a manager’s approval. '
            + 'They return to draft and must be resubmitted and approved again.',
        title: 'Reopen approved entries',
    },
    revert: {
        confirmLabel: 'Confirm',
        description:
            'You are about to revert below timesheet entries to Draft status. '
            + 'Please enter the reason and confirm the action.',
        reasonLabel: 'Reason',
        showTotals: true,
        title: 'Revert to Draft',
    },
    submit: {
        confirmLabel: 'Submit on behalf',
        description:
            'You are submitting these entries on the member’s behalf, '
            + 'which sends them to the engagement managers for approval.',
        title: 'Submit on the member’s behalf',
    },
}

/**
 * Administrators may act on any row, approved included: reopening and correcting approved entries is
 * exactly what this view is for.
 */
const selectAnyRow = (): boolean => true

const extractErrorMessage = (error: unknown, fallback: string): string => {
    const typedError = error as {
        message?: string
        response?: { data?: { message?: string } }
    }

    return typedError?.response?.data?.message || typedError?.message || fallback
}

const sortRowsByWorkDate = (rows: TimesheetRow[]): TimesheetRow[] => (
    [...rows].sort((left, right) => left.workDate.localeCompare(right.workDate))
)

const normalizeRemarks = (remarks: string | null | undefined): string => (
    remarks?.trim() || ''
)

const STATUS_FILTER_OPTIONS = [
    {
        label: 'Pending Approval',
        value: TimesheetEntryStatus.SUBMITTED,
    },
    {
        label: 'Approved',
        value: TimesheetEntryStatus.APPROVED,
    },
    {
        label: 'Returned for Corrections',
        value: RETURNED_FILTER,
    },
]

const getDefaultRange = (): { fromDate: string, toDate: string } => {
    const today = new Date()
    const monday = new Date(today)
    const offsetToMonday = (today.getDay() + 6) % 7
    monday.setDate(today.getDate() - offsetToMonday)
    const friday = new Date(monday)
    friday.setDate(monday.getDate() + 4)

    return {
        fromDate: toWorkDateString(monday),
        toDate: toWorkDateString(friday),
    }
}

const toPickerDate = (value: string): Date | undefined => {
    if (!value) {
        return undefined
    }

    const [year, month, day] = value.split('-')
        .map(Number)

    return new Date(year, month - 1, day)
}

interface DateRange {
    fromDate: string
    toDate: string
}

/** Adds an empty draft row for every work date in the range that has no row yet. */
const addRangeRows = (
    rows: TimesheetRow[],
    range: DateRange,
    assignment: TimesheetAssignment,
): { missingDates: string[], rows: TimesheetRow[] } => {
    const existingDates = new Set(rows.map(row => row.workDate))
    const missingDates = generateWorkDates(range.fromDate, range.toDate)
        .filter(workDate => !existingDates.has(workDate))

    return {
        missingDates,
        rows: sortRowsByWorkDate([
            ...rows,
            ...missingDates.map(workDate => ({
                dayLabel: getDayLabel(workDate),
                displayDate: formatDisplayDate(workDate),
                hoursWorked: '',
                isPaid: false,
                outsideAssignmentWindow: Boolean(
                    (assignment.startDate && workDate < assignment.startDate)
                    || (assignment.endDate && workDate > assignment.endDate),
                ),
                remarks: '',
                status: TimesheetEntryStatus.DRAFT,
                workDate,
            })),
        ]),
    }
}

const ALL_DATES_EXIST_ERROR = 'All dates in this range already exist in this timesheet.'

/**
 * The administrator's view: everything a member or manager can do, on anyone's timesheet, plus reopen
 * and correct.
 *
 * Every action that overrides someone else's work collects a reason first, because the API requires
 * one and because an override with no recorded reason is exactly what the audit trail exists to
 * prevent. Actions taken for someone else are labelled as such.
 */
const AdminTimesheetView: FC<AdminTimesheetViewProps> = (props: AdminTimesheetViewProps) => {
    const defaultRange = useMemo(getDefaultRange, [])
    const [rows, setRows] = useState<TimesheetRow[]>([])
    const [selectedDates, setSelectedDates] = useState<string[]>([])
    const [statusFilter, setStatusFilter] = useState<StatusFilter>(
        props.initialStatus ?? TimesheetEntryStatus.SUBMITTED,
    )
    const [filterFromDate, setFilterFromDate] = useState<string>('')
    const [filterToDate, setFilterToDate] = useState<string>('')
    const [fromDate, setFromDate] = useState<string>(defaultRange.fromDate)
    const [toDate, setToDate] = useState<string>(defaultRange.toDate)
    const [pendingOverride, setPendingOverride] = useState<PendingOverride | undefined>()
    const [isApproveOpen, setIsApproveOpen] = useState<boolean>(false)
    const [isAddEntriesOpen, setIsAddEntriesOpen] = useState<boolean>(false)
    const [auditEntry, setAuditEntry] = useState<TimesheetRow | undefined>()
    const [isWorking, setIsWorking] = useState<boolean>(false)
    const [actionError, setActionError] = useState<string | undefined>()
    const [fieldErrors, setFieldErrors] = useState<TimesheetFieldErrors>({})
    const [partialResult, setPartialResult] = useState<string | undefined>()

    // A range confirmed on the Approved view, added once the Pending Approval entries have loaded.
    const queuedAddRange = useRef<DateRange | undefined>()

    const isApprovedView = statusFilter === TimesheetEntryStatus.APPROVED
    const isReturnedView = statusFilter === RETURNED_FILTER

    useEffect(() => {
        const loadedRows = buildRowsFromEntries(props.timesheet.entries)
        const range = queuedAddRange.current

        if (!range) {
            setRows(loadedRows)
            setSelectedDates([])
            return
        }

        queuedAddRange.current = undefined
        const added = addRangeRows(loadedRows, range, props.timesheet.assignment)
        setRows(added.rows)
        setSelectedDates(added.missingDates)
        if (!added.missingDates.length) {
            setActionError(ALL_DATES_EXIST_ERROR)
        }
        // Rebuild only when the loaded entries change; the assignment comes with them.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [props.timesheet.entries])

    const rangeError = isApprovedView ? validateDateRange(filterFromDate, filterToDate) : undefined
    const filteredRows = useMemo(
        () => rows.filter(row => (isApprovedView
            ? row.status === TimesheetEntryStatus.APPROVED
            : isReturnedView
                ? isRowReturned(row)
                // Returned entries have their own filter, so Pending Approval leaves them out.
                : row.status !== TimesheetEntryStatus.APPROVED && !isRowReturned(row))),
        [isApprovedView, isReturnedView, rows],
    )
    const selectedRows = useMemo(
        () => filteredRows.filter(row => selectedDates.includes(row.workDate)),
        [filteredRows, selectedDates],
    )
    const totals = useMemo(() => sumSelectedTotals(selectedRows), [selectedRows])
    const invalidRows = useMemo(
        () => rows.filter(row => hasRowValidationError(
            row,
            props.timesheet.assignment.standardHoursPerDay,
        )),
        [props.timesheet.assignment.standardHoursPerDay, rows],
    )
    const addRangeError = useMemo(
        () => validateEntryRange(fromDate, toDate),
        [fromDate, toDate],
    )

    const selectedIds = useMemo(
        () => selectedRows
            .map(row => row.id)
            .filter((id): id is string => Boolean(id)),
        [selectedRows],
    )
    const selectedStatuses = useMemo(
        () => new Set(selectedRows.map(row => row.status)),
        [selectedRows],
    )
    const isRowChanged = useMemo(() => {
        const savedByDate = new Map(
            props.timesheet.entries.map(entry => [entry.workDate, entry]),
        )

        return (row: TimesheetRow): boolean => {
            const saved = savedByDate.get(row.workDate)
            if (!saved) {
                return hasEnteredHours(row)
            }

            return row.hoursWorked.trim() !== saved.hoursWorked
                || normalizeRemarks(row.remarks) !== normalizeRemarks(saved.remarks)
        }
    }, [props.timesheet.entries])
    // Every action sends only the selected rows, so Save is only offered when one of them has an edit.
    const hasSelectedRowChanges = useMemo(
        () => selectedRows.some(isRowChanged),
        [isRowChanged, selectedRows],
    )
    // Edits outside the selection are not sent, and the grid reloads from the server after any
    // action - so they would be lost without a word.
    const unselectedChangedRowCount = useMemo(
        () => rows.filter(row => !selectedDates.includes(row.workDate) && isRowChanged(row)).length,
        [isRowChanged, rows, selectedDates],
    )
    const confirmation = useConfirmationModal()
    const confirmDiscardingUnselectedEdits = useCallback(async (): Promise<boolean> => {
        if (!unselectedChangedRowCount) {
            return true
        }

        const rowsLabel = unselectedChangedRowCount === 1
            ? '1 row that is not selected has'
            : `${unselectedChangedRowCount} rows that are not selected have`

        return confirmation.confirm({
            action: 'Continue',
            content: `${rowsLabel} unsaved edits. Only the selected rows are sent, so those edits `
                + 'will be discarded. Select them as well to keep them.',
            title: 'Discard unsaved edits?',
        })
    }, [confirmation, unselectedChangedRowCount])

    const reload = useCallback(async (): Promise<void> => {
        const loaded = await getTimesheet(
            props.timesheet.engagementId,
            props.timesheet.assignment.id,
            {
                fromDate: isApprovedView ? filterFromDate || undefined : undefined,
                status: isApprovedView ? TimesheetEntryStatus.APPROVED : undefined,
                toDate: isApprovedView ? filterToDate || undefined : undefined,
            },
        )
        props.onTimesheetChange(loaded)
    }, [filterFromDate, filterToDate, isApprovedView, props, statusFilter])

    useEffect(() => {
        if (rangeError) {
            return
        }

        setSelectedDates([])
        reload()
            .catch(error => {
                queuedAddRange.current = undefined
                setActionError(extractErrorMessage(error, 'Failed to load the timesheet.'))
            })
        // Reload only when filter state changes. Including reload would also refetch whenever
        // props.timesheet updates after a response.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filterFromDate, filterToDate, rangeError, statusFilter])

    const handleRowChange = useCallback((workDate: string, changes: Partial<TimesheetRow>) => {
        setRows(current => current.map(row => (
            row.workDate === workDate ? { ...row, ...changes } : row
        )))
        setActionError(undefined)
        setFieldErrors(current => clearTimesheetFieldErrors(current, workDate, Object.keys(changes)))
    }, [])

    const handleAddRange = useCallback((): boolean => {
        if (addRangeError) {
            setActionError(addRangeError)
            return false
        }

        // The Approved view loads and shows approved entries only, so new draft rows would be
        // hidden there and could collide with unapproved entries it never loaded; the Returned view
        // hides new drafts too. Switch to Pending Approval and add the rows once its entries are in.
        if (isApprovedView || isReturnedView) {
            queuedAddRange.current = { fromDate, toDate }
            setStatusFilter(TimesheetEntryStatus.SUBMITTED)
            setSelectedDates([])
            setPartialResult(undefined)
            setActionError(undefined)
            return true
        }

        const added = addRangeRows(rows, { fromDate, toDate }, props.timesheet.assignment)

        if (!added.missingDates.length) {
            setActionError(ALL_DATES_EXIST_ERROR)
            return false
        }

        setRows(added.rows)
        setSelectedDates(current => Array.from(new Set([...current, ...added.missingDates])))
        setActionError(undefined)
        return true
    }, [
        addRangeError,
        fromDate,
        isApprovedView,
        isReturnedView,
        props.timesheet.assignment,
        rows,
        toDate,
    ])

    /**
     * Saves the edited rows. An approved row being changed is an override, so the API needs a reason -
     * which is why the caller passes one through from the reason dialog.
     *
     * @returns Whether anything was sent. False means there was nothing to save and the reason is
     * already on screen, so the caller must not report a save.
     */
    const saveRows = useCallback(async (overrideReason?: string): Promise<boolean> => {
        if (!selectedDates.length) {
            setActionError('Select at least one entry before saving.')
            return false
        }

        const entries = rows
            .filter(row => selectedDates.includes(row.workDate))
            .filter(hasEnteredHours)
            .filter(row => !hasRowValidationError(
                row,
                props.timesheet.assignment.standardHoursPerDay,
            ))
            .map(row => ({
                hoursWorked: row.hoursWorked.trim(),
                remarks: row.remarks.trim() || undefined,
                workDate: row.workDate,
            }))

        if (!entries.length) {
            setActionError('Enter hours on at least one day before saving.')
            return false
        }

        const updated = await saveTimesheetEntries(
            props.timesheet.engagementId,
            props.timesheet.assignment.id,
            { entries, overrideReason },
        )

        props.onTimesheetChange(updated)
        return true
    }, [props, rows, selectedDates])

    /**
     * Saves outstanding edits ahead of an approve or submit. The API keeps an administrator's
     * correction to a submitted entry submitted, so the action that follows still finds it; the reason
     * is passed along so the correction is audited with it.
     */
    const savePendingRowsIfNeeded = useCallback(async (
        overrideReason?: string,
    ): Promise<TimesheetView> => {
        // Only what the admin selected is acted on, so only the selected rows' edits are saved;
        // edits on rows outside the selection are not sent with someone else's approval.
        const changedSelectedRows = selectedRows.filter(isRowChanged)

        if (!changedSelectedRows.length) {
            return props.timesheet
        }

        const entries = changedSelectedRows
            .filter(hasEnteredHours)
            .filter(row => !hasRowValidationError(
                row,
                props.timesheet.assignment.standardHoursPerDay,
            ))
            .map(row => ({
                hoursWorked: row.hoursWorked.trim(),
                remarks: row.remarks.trim() || undefined,
                workDate: row.workDate,
            }))

        const updated = await saveTimesheetEntries(
            props.timesheet.engagementId,
            props.timesheet.assignment.id,
            { entries, overrideReason },
        )

        props.onTimesheetChange(updated)
        return updated
    }, [isRowChanged, props, selectedRows])

    const runOverride = useCallback(async (overrideReason: string) => {
        setActionError(undefined)
        setIsWorking(true)

        try {
            if (pendingOverride === 'reopen') {
                const updated = await reopenTimesheetEntries(
                    props.timesheet.engagementId,
                    props.timesheet.assignment.id,
                    { entryIds: selectedIds, overrideReason },
                )
                props.onTimesheetChange(updated)
                toast.success('Entries reopened.')
            } else if (pendingOverride === 'revert') {
                const updated = await revertTimesheetEntriesToDraft(
                    props.timesheet.engagementId,
                    props.timesheet.assignment.id,
                    { entryIds: selectedIds, reason: overrideReason },
                )
                props.onTimesheetChange(updated)
                toast.success('Entries reverted to draft. The member has been notified.')
            } else if (pendingOverride === 'submit') {
                if (invalidRows.length) {
                    setActionError('Fix the highlighted fields before submitting.')
                    setPendingOverride(undefined)
                    return
                }

                const currentTimesheet = await savePendingRowsIfNeeded(overrideReason)
                const entryIds = currentTimesheet.entries
                    .filter(entry => selectedDates.includes(entry.workDate))
                    .filter(entry => entry.status === TimesheetEntryStatus.DRAFT)
                    .map(entry => entry.id)

                if (!entryIds.length) {
                    setActionError('The selected rows have nothing to submit.')
                    return
                }

                const updated = await submitTimesheetEntries(
                    props.timesheet.engagementId,
                    props.timesheet.assignment.id,
                    { entryIds, overrideReason },
                )
                props.onTimesheetChange(updated)
                toast.success('Entries submitted on the member’s behalf.')
            } else if (await saveRows(overrideReason)) {
                toast.success('Correction saved.')
            } else {
                // Nothing was saved and the reason is showing; keep the selection so it can be fixed.
                setPendingOverride(undefined)
                return
            }

            setPendingOverride(undefined)
            setSelectedDates([])
        } catch (error) {
            setActionError(extractErrorMessage(error, 'The override could not be applied.'))
            setPendingOverride(undefined)
        } finally {
            setIsWorking(false)
        }
    }, [
        invalidRows.length,
        pendingOverride,
        props,
        savePendingRowsIfNeeded,
        saveRows,
        selectedDates,
        selectedIds,
    ])

    const handleApprove = useCallback(async (
        approvalComment: string,
        overrideReason?: string,
    ) => {
        setActionError(undefined)
        setPartialResult(undefined)

        if (invalidRows.length) {
            setActionError('Fix the highlighted fields before approving.')
            setIsApproveOpen(false)
            return
        }

        setIsWorking(true)

        try {
            const currentTimesheet = await savePendingRowsIfNeeded(overrideReason)
            const entryIds = currentTimesheet.entries
                .filter(entry => selectedDates.includes(entry.workDate))
                .filter(entry => entry.status === TimesheetEntryStatus.SUBMITTED)
                .map(entry => entry.id)

            if (!entryIds.length) {
                setActionError('The selected rows have nothing to approve.')
                setIsApproveOpen(false)
                return
            }

            const result = await approveTimesheetEntries(
                props.timesheet.engagementId,
                props.timesheet.assignment.id,
                { approvalComment, entryIds, overrideReason },
            )

            setIsApproveOpen(false)
            setSelectedDates([])

            if (result.skipped.length) {
                setPartialResult(
                    `${result.approved.length} of ${entryIds.length} approved. `
                    + `${result.skipped.length} `
                    + `${result.skipped.length === 1 ? 'entry was' : 'entries were'} `
                    + 'no longer awaiting approval.',
                )
            } else {
                toast.success(
                    `Approved ${result.approved.length} `
                    + `${result.approved.length === 1 ? 'entry' : 'entries'}.`,
                )
            }

            await reload()
        } catch (error) {
            setActionError(extractErrorMessage(error, 'Failed to approve the selected entries.'))
            setIsApproveOpen(false)
        } finally {
            setIsWorking(false)
        }
    }, [invalidRows.length, props, reload, savePendingRowsIfNeeded, selectedDates])

    const handleSaveDrafts = useCallback(async () => {
        if (invalidRows.length) {
            setActionError('Fix the highlighted fields before saving.')
            return
        }

        if (!(await confirmDiscardingUnselectedEdits())) {
            return
        }

        // Touching an approved row is an override, so route it through the reason dialog instead.
        if (selectedStatuses.has(TimesheetEntryStatus.APPROVED)) {
            setPendingOverride('correct')
            return
        }

        setActionError(undefined)
        setIsWorking(true)

        try {
            if (await saveRows()) {
                toast.success('Timesheet saved.')
            }
        } catch (error) {
            setActionError(extractErrorMessage(error, 'Failed to save the timesheet.'))
        } finally {
            setIsWorking(false)
        }
    }, [confirmDiscardingUnselectedEdits, invalidRows.length, saveRows, selectedStatuses])

    const canApprove = selectedIds.length > 0
        && selectedRows.every(row => row.status === TimesheetEntryStatus.SUBMITTED)
    // Same selection as approving: a submitted entry can be approved, or sent back to the member.
    const canRevertToDraft = canApprove
    const canSubmitOnBehalf = selectedIds.length > 0
        && selectedRows.every(row => row.status === TimesheetEntryStatus.DRAFT)
    const canReopen = selectedIds.length > 0
        && selectedRows.every(row => row.status === TimesheetEntryStatus.APPROVED)
    // Rows added here but never saved are only dropped from the grid; saved drafts are deleted.
    const canDelete = selectedRows.length > 0
        && selectedRows.every(row => !row.id || isRowDeletable(row))

    const handleDelete = useCallback(async () => {
        if (!selectedIds.length) {
            setRows(current => current.filter(row => !selectedDates.includes(row.workDate)))
            setSelectedDates([])
            return
        }

        const entriesLabel = selectedIds.length === 1 ? 'entry' : `${selectedIds.length} entries`
        // The grid reloads after the delete, so edits outside the selection would be lost silently.
        const rowsLabel = unselectedChangedRowCount === 1
            ? '1 row that is not selected has'
            : `${unselectedChangedRowCount} rows that are not selected have`
        const discardNote = unselectedChangedRowCount
            ? ` ${rowsLabel} unsaved edits, which will be discarded.`
            : ''
        const confirmed = await confirmation.confirm({
            action: 'Delete',
            content: `The member's draft ${entriesLabel} will be permanently deleted.${discardNote}`,
            title: selectedIds.length === 1 ? 'Delete draft entry?' : 'Delete draft entries?',
        })

        if (!confirmed) {
            return
        }

        setActionError(undefined)
        setPartialResult(undefined)
        setIsWorking(true)

        try {
            const updated = await deleteTimesheetEntries(
                props.timesheet.engagementId,
                props.timesheet.assignment.id,
                { entryIds: selectedIds },
            )
            props.onTimesheetChange(updated)
            toast.success(
                `Deleted ${selectedIds.length} ${selectedIds.length === 1 ? 'entry' : 'entries'}.`,
            )
        } catch (error) {
            setActionError(extractErrorMessage(error, 'Failed to delete the selected entries.'))
        } finally {
            setIsWorking(false)
        }
    }, [confirmation, props, selectedDates, selectedIds, unselectedChangedRowCount])

    return (
        <div className={styles.view}>
            <section className={styles.rangeSection}>
                <InputSelect
                    classNameWrapper={classNames(styles.dateFilterWrapper, styles.selectFilter)}
                    dirty
                    label='Status'
                    name='timesheet-admin-status-filter'
                    onChange={function onStatusChange(event: ChangeEvent<HTMLInputElement>) {
                        setStatusFilter(event.target.value as StatusFilter)
                        setSelectedDates([])
                        setPartialResult(undefined)
                    }}
                    options={STATUS_FILTER_OPTIONS}
                    placeholder='Select status'
                    value={statusFilter}
                />

                {isApprovedView && (
                    <>
                        <InputDatePicker
                            className={styles.dateFilter}
                            classNameWrapper={styles.dateFilterWrapper}
                            date={toPickerDate(filterFromDate)}
                            disabled={false}
                            isClearable
                            label='From Date'
                            onChange={function onFilterFromDateChange(date: Date | null) {
                                setFilterFromDate(date ? toWorkDateString(date) : '')
                            }}
                        />
                        <InputDatePicker
                            className={styles.dateFilter}
                            classNameWrapper={styles.dateFilterWrapper}
                            date={toPickerDate(filterToDate)}
                            disabled={false}
                            isClearable
                            label='To Date'
                            onChange={function onFilterToDateChange(date: Date | null) {
                                setFilterToDate(date ? toWorkDateString(date) : '')
                            }}
                        />
                    </>
                )}

                <Button
                    className={styles.leftAuto}
                    disabled={isWorking}
                    label='Add entries'
                    onClick={function onOpenAddEntries() {
                        setActionError(undefined)
                        setIsAddEntriesOpen(true)
                    }}
                    primary
                />
            </section>

            {rangeError && <p className={styles.error} role='alert'>{rangeError}</p>}

            <TimesheetGrid
                fieldErrors={fieldErrors}
                canEditApproved
                emptyMessage='This assignee has no timesheet entries yet.'
                isRowSelectable={selectAnyRow}
                onRowChange={handleRowChange}
                onSelectionChange={setSelectedDates}
                rows={filteredRows}
                selectedDates={selectedDates}
                standardHoursPerDay={props.timesheet.assignment.standardHoursPerDay}
            />

            {actionError && <p className={styles.error} role='alert'>{actionError}</p>}
            {partialResult && (
                <p className={styles.partialResult} role='status'>{partialResult}</p>
            )}

            {selectedRows.length > 0 && (
                <section className={styles.summary}>
                    <span>
                        Total Selected Days:
                        {' '}
                        <strong>{totals.days}</strong>
                    </span>
                    <span>
                        Total Selected Hours:
                        {' '}
                        <strong>{formatHoursLabel(totals.hours)}</strong>
                    </span>
                </section>
            )}

            {/* Secondary actions first; the one primary action - only one of submit or approve ever
                applies to a selection - sits on the right. */}
            <section className={styles.actions}>
                {selectedRows.length === 1 && selectedRows[0].id && (
                    <Button
                        label='Audit history'
                        onClick={function onViewAudit() {
                            setAuditEntry(selectedRows[0])
                        }}
                        secondary
                    />
                )}
                {hasSelectedRowChanges && (
                    <Button
                        disabled={isWorking}
                        label='Save'
                        onClick={handleSaveDrafts}
                        secondary
                    />
                )}
                {canDelete && (
                    <Button
                        disabled={isWorking}
                        label={`Delete (${selectedRows.length})`}
                        onClick={handleDelete}
                        secondary
                    />
                )}
                {canReopen && (
                    <Button
                        disabled={isWorking}
                        label={`Reopen (${selectedIds.length})`}
                        onClick={async function onReopen() {
                            if (await confirmDiscardingUnselectedEdits()) {
                                setPendingOverride('reopen')
                            }
                        }}
                        secondary
                    />
                )}
                {canRevertToDraft && (
                    <Button
                        disabled={isWorking}
                        label={`Revert to Draft (${selectedIds.length})`}
                        onClick={async function onRevertToDraft() {
                            if (await confirmDiscardingUnselectedEdits()) {
                                setPendingOverride('revert')
                            }
                        }}
                        secondary
                    />
                )}
                {canSubmitOnBehalf && (
                    <Button
                        disabled={isWorking}
                        label={`Submit on behalf (${selectedIds.length})`}
                        onClick={async function onSubmitOnBehalf() {
                            if (hasFutureWorkDate(selectedRows)) {
                                setActionError(TIMESHEET_FUTURE_WORK_PERIOD_MESSAGE)
                                return
                            }

                            // Check remarks before asking for a reason; the API refuses the submit
                            // anyway, and this points at the rows to fix.
                            const missingRemarks = findMissingRemarksErrors(selectedRows)
                            if (Object.keys(missingRemarks).length) {
                                setFieldErrors(missingRemarks)
                                setActionError(
                                    'Enter remarks for the highlighted days before submitting.',
                                )
                                return
                            }

                            if (await confirmDiscardingUnselectedEdits()) {
                                setPendingOverride('submit')
                            }
                        }}
                        primary
                    />
                )}
                {canApprove && (
                    <Button
                        disabled={isWorking}
                        label={`Approve on behalf (${selectedIds.length})`}
                        onClick={async function onApproveOnBehalf() {
                            if (await confirmDiscardingUnselectedEdits()) {
                                setIsApproveOpen(true)
                            }
                        }}
                        primary
                    />
                )}
            </section>

            <TimesheetApproveModal
                entryCount={selectedIds.length}
                isApproving={isWorking}
                onCancel={function onCancelApprove() {
                    setIsApproveOpen(false)
                }}
                onConfirm={handleApprove}
                open={isApproveOpen}
                requiresOverrideReason
                totalHours={totals.hours}
            />

            <TimesheetReasonModal
                confirmLabel={pendingOverride ? OVERRIDE_COPY[pendingOverride].confirmLabel : 'Confirm'}
                description={pendingOverride ? OVERRIDE_COPY[pendingOverride].description : ''}
                isSubmitting={isWorking}
                onCancel={function onCancelOverride() {
                    setPendingOverride(undefined)
                }}
                onConfirm={runOverride}
                open={Boolean(pendingOverride)}
                reasonLabel={pendingOverride ? OVERRIDE_COPY[pendingOverride].reasonLabel : undefined}
                title={pendingOverride ? OVERRIDE_COPY[pendingOverride].title : 'Override'}
                totals={pendingOverride && OVERRIDE_COPY[pendingOverride].showTotals
                    ? { entryCount: selectedIds.length, totalHours: totals.hours }
                    : undefined}
            />

            <TimesheetAuditModal
                assignmentId={props.timesheet.assignment.id}
                engagementId={props.timesheet.engagementId}
                entryId={auditEntry?.id}
                entryLabel={auditEntry?.displayDate}
                onClose={function onCloseAudit() {
                    setAuditEntry(undefined)
                }}
                open={Boolean(auditEntry)}
            />

            <BaseModal
                buttons={(
                    <>
                        <Button
                            disabled={isWorking}
                            label='Cancel'
                            onClick={function onCancelAddEntries() {
                                setIsAddEntriesOpen(false)
                            }}
                            secondary
                        />
                        <Button
                            disabled={isWorking || !fromDate || !toDate || Boolean(addRangeError)}
                            label='Confirm'
                            onClick={function onConfirmAddEntries() {
                                if (handleAddRange()) {
                                    setIsAddEntriesOpen(false)
                                }
                            }}
                            primary
                        />
                    </>
                )}
                onClose={function onCloseAddEntriesModal() {
                    setIsAddEntriesOpen(false)
                }}
                open={isAddEntriesOpen}
                size='md'
                title='Add entries'
            >
                <section className={styles.rangeSection}>
                    <InputDatePicker
                        className={styles.dateFilter}
                        classNameWrapper={styles.dateFilterWrapper}
                        date={toPickerDate(fromDate)}
                        disabled={isWorking}
                        isClearable
                        label='From Date'
                        onChange={function onFromDateChange(date: Date | null) {
                            setFromDate(date ? toWorkDateString(date) : '')
                        }}
                    />
                    <InputDatePicker
                        className={styles.dateFilter}
                        classNameWrapper={styles.dateFilterWrapper}
                        date={toPickerDate(toDate)}
                        disabled={isWorking}
                        isClearable
                        label='To Date'
                        onChange={function onToDateChange(date: Date | null) {
                            setToDate(date ? toWorkDateString(date) : '')
                        }}
                    />
                </section>
                {(isApprovedView || isReturnedView) && (
                    <p>New entries are added in the Pending Approval view.</p>
                )}
                {addRangeError && <p className={styles.error}>{addRangeError}</p>}
            </BaseModal>
            {confirmation.modal}
        </div>
    )
}

export default AdminTimesheetView
