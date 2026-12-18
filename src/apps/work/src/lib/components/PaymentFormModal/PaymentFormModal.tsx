/* eslint-disable react/jsx-no-bind */

import {
    FC,
    forwardRef,
    InputHTMLAttributes,
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react'
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'

import {
    BaseModal,
    Button,
    useConfirmationModal,
} from '~/libs/ui'

import {
    BILLING_ACCOUNT_MEMBER_PAYMENT_DETAILS_ENABLED,
    PAYMENT_HOURS_LOCKED_TO_TIMESHEETS,
} from '../../constants'
import {
    Assignment,
    TimesheetPaymentSummary,
} from '../../models'
import {
    fetchTimesheetEntriesByPaymentReference,
    fetchTimesheetPaymentSummary,
    findTimesheetPaymentConflicts,
    linkTimesheetEntriesToPayment,
} from '../../services'
import {
    calculatePaymentAmount,
    getAssignmentPaymentCycle,
    getAssignmentRatePerHour,
    getAssignmentStandardHoursPerDay,
} from '../../utils'
import {
    calculatePaymentChallengeFee,
    formatCurrency,
} from '../../utils/payment.utils'

import styles from './PaymentFormModal.module.scss'

export interface PaymentFormData {
    amount: number
    /** Approved entries this payment consumes, linked once the payment exists. */
    entryIds: string[]
    hoursWorked: number
    remarks?: string
    title: string
    /** First day of the work period being paid, YYYY-MM-DD. */
    workPeriodStart: string
    /** Last day of the work period being paid, YYYY-MM-DD. */
    workPeriodEnd: string
}

interface PaymentFormModalProps {
    billingAccountId?: number | string
    billingAccountMarkup?: number
    /** Engagement the assignment belongs to, needed to look up approved hours. */
    engagementId?: number | string
    engagementName?: string
    isSubmitting?: boolean
    member: Assignment | undefined
    onCancel: () => void
    onConfirm: (data: PaymentFormData) => Promise<void> | void
    open: boolean
    projectName?: string
}

interface ValidationErrors {
    fromDate?: string
    hoursWorked?: string
    toDate?: string
}

interface ReconciliationCandidate {
    entryIds: string[]
    paymentReference: string
}

function normalizeTitleSegment(value?: string): string {
    return String(value || '')
        .trim()
}

function formatTitleDate(value: Date): string {
    return value.toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    })
}

function formatWorkPeriodTitle(fromDate?: Date | null, toDate?: Date | null): string {
    if (!fromDate || !toDate) {
        return ''
    }

    return `Work Period ${formatTitleDate(fromDate)} - ${formatTitleDate(toDate)}`
}

function buildPaymentTitle(
    projectName?: string,
    engagementName?: string,
    workPeriodTitle?: string,
): string {
    return [
        normalizeTitleSegment(projectName),
        normalizeTitleSegment(engagementName),
        normalizeTitleSegment(workPeriodTitle),
    ]
        .filter(Boolean)
        .join(' - ')
}

function normalizePositiveValue(value: unknown): string {
    if (value === null || value === undefined || value === '') {
        return ''
    }

    const parsedValue = Number(value)

    if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
        return ''
    }

    return Number(parsedValue.toFixed(2))
        .toString()
}

/** Formats a picked date as the YYYY-MM-DD the timesheet API speaks. */
function formatWorkDate(date: Date): string {
    return [
        date.getFullYear(),
        String(date.getMonth() + 1)
            .padStart(2, '0'),
        String(date.getDate())
            .padStart(2, '0'),
    ].join('-')
}

function toHourHundredths(value: string): number {
    const normalized = String(value || '')
        .trim()

    if (!normalized) {
        return 0
    }

    const sign = normalized.startsWith('-') ? -1 : 1
    const unsigned = sign < 0
        ? normalized.slice(1)
        : normalized
    const [wholePart, fractionPart = ''] = unsigned.split('.')
    const whole = Number(wholePart || '0')
    const fraction = Number((`${fractionPart}00`).slice(0, 2))

    if (!Number.isFinite(whole) || !Number.isFinite(fraction)) {
        return 0
    }

    return sign * ((whole * 100) + fraction)
}

function fromHourHundredths(value: number): string {
    const normalized = Number.isFinite(value)
        ? Math.max(0, Math.round(value))
        : 0
    const whole = Math.floor(normalized / 100)
    const fraction = String(normalized % 100)
        .padStart(2, '0')

    return `${whole}.${fraction}`
}

const DateInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
    (props, ref): JSX.Element => (
        <input
            {...props}
            className={`${styles.input} ${String(props.className || '')}`.trim()}
            placeholder={props.placeholder || 'Select date'}
            readOnly
            ref={ref}
            type='text'
        />
    ),
)

DateInput.displayName = 'DateInput'

const PaymentFormModal: FC<PaymentFormModalProps> = (
    props: PaymentFormModalProps,
) => {
    const isSubmitting = props.isSubmitting === true

    const [errors, setErrors] = useState<ValidationErrors>({})
    const [fromDate, setFromDate] = useState<Date | undefined>(undefined)
    const [remarks, setRemarks] = useState<string>('')
    const [toDate, setToDate] = useState<Date | undefined>(undefined)
    const [summary, setSummary] = useState<TimesheetPaymentSummary | undefined>(undefined)
    const [isLoadingSummary, setIsLoadingSummary] = useState<boolean>(false)
    const [summaryError, setSummaryError] = useState<string | undefined>(undefined)
    const [reconciliationCandidates, setReconciliationCandidates] = useState<ReconciliationCandidate[]>([])
    const [isLinkingEntries, setIsLinkingEntries] = useState<boolean>(false)
    const [linkEntriesMessage, setLinkEntriesMessage] = useState<string | undefined>(undefined)
    const [summaryReloadToken, setSummaryReloadToken] = useState<number>(0)
    const [editedHoursWorked, setEditedHoursWorked] = useState<string | undefined>(undefined)
    const { confirm: confirmAction, modal: confirmationModal }: ReturnType<typeof useConfirmationModal>
        = useConfirmationModal()

    /**
     * Hours are prefilled from approved timesheet entries. Once PAYMENT_HOURS_LOCKED_TO_TIMESHEETS is
     * enabled the field becomes read-only, which is what enforces "payment only against approved hours":
     * an operator has no field to type a larger number into, so no ceiling check is needed downstream.
     * Until then, an operator edit overrides the prefilled value.
     */
    const approvedHoursWorked = summary?.totalHours ?? ''
    const hoursWorked = PAYMENT_HOURS_LOCKED_TO_TIMESHEETS
        ? approvedHoursWorked
        : editedHoursWorked ?? approvedHoursWorked

    const ratePerHour = useMemo(
        () => getAssignmentRatePerHour(props.member || {}),
        [props.member],
    )
    const amount = useMemo(
        () => calculatePaymentAmount(hoursWorked, ratePerHour),
        [hoursWorked, ratePerHour],
    )
    const challengeFee = useMemo(
        () => (BILLING_ACCOUNT_MEMBER_PAYMENT_DETAILS_ENABLED
            ? calculatePaymentChallengeFee(amount, props.billingAccountMarkup)
            : undefined),
        [amount, props.billingAccountMarkup],
    )
    const paymentCycle = useMemo(
        () => getAssignmentPaymentCycle(props.member || {}),
        [props.member],
    )
    const standardHoursPerDay = useMemo(
        () => getAssignmentStandardHoursPerDay(props.member || {}),
        [props.member],
    )
    // const expectedHoursLabel = useMemo(
    //     () => getExpectedHoursLabel(props.member || {}),
    //     [props.member],
    // )
    const paymentTitle = useMemo(
        () => {
            if (!fromDate || !toDate) {
                return ''
            }

            if (fromDate.getTime() > toDate.getTime()) {
                return ''
            }

            return buildPaymentTitle(
                props.projectName,
                props.engagementName,
                formatWorkPeriodTitle(fromDate, toDate),
            )
        },
        [fromDate, props.engagementName, props.projectName, toDate],
    )

    const resetState = useCallback((): void => {
        setErrors({})
        setFromDate(undefined)
        setIsLinkingEntries(false)
        setLinkEntriesMessage(undefined)
        setRemarks('')
        setReconciliationCandidates([])
        setToDate(undefined)
        setSummaryReloadToken(0)
        setSummary(undefined)
        setSummaryError(undefined)
        setEditedHoursWorked(undefined)
    }, [])

    const refreshSummary = useCallback((): void => {
        setSummaryReloadToken(previous => previous + 1)
    }, [])

    useEffect(() => {
        if (!props.open) {
            return
        }

        resetState()
    }, [props.member?.id, props.member?.memberId, props.open, resetState])

    // A new approved total (period change or refresh) replaces any earlier manual edit.
    useEffect(() => {
        setEditedHoursWorked(undefined)
    }, [summary])

    // Approved hours for the picked period. Refetched on every range change, because the totals are
    // period-specific and an already-paid day must drop out of them.
    useEffect(() => {
        let mounted = true

        if (!props.open || !fromDate || !toDate || fromDate.getTime() > toDate.getTime()) {
            setSummary(undefined)
            return () => undefined
        }

        const engagementId = props.engagementId
        const assignmentId = props.member?.id

        if (!engagementId || !assignmentId) {
            setSummary(undefined)
            setSummaryError('Approved timesheet hours cannot be looked up for this assignment.')
            return () => undefined
        }

        setIsLoadingSummary(true)
        setLinkEntriesMessage(undefined)
        setSummaryError(undefined);
        (async () => {
            try {
                const loaded = await fetchTimesheetPaymentSummary(
                    engagementId,
                    assignmentId,
                    formatWorkDate(fromDate),
                    formatWorkDate(toDate),
                )

                const conflictSummary = await findTimesheetPaymentConflicts(
                    assignmentId,
                    loaded.entryIds,
                )

                if (!mounted) {
                    return
                }

                if (!conflictSummary.overlappingEntryIds.length) {
                    setReconciliationCandidates([])
                    setSummary(loaded)
                    return
                }

                const reconciliationByReference = new Map<string, Set<string>>()

                conflictSummary.conflicts.forEach(conflict => {
                    if (conflict.paymentReference === 'unknown') {
                        return
                    }

                    if (!reconciliationByReference.has(conflict.paymentReference)) {
                        reconciliationByReference.set(conflict.paymentReference, new Set())
                    }

                    const entryIdsForReference = reconciliationByReference.get(conflict.paymentReference)

                    conflict.entryIds.forEach(entryId => {
                        entryIdsForReference?.add(entryId)
                    })
                })

                setReconciliationCandidates(
                    [...reconciliationByReference.entries()]
                        .map(([paymentReference, entryIds]) => ({
                            entryIds: [...entryIds],
                            paymentReference,
                        }))
                        .filter(candidate => candidate.entryIds.length > 0),
                )

                const uniqueReferences = Array.from(new Set(
                    conflictSummary.conflicts
                        .map(conflict => conflict.paymentReference)
                        .filter(reference => reference !== 'unknown'),
                ))

                const paidHoursByEntryId = new Map<string, string>()

                await Promise.all(uniqueReferences.map(async reference => {
                    const paidEntries = await fetchTimesheetEntriesByPaymentReference(
                        engagementId,
                        assignmentId,
                        reference,
                    )

                    paidEntries.forEach(entry => {
                        if (conflictSummary.overlappingEntryIds.includes(entry.id)) {
                            paidHoursByEntryId.set(entry.id, entry.hoursWorked)
                        }
                    })
                }))

                if (!mounted) {
                    return
                }

                const unresolvedEntryIds = conflictSummary.overlappingEntryIds
                    .filter(entryId => !paidHoursByEntryId.has(entryId))

                const payableEntryIds = loaded.entryIds
                    .filter(entryId => !conflictSummary.overlappingEntryIds.includes(entryId))
                const excludedEntryIds = Array.from(new Set([
                    ...loaded.alreadyPaidEntryIds,
                    ...conflictSummary.overlappingEntryIds,
                ]))

                if (unresolvedEntryIds.length) {
                    setSummary({
                        ...loaded,
                        alreadyPaidEntryIds: excludedEntryIds,
                        entryIds: [],
                        totalDays: 0,
                        totalHours: '0.00',
                    })
                    setSummaryError(
                        `Some approved entries were already attached to another payment
                        but could not be fully reconciled (${unresolvedEntryIds.join(', ')}).
                        To reconcile, link the excluded entries to their existing payments.`,
                    )
                    return
                }

                const excludedHoursHundredths = conflictSummary.overlappingEntryIds
                    .reduce((total, entryId) => total + toHourHundredths(paidHoursByEntryId.get(entryId) || '0'), 0)
                const adjustedHoursHundredths = toHourHundredths(loaded.totalHours) - excludedHoursHundredths

                setSummary({
                    ...loaded,
                    alreadyPaidEntryIds: excludedEntryIds,
                    entryIds: payableEntryIds,
                    // Entries paid through the finance system but not yet linked are paid hours too.
                    paidHours: fromHourHundredths(
                        toHourHundredths(loaded.paidHours) + excludedHoursHundredths,
                    ),
                    totalDays: payableEntryIds.length,
                    totalHours: fromHourHundredths(adjustedHoursHundredths),
                })
            } catch (error) {
                if (mounted) {
                    const typedError = error as Error
                    setReconciliationCandidates([])
                    setSummary(undefined)
                    setSummaryError(typedError.message || 'Failed to load approved timesheet hours.')
                }
            } finally {
                if (mounted) {
                    setIsLoadingSummary(false)
                }
            }
        })()

        return () => {
            mounted = false
        }
    }, [fromDate, props.engagementId, props.member?.id, props.open, summaryReloadToken, toDate])

    const handleLinkExcludedEntries = useCallback(async (): Promise<void> => {
        const engagementId = props.engagementId
        const assignmentId = props.member?.id

        if (!engagementId || !assignmentId || !reconciliationCandidates.length) {
            return
        }

        setIsLinkingEntries(true)
        setLinkEntriesMessage(undefined)

        const failedReferences: string[] = []

        try {
            for (const candidate of reconciliationCandidates) {
                if (!candidate.entryIds.length) {
                    // eslint-disable-next-line no-continue
                    continue
                }

                try {
                    // eslint-disable-next-line no-await-in-loop
                    await linkTimesheetEntriesToPayment(
                        engagementId,
                        assignmentId,
                        candidate.entryIds,
                        candidate.paymentReference,
                    )
                } catch {
                    failedReferences.push(candidate.paymentReference)
                }
            }

            if (failedReferences.length) {
                setLinkEntriesMessage(
                    `Some entries could not be linked for payment
                    reference${failedReferences.length === 1 ? '' : 's'} ${failedReferences.join(', ')}.
                    Resolve those references and try again.`,
                )
                return
            }

            setLinkEntriesMessage('Excluded entries were linked successfully. Totals have been refreshed.')
            refreshSummary()
        } finally {
            setIsLinkingEntries(false)
        }
    }, [props.engagementId, props.member?.id, reconciliationCandidates, refreshSummary])

    const handleCancel = useCallback((): void => {
        resetState()
        props.onCancel()
    }, [props, resetState])

    // eslint-disable-next-line complexity
    const handleConfirm = useCallback(async (): Promise<void> => {
        const nextErrors: ValidationErrors = {}
        const parsedHoursWorked = Number(hoursWorked)

        if (!fromDate) {
            nextErrors.fromDate = 'From date is required.'
        }

        if (!toDate) {
            nextErrors.toDate = 'To date is required.'
        }

        if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
            nextErrors.toDate = 'To date must be the same day or after the from date.'
        }

        if (!paymentTitle.trim()) {
            nextErrors.fromDate = nextErrors.fromDate || 'Payment title cannot be generated from the selected period.'
        }

        if (!Number.isFinite(parsedHoursWorked) || parsedHoursWorked <= 0) {
            if (editedHoursWorked !== undefined) {
                nextErrors.hoursWorked = 'Hours worked must be greater than 0.'
            } else {
                nextErrors.hoursWorked = summary && summary.alreadyPaidEntryIds.length > 0
                    ? 'Every approved entry in this period has already been paid.'
                    : 'There are no approved timesheet entries in this period.'
            }
        }

        if (ratePerHour === undefined || ratePerHour <= 0) {
            nextErrors.hoursWorked = 'Hourly pay rate is required to calculate payment amount.'
        }

        if (amount === undefined || amount <= 0) {
            nextErrors.hoursWorked = nextErrors.hoursWorked || 'Payment amount must be greater than 0.'
        }

        if (Object.keys(nextErrors).length > 0) {
            setErrors(nextErrors)
            return
        }

        if (
            !fromDate
            || !toDate
            || fromDate.getTime() > toDate.getTime()
            || !paymentTitle.trim()
            || !Number.isFinite(parsedHoursWorked)
            || parsedHoursWorked <= 0
            || ratePerHour === undefined
            || ratePerHour <= 0
            || amount === undefined
            || amount <= 0
        ) {
            return
        }

        const confirmed = await confirmAction({
            action: 'Submit',
            content: 'Are you sure you want to submit this payment?',
            title: 'Confirm Payment',
        })

        if (!confirmed) {
            return
        }

        await props.onConfirm({
            amount,
            entryIds: summary?.entryIds ?? [],
            hoursWorked: parsedHoursWorked,
            remarks: remarks.trim() || undefined,
            title: paymentTitle.trim(),
            workPeriodEnd: formatWorkDate(toDate),
            workPeriodStart: formatWorkDate(fromDate),
        })

        resetState()
    }, [
        amount,
        confirmAction,
        editedHoursWorked,
        fromDate,
        hoursWorked,
        paymentTitle,
        props,
        ratePerHour,
        remarks,
        resetState,
        summary,
        toDate,
    ])

    return (
        <BaseModal
            open={props.open}
            onClose={handleCancel}
            title='Create Payment'
            size='lg'
            buttons={(
                <div className={styles.actions}>
                    <Button
                        label='Cancel'
                        onClick={handleCancel}
                        secondary
                    />
                    <Button
                        label={isSubmitting ? 'Processing...' : 'Confirm'}
                        onClick={handleConfirm}
                        primary
                        disabled={isSubmitting}
                    />
                </div>
            )}
        >
            <div className={styles.content}>
                <div className={styles.infoGrid}>
                    <div className={styles.infoItem}>
                        <span className={styles.infoLabel}>Member</span>
                        <span className={styles.infoValue}>{props.member?.memberHandle || '-'}</span>
                    </div>
                    <div className={styles.infoItem}>
                        <span className={styles.infoLabel}>Rate Per Hour</span>
                        <span className={styles.infoValue}>{formatCurrency(ratePerHour)}</span>
                    </div>
                    <div className={styles.infoItem}>
                        <span className={styles.infoLabel}>Payment Cycle</span>
                        <span className={styles.infoValue}>{paymentCycle}</span>
                    </div>
                    <div className={styles.infoItem}>
                        <span className={styles.infoLabel}>Standard Hours Per Day</span>
                        <span className={styles.infoValue}>{normalizePositiveValue(standardHoursPerDay) || '-'}</span>
                    </div>
                    {BILLING_ACCOUNT_MEMBER_PAYMENT_DETAILS_ENABLED
                        ? (
                            <div className={styles.infoItem}>
                                <span className={styles.infoLabel}>Billing Account</span>
                                <span className={styles.infoValue}>{props.billingAccountId || 'Unavailable'}</span>
                            </div>
                        )
                        : undefined}
                </div>

                <div className={styles.fieldRow}>
                    <span className={styles.label}>
                        From *
                    </span>
                    <DatePicker
                        customInput={<DateInput />}
                        dateFormat='MM/dd/yyyy'
                        disabled={isSubmitting}
                        onChange={date => {
                            setFromDate(date ?? undefined)
                            setErrors(previous => ({
                                ...previous,
                                fromDate: undefined,
                            }))
                        }}
                        placeholderText='From: ...'
                        preventOpenOnFocus
                        portalId='react-date-portal'
                        popperPlacement='bottom-start'
                        selected={fromDate}
                    />

                    {errors.fromDate
                        ? <p className={styles.error}>{errors.fromDate}</p>
                        : undefined}
                </div>

                <div className={styles.fieldRow}>
                    <span className={styles.label}>
                        To *
                    </span>
                    <DatePicker
                        customInput={<DateInput />}
                        dateFormat='MM/dd/yyyy'
                        disabled={isSubmitting}
                        minDate={fromDate || undefined}
                        onChange={date => {
                            setToDate(date ?? undefined)
                            setErrors(previous => ({
                                ...previous,
                                toDate: undefined,
                            }))
                        }}
                        placeholderText='To: ...'
                        preventOpenOnFocus
                        portalId='react-date-portal'
                        popperPlacement='bottom-start'
                        selected={toDate}
                    />
                    {paymentTitle
                        ? (
                            <p className={styles.weekEndingPreview}>
                                {paymentTitle}
                            </p>
                        )
                        : undefined}
                    {errors.toDate
                        ? <p className={styles.error}>{errors.toDate}</p>
                        : undefined}
                </div>

                {summary && !isLoadingSummary
                    ? (
                        <div className={styles.infoGrid} aria-label='Hours for the selected period'>
                            <div className={styles.infoItem}>
                                <span className={styles.infoLabel}>Expected Hours</span>
                                <span className={styles.infoValue}>{summary.expectedHours ?? '-'}</span>
                            </div>
                            <div className={styles.infoItem}>
                                <span className={styles.infoLabel}>Approved Hours</span>
                                <span className={styles.infoValue}>
                                    {toHourHundredths(summary.approvedHours) > 0
                                        ? summary.approvedHours
                                        : 'No approved timesheets'}
                                </span>
                            </div>
                            <div className={styles.infoItem}>
                                <span className={styles.infoLabel}>Paid Hours</span>
                                <span className={styles.infoValue}>{summary.paidHours}</span>
                            </div>
                        </div>
                    )
                    : undefined}

                <div className={styles.fieldRow}>
                    <label className={styles.label} htmlFor='payment-hours-worked'>
                        <span>Hours worked *</span>
                    </label>
                    {PAYMENT_HOURS_LOCKED_TO_TIMESHEETS || isLoadingSummary
                        ? (
                            <input
                                id='payment-hours-worked'
                                className={styles.input}
                                readOnly
                                type='text'
                                value={isLoadingSummary ? 'Loading...' : hoursWorked}
                            />
                        )
                        : (
                            <input
                                id='payment-hours-worked'
                                className={styles.input}
                                disabled={isSubmitting}
                                inputMode='decimal'
                                onChange={event => {
                                    setEditedHoursWorked(event.target.value)
                                    setErrors(previous => ({
                                        ...previous,
                                        hoursWorked: undefined,
                                    }))
                                }}
                                pattern='[0-9.]*'
                                type='number'
                                value={hoursWorked}
                            />
                        )}
                    {summary
                        ? undefined
                        : (
                            <p className={styles.helperText}>
                                {PAYMENT_HOURS_LOCKED_TO_TIMESHEETS
                                    ? 'Hours come from approved timesheet entries for the selected period.'
                                    : 'Hours are prefilled from approved timesheet entries for the selected period.'}
                            </p>
                        )}
                    {summaryError
                        ? <p className={styles.error}>{summaryError}</p>
                        : undefined}
                    {linkEntriesMessage
                        ? <p className={styles.helperText}>{linkEntriesMessage}</p>
                        : undefined}
                    {reconciliationCandidates.length > 0
                        ? (
                            <div className={styles.actions}>
                                <Button
                                    disabled={isSubmitting || isLinkingEntries}
                                    label={isLinkingEntries ? 'Linking Excluded Entries...' : 'Link Excluded Entries'}
                                    onClick={handleLinkExcludedEntries}
                                    secondary
                                />
                            </div>
                        )
                        : undefined}
                    {errors.hoursWorked
                        ? <p className={styles.error}>{errors.hoursWorked}</p>
                        : undefined}
                </div>

                <div className={styles.fieldRow}>
                    <label className={styles.label} htmlFor='payment-amount'>
                        Amount
                    </label>
                    <input
                        id='payment-amount'
                        className={`${styles.input} ${styles.readOnlyInput}`}
                        readOnly
                        type='text'
                        value={amount === undefined
                            ? ''
                            : amount.toFixed(2)}
                    />
                    {challengeFee !== undefined
                        ? (
                            <p className={styles.helperText}>
                                <span className={styles.helperLabel}>Fee:</span>
                                {' '}
                                {formatCurrency(challengeFee)}
                            </p>
                        )
                        : undefined}
                </div>

                <div className={styles.fieldRow}>
                    <label className={styles.label} htmlFor='payment-remarks'>
                        Remarks
                    </label>
                    <textarea
                        id='payment-remarks'
                        className={styles.textarea}
                        disabled={isSubmitting}
                        onChange={event => setRemarks(event.target.value)}
                        rows={4}
                        value={remarks}
                    />
                </div>
            </div>
            {confirmationModal}
        </BaseModal>
    )
}

export default PaymentFormModal
