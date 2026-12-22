/* eslint-disable max-len */
/* eslint-disable react/jsx-no-bind */
/* eslint-disable complexity */

import {
    FC,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react'
import {
    Link,
    useLocation,
    useParams,
    useSearchParams,
} from 'react-router-dom'
import classNames from 'classnames'

import { PageWrapper } from '~/apps/review/src/lib/components/PageWrapper'
import {
    BaseModal,
    Button,
} from '~/libs/ui'

import {
    CompleteAssignmentModal,
    ConfirmationModal,
    EngagementManagersField,
    ErrorMessage,
    LoadingSpinner,
    PaymentFormData,
    PaymentFormModal,
    PaymentHistoryModal,
    TerminateAssignmentModal,
} from '../../../lib/components'
import {
    StartDateTimeInput,
} from '../../../lib/components/form'
import {
    useFetchEngagement,
    useFetchEngagementManagers,
    useFetchProject,
    useFetchProjectBillingAccount,
} from '../../../lib/hooks'
import {
    ASSIGNMENT_SOURCES,
    ASSIGNMENT_SOURCE_LABELS,
    ENGAGEMENTS_APP_URL,
} from '../../../lib/constants'
import {
    Assignment,
    WorkAppContextModel,
} from '../../../lib/models'
import {
    WorkAppContext,
} from '../../../lib/contexts'
import {
    createMemberPayment,
    fetchAssignmentPaymentSplits,
    getPaymentReference,
    linkTimesheetEntriesToPayment,
    partiallyUpdateEngagement,
    removeSelectedEngagementAssignment,
    updateEngagementAssignmentStatus,
} from '../../../lib/services'
import {
    ASSIGNMENT_DURATION_WEEKS_MAX_DECIMAL_PLACES,
    calculateAssignmentHoursLeft,
    calculateAssignmentRatePerWeek,
    calculateAssignmentTotalHours,
    canManageEngagementManagers,
    deserializeTentativeAssignmentDate,
    formatAssignmentDaysLeftInEngagement,
    formatAssignmentDurationWeeks,
    getAssignmentPaymentCycle,
    getAssignmentStandardHoursPerDay,
    getAssignmentTotalHours,
    getCountableEngagementAssignments,
    normalizeAssignmentStatus,
    sanitizePositiveNumericInput,
    serializeTentativeAssignmentDate,
    showErrorToast,
    showSuccessToast,
    sumProcessedPaymentHours,
    toPositiveNumber,
    toPositiveNumberWithMaxDecimalPlaces,
} from '../../../lib/utils'
import {
    getProjectBillingAccountEngagementPaymentErrorMessage,
    getProjectBillingAccountEngagementPaymentIssue,
} from '../../../lib/utils/project-billing-account.utils'
import { formatCurrency } from '../../../lib/utils/payment.utils'
import { ReactComponent as IconComment } from '../../../lib/assets/icons/icon-comment.svg'

import styles from './EngagementPaymentPage.module.scss'

const BILLING_ACCOUNT_DETAILS_LOADING_PAYMENT_MESSAGE = 'Billing account details are still loading. Please try again.'

function formatDate(value?: string): string {
    if (!value) {
        return '-'
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return value
    }

    return date.toLocaleDateString('en-US', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    })
}

function toTrimmedText(value: unknown): string {
    if (value === undefined || value === null) {
        return ''
    }

    return String(value)
        .trim()
}

function toOptionalTrimmedText(value: unknown): string | undefined {
    const normalizedValue = toTrimmedText(value)

    return normalizedValue || undefined
}

function toOptionalNumber(value: unknown): number | undefined {
    if (value === undefined || value === null || value === '') {
        return undefined
    }

    const parsedValue = Number(value)

    if (!Number.isFinite(parsedValue)) {
        return undefined
    }

    return parsedValue
}

function formatPaymentCycle(value: unknown): string {
    const normalizedCycle = String(value || 'WEEKLY')
        .trim()
        .toUpperCase()

    if (normalizedCycle === 'FORTNIGHTLY') {
        return 'Fortnightly'
    }

    if (normalizedCycle === 'MONTHLY') {
        return 'Monthly'
    }

    return 'Weekly'
}

function formatAssignmentSource(value: unknown): string {
    const normalizedSource = String(value || '')
        .trim()
        .toUpperCase()

    if ((ASSIGNMENT_SOURCES as readonly string[]).includes(normalizedSource)) {
        return ASSIGNMENT_SOURCE_LABELS[
            normalizedSource as (typeof ASSIGNMENT_SOURCES)[number]
        ]
    }

    return normalizedSource || '-'
}

function toWeeklyHours(standardHoursPerDay: unknown): number | undefined {
    const parsedValue = Number(standardHoursPerDay)

    if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
        return undefined
    }

    return Number((parsedValue * 5).toFixed(2))
}

function isAssignedStatus(status: string): boolean {
    return status
        .trim()
        .toUpperCase() === 'ASSIGNED'
}

/**
 * True for assignments that have, or had, a timesheet: the member is working now, or did work that
 * may still need reviewing or paying. A selected or rejected offer never logged hours.
 */
function hasTimesheet(status: string): boolean {
    return ['ASSIGNED', 'COMPLETED', 'TERMINATED'].includes(status
        .trim()
        .toUpperCase())
}

/**
 * Timesheet page for an engagement and assignee, in the Engagements Portal.
 *
 * A convenience only: the portal resolves the caller's role server-side and refuses anyone with no
 * relationship to the assignment, so linking here grants nothing.
 */
function buildTimesheetUrl(
    engagementId: number | string,
    assignmentId: number | string,
): string {
    return `${ENGAGEMENTS_APP_URL}/${engagementId}/timesheets/${assignmentId}`
}

function canEditAssignment(status: string): boolean {
    const normalizedStatus = status
        .trim()
        .toUpperCase()

    return normalizedStatus === 'ASSIGNED' || normalizedStatus === 'SELECTED'
}

/** A selected assignment is an offer the member has not accepted yet, so it can still be withdrawn. */
function isSelectedStatus(status: string): boolean {
    return status
        .trim()
        .toUpperCase() === 'SELECTED'
}

function getAssignmentStatusPillClass(status: string): string {
    const normalizedStatus = String(status || '')
        .trim()
        .toLowerCase()

    if (normalizedStatus === 'active') {
        return styles.statusGreen
    }

    if (normalizedStatus === 'assigned' || normalizedStatus === 'pending assignment') {
        return styles.statusYellow
    }

    if (normalizedStatus === 'completed' || normalizedStatus === 'closed') {
        return styles.statusBlue
    }

    if (normalizedStatus === 'terminated' || normalizedStatus === 'cancelled') {
        return styles.statusRed
    }

    return styles.statusGray
}

function appendPayloadStringField(
    payload: Record<string, unknown>,
    key: string,
    value: unknown,
): void {
    const normalizedValue = toOptionalTrimmedText(value)

    if (!normalizedValue) {
        return
    }

    payload[key] = normalizedValue
}

function appendPayloadNumberField(
    payload: Record<string, unknown>,
    key: string,
    value: unknown,
): void {
    const normalizedValue = toOptionalNumber(value)

    if (normalizedValue === undefined) {
        return
    }

    payload[key] = normalizedValue
}

function buildAssignmentIdentityPayload(
    assignment: Assignment,
): Record<string, unknown> | undefined {
    const memberId = toOptionalTrimmedText(assignment.memberId)
    const memberHandle = toOptionalTrimmedText(assignment.memberHandle)

    if (!memberId && !memberHandle) {
        return undefined
    }

    const payload: Record<string, unknown> = {}

    if (memberHandle) {
        payload.memberHandle = memberHandle
    }

    if (memberId) {
        payload.memberId = memberId
    }

    return payload
}

function buildAssignmentDetailsPayloadEntry(
    assignment: Assignment,
): Record<string, unknown> | undefined {
    const payload = buildAssignmentIdentityPayload(assignment)

    if (!payload) {
        return undefined
    }

    appendPayloadStringField(payload, 'agreementRate', assignment.agreementRate)
    appendPayloadStringField(payload, 'candidateWiproId', assignment.candidateWiproId)
    appendPayloadNumberField(payload, 'durationWeeks', assignment.durationWeeks)
    appendPayloadStringField(payload, 'otherRemarks', assignment.otherRemarks)
    appendPayloadStringField(payload, 'paymentCycle', assignment.paymentCycle)
    appendPayloadStringField(payload, 'ratePerHour', assignment.ratePerHour)
    appendPayloadStringField(payload, 'source', assignment.source)
    appendPayloadNumberField(payload, 'standardHoursPerDay', assignment.standardHoursPerDay)
    appendPayloadNumberField(payload, 'standardHoursPerWeek', assignment.standardHoursPerWeek)
    appendPayloadStringField(payload, 'startDate', assignment.startDate)
    appendPayloadNumberField(payload, 'totalHours', assignment.totalHours)
    appendPayloadStringField(payload, 'wiproIdEndDate', assignment.wiproIdEndDate)

    return payload
}

interface EditAssignmentPayload {
    agreementRate: string
    candidateWiproId?: string
    durationWeeks?: number
    otherRemarks?: string
    paymentCycle: string
    ratePerHour: string
    source?: string
    startDate: string
    standardHoursPerDay: number
    standardHoursPerWeek: number
    totalHours?: number
    wiproIdEndDate?: string
}

function buildAssignmentDetailsUpdatePayload(
    assignments: Assignment[],
    assignmentId: number | string,
    updatedDetails: EditAssignmentPayload,
): {
    assignmentDetails: Record<string, unknown>[]
} {
    const assignmentIdText = String(assignmentId)

    return {
        assignmentDetails: getCountableEngagementAssignments(assignments)
            .map(assignment => {
                const baseEntry = buildAssignmentDetailsPayloadEntry(assignment)

                if (!baseEntry) {
                    return undefined
                }

                if (String(assignment.id) !== assignmentIdText) {
                    return baseEntry
                }

                return {
                    ...baseEntry,
                    ...updatedDetails,
                }
            })
            .filter((assignmentDetail): assignmentDetail is Record<string, unknown> => !!assignmentDetail),
    }
}

interface AssignmentsLocationState {
    backUrl?: string
}

interface EditAssignmentModalProps {
    assignment: Assignment | undefined
    isSubmitting?: boolean
    onCancel: () => void
    onConfirm: (data: EditAssignmentPayload) => Promise<void> | void
    open: boolean
}

interface EditAssignmentErrors {
    durationWeeks?: string
    paymentCycle?: string
    ratePerHour?: string
    startDate?: string
    standardHoursPerDay?: string
    totalHours?: string
}

function toDurationWeeksInputValue(assignment: Assignment | undefined): string {
    const durationWeeks = assignment?.durationWeeks

    return durationWeeks !== undefined && durationWeeks !== null
        ? String(durationWeeks)
        : ''
}

function toTotalHoursInputValue(assignment: Assignment | undefined): string {
    const totalHours = getAssignmentTotalHours(assignment || {})

    return totalHours === undefined ? '' : String(totalHours)
}

export const EditAssignmentModal: FC<EditAssignmentModalProps> = (
    props: EditAssignmentModalProps,
) => {
    const [candidateWiproId, setCandidateWiproId] = useState<string>(
        props.assignment?.candidateWiproId || '',
    )
    const [durationWeeks, setDurationWeeks] = useState<string>(
        toDurationWeeksInputValue(props.assignment),
    )
    const [errors, setErrors] = useState<EditAssignmentErrors>({})
    const [otherRemarks, setOtherRemarks] = useState<string>(props.assignment?.otherRemarks || '')
    const [paymentCycle, setPaymentCycle] = useState<string>(getAssignmentPaymentCycle(props.assignment || {}))
    const [ratePerHour, setRatePerHour] = useState<string>(props.assignment?.ratePerHour || '')
    const [source, setSource] = useState<string>(props.assignment?.source || '')
    const [startDate, setStartDate] = useState<Date | undefined>(
        deserializeTentativeAssignmentDate(props.assignment?.startDate),
    )
    const [wiproIdEndDate, setWiproIdEndDate] = useState<Date | undefined>(
        deserializeTentativeAssignmentDate(props.assignment?.wiproIdEndDate),
    )
    const [standardHoursPerDay, setStandardHoursPerDay] = useState<string>(
        getAssignmentStandardHoursPerDay(props.assignment || {}) !== undefined
            ? String(getAssignmentStandardHoursPerDay(props.assignment || {}))
            : '',
    )
    const [totalHours, setTotalHours] = useState<string>(toTotalHoursInputValue(props.assignment))

    const weeklyHours = useMemo(
        () => {
            if (!standardHoursPerDay) {
                return ''
            }

            const parsedStandardHoursPerDay = toPositiveNumberWithMaxDecimalPlaces(
                standardHoursPerDay,
                2,
            )

            if (parsedStandardHoursPerDay === undefined) {
                return ''
            }

            return String(Number((parsedStandardHoursPerDay * 5).toFixed(2)))
        },
        [standardHoursPerDay],
    )
    const agreementRate = useMemo(
        () => calculateAssignmentRatePerWeek(ratePerHour, weeklyHours),
        [ratePerHour, weeklyHours],
    )
    const isSubmitting = props.isSubmitting === true

    const resetState = useCallback((): void => {
        setCandidateWiproId(props.assignment?.candidateWiproId || '')
        setDurationWeeks(toDurationWeeksInputValue(props.assignment))
        setErrors({})
        setOtherRemarks(props.assignment?.otherRemarks || '')
        setPaymentCycle(getAssignmentPaymentCycle(props.assignment || {}))
        setRatePerHour(props.assignment?.ratePerHour || '')
        setSource(props.assignment?.source || '')
        setStartDate(deserializeTentativeAssignmentDate(props.assignment?.startDate))
        setStandardHoursPerDay(
            getAssignmentStandardHoursPerDay(props.assignment || {}) !== undefined
                ? String(getAssignmentStandardHoursPerDay(props.assignment || {}))
                : '',
        )
        setWiproIdEndDate(deserializeTentativeAssignmentDate(props.assignment?.wiproIdEndDate))
        setTotalHours(toTotalHoursInputValue(props.assignment))
    }, [props.assignment])

    /**
     * Prefills total hours (weeks x 5 x standard hours per day) whenever duration or
     * standard hours change. A manually edited total is kept until one of them changes again.
     */
    const prefillTotalHours = useCallback((
        nextDurationWeeks: string,
        nextStandardHoursPerDay: string,
    ): void => {
        const calculatedTotalHours = calculateAssignmentTotalHours(
            nextDurationWeeks,
            nextStandardHoursPerDay,
        )

        if (calculatedTotalHours === undefined) {
            return
        }

        setTotalHours(String(calculatedTotalHours))
        setErrors(previous => ({
            ...previous,
            totalHours: undefined,
        }))
    }, [])

    const handleCancel = useCallback((): void => {
        resetState()
        props.onCancel()
    }, [props, resetState])

    useEffect(() => {
        if (!props.open) {
            return
        }

        resetState()
    }, [props.open, resetState])

    const handleConfirm = useCallback(async (): Promise<void> => {
        const nextErrors: EditAssignmentErrors = {}
        const hasDurationValue = durationWeeks.trim() !== ''
        const parsedDurationWeeks = hasDurationValue
            ? toPositiveNumberWithMaxDecimalPlaces(
                durationWeeks,
                ASSIGNMENT_DURATION_WEEKS_MAX_DECIMAL_PLACES,
            )
            : undefined
        const parsedRatePerHour = toPositiveNumber(ratePerHour)
        const parsedStandardHoursPerDay = toPositiveNumberWithMaxDecimalPlaces(
            standardHoursPerDay,
            2,
        )
        const normalizedPaymentCycle = String(paymentCycle || 'WEEKLY')
            .trim()
            .toUpperCase()

        if (!startDate) {
            nextErrors.startDate = 'Billing start date is required.'
        }

        if (hasDurationValue && parsedDurationWeeks === undefined) {
            nextErrors.durationWeeks = 'Duration must be a positive number of weeks with up to 2 decimal places.'
        }

        // Optional: blank clears the total, which leaves hours left blank.
        const parsedTotalHours = totalHours.trim()
            ? toPositiveNumberWithMaxDecimalPlaces(totalHours, 2)
            : undefined

        if (totalHours.trim() && parsedTotalHours === undefined) {
            nextErrors.totalHours = 'Total hours must be a positive number with up to 2 decimal places.'
        }

        if (parsedRatePerHour === undefined) {
            nextErrors.ratePerHour = 'Rate per hour must be a positive number.'
        }

        if (parsedStandardHoursPerDay === undefined) {
            nextErrors.standardHoursPerDay = 'Standard hours per day must be a '
                + 'positive number with up to 2 decimal places.'
        }

        if (!['WEEKLY', 'FORTNIGHTLY', 'MONTHLY'].includes(normalizedPaymentCycle)) {
            nextErrors.paymentCycle = 'Payment cycle must be Weekly, Fortnightly, or Monthly.'
        }

        if (Object.keys(nextErrors).length > 0) {
            setErrors(nextErrors)
            return
        }

        if (
            !startDate
            || parsedRatePerHour === undefined
            || parsedStandardHoursPerDay === undefined
        ) {
            return
        }

        const parsedStandardHoursPerWeek = toWeeklyHours(parsedStandardHoursPerDay)

        if (parsedStandardHoursPerWeek === undefined) {
            return
        }

        await props.onConfirm({
            agreementRate,
            candidateWiproId: candidateWiproId.trim() || undefined,
            durationWeeks: parsedDurationWeeks,
            otherRemarks: otherRemarks.trim() || undefined,
            paymentCycle: normalizedPaymentCycle,
            ratePerHour: parsedRatePerHour.toString(),
            source: source.trim() || undefined,
            standardHoursPerDay: parsedStandardHoursPerDay,
            standardHoursPerWeek: parsedStandardHoursPerWeek,
            startDate: serializeTentativeAssignmentDate(startDate),
            totalHours: parsedTotalHours,
            wiproIdEndDate: wiproIdEndDate
                ? serializeTentativeAssignmentDate(wiproIdEndDate)
                : undefined,
        })

        resetState()
    }, [
        agreementRate,
        candidateWiproId,
        durationWeeks,
        otherRemarks,
        paymentCycle,
        props,
        ratePerHour,
        resetState,
        source,
        standardHoursPerDay,
        startDate,
        totalHours,
        wiproIdEndDate,
    ])

    return (
        <BaseModal
            open={props.open}
            onClose={handleCancel}
            title='Edit Assignment'
            size='lg'
            buttons={(
                <div className={styles.modalActions}>
                    <Button
                        label='Cancel'
                        onClick={handleCancel}
                        secondary
                    />
                    <Button
                        disabled={isSubmitting}
                        label={isSubmitting ? 'Saving...' : 'Save'}
                        onClick={handleConfirm}
                        primary
                    />
                </div>
            )}
        >
            <div className={styles.modalContent}>
                <div className={styles.modalSubtitle}>{props.assignment?.memberHandle || '-'}</div>

                <div className={styles.modalFieldRow}>
                    {/* No minimum: the start date of an assignment already billing is corrected here too. */}
                    <StartDateTimeInput
                        label='Billing start date *'
                        onChange={value => {
                            setStartDate(value || undefined)
                            setErrors(previous => ({
                                ...previous,
                                startDate: undefined,
                            }))
                        }}
                        preventOpenOnFocus
                        showTimeSelect={false}
                        showTimezone={false}
                        value={startDate}
                    />
                    {errors.startDate
                        ? <p className={styles.modalError}>{errors.startDate}</p>
                        : undefined}
                </div>

                <div className={styles.modalGrid}>
                    <div className={styles.modalFieldRow}>
                        <label className={styles.modalLabel} htmlFor='edit-assignment-duration'>
                            Duration (Weeks)
                        </label>
                        <input
                            id='edit-assignment-duration'
                            className={styles.modalInput}
                            inputMode='decimal'
                            onChange={event => {
                                const nextDurationWeeks = sanitizePositiveNumericInput(
                                    event.target.value,
                                    ASSIGNMENT_DURATION_WEEKS_MAX_DECIMAL_PLACES,
                                )

                                setDurationWeeks(nextDurationWeeks)
                                prefillTotalHours(nextDurationWeeks, standardHoursPerDay)
                                setErrors(previous => ({
                                    ...previous,
                                    durationWeeks: undefined,
                                }))
                            }}
                            pattern='[0-9.]*'
                            type='text'
                            value={durationWeeks}
                        />
                        {errors.durationWeeks
                            ? <p className={styles.modalError}>{errors.durationWeeks}</p>
                            : undefined}
                    </div>

                    <div className={styles.modalFieldRow}>
                        <label className={styles.modalLabel} htmlFor='edit-assignment-rate'>
                            Rate per hour *
                        </label>
                        <input
                            id='edit-assignment-rate'
                            className={styles.modalInput}
                            inputMode='decimal'
                            onChange={event => {
                                setRatePerHour(sanitizePositiveNumericInput(event.target.value))
                                setErrors(previous => ({
                                    ...previous,
                                    ratePerHour: undefined,
                                }))
                            }}
                            pattern='[0-9.]*'
                            type='text'
                            value={ratePerHour}
                        />
                        {errors.ratePerHour
                            ? <p className={styles.modalError}>{errors.ratePerHour}</p>
                            : undefined}
                    </div>

                    <div className={styles.modalFieldRow}>
                        <label className={styles.modalLabel} htmlFor='edit-assignment-hours'>
                            Standard hours per day *
                        </label>
                        <input
                            id='edit-assignment-hours'
                            className={styles.modalInput}
                            inputMode='decimal'
                            onChange={event => {
                                const nextStandardHoursPerDay = sanitizePositiveNumericInput(
                                    event.target.value,
                                    2,
                                )

                                setStandardHoursPerDay(nextStandardHoursPerDay)
                                prefillTotalHours(durationWeeks, nextStandardHoursPerDay)
                                setErrors(previous => ({
                                    ...previous,
                                    standardHoursPerDay: undefined,
                                }))
                            }}
                            pattern='[0-9.]*'
                            type='text'
                            value={standardHoursPerDay}
                        />
                        {errors.standardHoursPerDay
                            ? <p className={styles.modalError}>{errors.standardHoursPerDay}</p>
                            : undefined}
                    </div>

                    <div className={styles.modalFieldRow}>
                        <label className={styles.modalLabel} htmlFor='edit-assignment-total-hours'>
                            Total hours
                        </label>
                        <input
                            id='edit-assignment-total-hours'
                            className={styles.modalInput}
                            inputMode='decimal'
                            onChange={event => {
                                setTotalHours(sanitizePositiveNumericInput(event.target.value, 2))
                                setErrors(previous => ({
                                    ...previous,
                                    totalHours: undefined,
                                }))
                            }}
                            pattern='[0-9.]*'
                            type='text'
                            value={totalHours}
                        />
                        {errors.totalHours
                            ? <p className={styles.modalError}>{errors.totalHours}</p>
                            : undefined}
                    </div>

                    <div className={styles.modalFieldRow}>
                        <label className={styles.modalLabel} htmlFor='edit-assignment-payment-cycle'>
                            Payment cycle *
                        </label>
                        <select
                            id='edit-assignment-payment-cycle'
                            className={styles.modalInput}
                            onChange={event => {
                                setPaymentCycle(event.target.value)
                                setErrors(previous => ({
                                    ...previous,
                                    paymentCycle: undefined,
                                }))
                            }}
                            value={paymentCycle}
                        >
                            <option value='WEEKLY'>Weekly</option>
                            <option value='FORTNIGHTLY'>Fortnightly</option>
                            <option value='MONTHLY'>Monthly</option>
                        </select>
                        {errors.paymentCycle
                            ? <p className={styles.modalError}>{errors.paymentCycle}</p>
                            : undefined}
                    </div>
                </div>

                <div className={styles.modalFieldRow}>
                    <label className={styles.modalLabel} htmlFor='edit-assignment-remarks'>
                        Other remarks
                    </label>
                    <textarea
                        id='edit-assignment-remarks'
                        className={styles.modalTextarea}
                        onChange={event => setOtherRemarks(event.target.value)}
                        rows={4}
                        value={otherRemarks}
                    />
                </div>

                <div className={styles.modalFieldRow}>
                    <label className={styles.modalLabel} htmlFor='edit-assignment-candidate-wipro-id'>
                        Candidate Wipro ID
                    </label>
                    <input
                        id='edit-assignment-candidate-wipro-id'
                        className={styles.modalInput}
                        onChange={event => setCandidateWiproId(event.target.value)}
                        type='text'
                        value={candidateWiproId}
                    />
                </div>

                <div className={styles.modalFieldRow}>
                    <StartDateTimeInput
                        label='Wipro ID End Date'
                        onChange={value => setWiproIdEndDate(value || undefined)}
                        preventOpenOnFocus
                        showTimeSelect={false}
                        showTimezone={false}
                        value={wiproIdEndDate}
                    />
                </div>

                <div className={styles.modalFieldRow}>
                    <label className={styles.modalLabel} htmlFor='edit-assignment-source'>
                        Source
                    </label>
                    <select
                        id='edit-assignment-source'
                        className={styles.modalInput}
                        onChange={event => setSource(event.target.value)}
                        value={source}
                    >
                        <option value=''>Select source</option>
                        {ASSIGNMENT_SOURCES.map(sourceOption => (
                            <option key={sourceOption} value={sourceOption}>
                                {ASSIGNMENT_SOURCE_LABELS[sourceOption]}
                            </option>
                        ))}
                    </select>
                </div>
            </div>
        </BaseModal>
    )
}

export const EngagementPaymentPage: FC = () => {
    const params: Readonly<{ engagementId?: string; projectId?: string }> = useParams<'engagementId' | 'projectId'>()
    const location = useLocation()
    const [searchParams] = useSearchParams()

    const projectId = params.projectId || ''
    const engagementId = params.engagementId || ''
    const highlightedAssignmentId = String(searchParams.get('assignmentId') || '')
        .trim()

    const [editingAssignment, setEditingAssignment] = useState<Assignment | undefined>()
    const [historyMember, setHistoryMember] = useState<Assignment | undefined>()
    const [completeMember, setCompleteMember] = useState<Assignment | undefined>()
    const [isCompleting, setIsCompleting] = useState<boolean>(false)
    const [isSubmittingPayment, setIsSubmittingPayment] = useState<boolean>(false)
    const [isTerminating, setIsTerminating] = useState<boolean>(false)
    const [isUpdatingAssignment, setIsUpdatingAssignment] = useState<boolean>(false)
    const [paymentMember, setPaymentMember] = useState<Assignment | undefined>()
    const [remarksAssignment, setRemarksAssignment] = useState<Assignment | undefined>()
    const [terminateMember, setTerminateMember] = useState<Assignment | undefined>()
    const [removeMember, setRemoveMember] = useState<Assignment | undefined>()
    const [isRemoving, setIsRemoving] = useState<boolean>(false)
    const assignmentCardRefs = useRef<Record<string, HTMLElement | null>>({})
    const hasScrolledToHighlightedAssignment = useRef<boolean>(false)

    const engagementResult = useFetchEngagement(engagementId)
    const engagementManagersResult = useFetchEngagementManagers(engagementId)
    const projectResult = useFetchProject(projectId)
    const projectBillingAccountResult = useFetchProjectBillingAccount(projectId)
    const workAppContext = useContext(WorkAppContext) as WorkAppContextModel
    // Mirrors the engagements API's administrator definition for timesheets. The API is the gate, so
    // offering the control to anyone else would only produce a 403.
    const canManageManagers = canManageEngagementManagers(workAppContext.userRoles ?? [])
    const refreshEngagementManagers = useCallback(() => {
        engagementManagersResult.mutate()
            .catch(() => undefined)
    }, [engagementManagersResult])

    const assignments = useMemo(() => {
        if (!Array.isArray(engagementResult.engagement?.assignments)) {
            return []
        }

        return engagementResult.engagement?.assignments || []
    }, [engagementResult.engagement?.assignments])

    // Hours already processed for payment, per assignment, from the finance API. Only assignments with
    // total hours need it - without a total there are no hours left to show. `null` marks a failed
    // lookup, so the card can say so instead of showing a wrong number.
    const [processedHoursByAssignmentId, setProcessedHoursByAssignmentId] = useState<
        Record<string, number | null>
    >({})
    const [processedHoursReloadToken, setProcessedHoursReloadToken] = useState<number>(0)
    const assignmentIdsWithTotalHours = useMemo(
        () => assignments
            .filter(assignment => getAssignmentTotalHours(assignment) !== undefined)
            .map(assignment => String(assignment.id)),
        [assignments],
    )

    useEffect(() => {
        let mounted = true

        Promise.all(assignmentIdsWithTotalHours.map(async assignmentId => {
            try {
                const payments = await fetchAssignmentPaymentSplits(assignmentId)
                return [assignmentId, sumProcessedPaymentHours(payments)] as const
            } catch {
                // eslint-disable-next-line unicorn/no-null
                return [assignmentId, null] as const
            }
        }))
            .then(entries => {
                if (mounted) {
                    setProcessedHoursByAssignmentId(Object.fromEntries(entries))
                }
            })

        return () => {
            mounted = false
        }
    }, [assignmentIdsWithTotalHours, processedHoursReloadToken])

    const renderHoursLeft = useCallback((assignment: Assignment): string => {
        // No total to count down from; shown as "-", like the other unset fields on the card.
        if (getAssignmentTotalHours(assignment) === undefined) {
            return '-'
        }

        const processedHours = processedHoursByAssignmentId[String(assignment.id)]

        if (processedHours === undefined) {
            return 'Loading...'
        }

        if (processedHours === null) {
            return 'Unavailable'
        }

        const hoursLeft = calculateAssignmentHoursLeft(assignment, processedHours)
        return hoursLeft === undefined ? '-' : String(hoursLeft)
    }, [processedHoursByAssignmentId])

    const pageTitle = engagementResult.engagement?.title
        ? `${engagementResult.engagement.title} Assignees`
        : 'Assignees'
    const billingAccountPaymentIssue = getProjectBillingAccountEngagementPaymentIssue(
        projectBillingAccountResult.billingAccount,
    )
    const billingAccountPaymentErrorMessage = billingAccountPaymentIssue
        ? getProjectBillingAccountEngagementPaymentErrorMessage(billingAccountPaymentIssue)
        : undefined
    const backUrl = useMemo(() => {
        const locationState = location.state as AssignmentsLocationState | null
        const stateBackUrl = String(locationState?.backUrl || '')
            .trim()

        if (stateBackUrl) {
            return stateBackUrl
        }

        return projectId
            ? `/projects/${projectId}/engagements`
            : '/engagements'
    }, [location.state, projectId])

    const handlePaymentSubmit = useCallback(async (
        data: PaymentFormData,
    ): Promise<void> => {
        if (!paymentMember) {
            return
        }

        if (projectBillingAccountResult.isLoading) {
            showErrorToast(BILLING_ACCOUNT_DETAILS_LOADING_PAYMENT_MESSAGE)
            return
        }

        if (billingAccountPaymentErrorMessage) {
            showErrorToast(billingAccountPaymentErrorMessage)
            return
        }

        const billingAccountId = projectBillingAccountResult.billingAccount?.id
            || projectResult.project?.billingAccountId

        if (!billingAccountId) {
            showErrorToast('Billing account is required to create payment')
            return
        }

        if (!paymentMember.memberId) {
            showErrorToast('Member ID is required to create payment')
            return
        }

        setIsSubmittingPayment(true)

        try {
            const payment = await createMemberPayment(
                paymentMember.id,
                paymentMember.memberId,
                paymentMember.memberHandle,
                data.title,
                data.remarks || '',
                paymentMember.agreementRate,
                data.amount,
                data.hoursWorked,
                billingAccountId,
                data.entryIds,
                { end: data.workPeriodEnd, start: data.workPeriodStart },
            )
            showSuccessToast('Payment created successfully')

            // Linked after the payment exists, deliberately. If this call fails the payment is real
            // but its entries are unmarked - recoverable, and far safer than marking them first and
            // stranding approved hours as unpayable if payment creation then failed. Either way the
            // operator is told, so nothing is left silently unreconciled.
            const paymentReference = getPaymentReference(payment)

            if (data.entryIds.length && paymentReference) {
                try {
                    await linkTimesheetEntriesToPayment(
                        engagementId,
                        paymentMember.id,
                        data.entryIds,
                        paymentReference,
                    )
                } catch (linkError) {
                    const entryLabel = data.entryIds.length === 1 ? 'entry' : 'entries'
                    const linkMessage = linkError instanceof Error ? linkError.message : ''
                    const entryIdsText = data.entryIds.join(', ')

                    showErrorToast(
                        `Payment ${paymentReference} was created, but ${data.entryIds.length} `
                        + `approved timesheet ${entryLabel} (${entryIdsText}) could not be marked as paid. ${
                            `Reconcile them before paying this period again. ${linkMessage}`.trim()}`,
                    )
                }
            } else if (data.entryIds.length && !paymentReference) {
                const entryIdsText = data.entryIds.join(', ')

                showErrorToast(
                    `Payment was created, but it returned no identifier, so ${data.entryIds.length} `
                    + `approved timesheet entries (${entryIdsText}) could not be marked as paid. Reconcile them before `
                    + 'paying this period again.',
                )
            }

            setPaymentMember(undefined)
            // A new payment uses up hours, so hours left has to be recounted.
            setProcessedHoursReloadToken(previous => previous + 1)
        } catch (error) {
            const message = error instanceof Error
                ? error.message
                : 'Failed to create payment'
            showErrorToast(message)
        } finally {
            setIsSubmittingPayment(false)
        }
    }, [
        billingAccountPaymentErrorMessage,
        paymentMember,
        projectBillingAccountResult.billingAccount?.id,
        projectBillingAccountResult.isLoading,
        projectResult.project?.billingAccountId,
    ])

    const handlePayClick = useCallback((assignment: Assignment): void => {
        if (projectBillingAccountResult.isLoading) {
            showErrorToast(BILLING_ACCOUNT_DETAILS_LOADING_PAYMENT_MESSAGE)
            return
        }

        if (billingAccountPaymentErrorMessage) {
            showErrorToast(billingAccountPaymentErrorMessage)
            return
        }

        setPaymentMember(assignment)
    }, [billingAccountPaymentErrorMessage, projectBillingAccountResult.isLoading])

    const handleTerminateConfirm = useCallback(async (reason: string): Promise<void> => {
        if (!terminateMember) {
            return
        }

        setIsTerminating(true)

        try {
            await updateEngagementAssignmentStatus(
                engagementId,
                terminateMember.id,
                'TERMINATED',
                reason,
            )
            await engagementResult.mutate()
            setTerminateMember(undefined)
            showSuccessToast('Assignment terminated successfully')
        } catch (error) {
            const message = error instanceof Error
                ? error.message
                : 'Failed to terminate assignment'
            showErrorToast(message)
        } finally {
            setIsTerminating(false)
        }
    }, [engagementId, engagementResult, terminateMember])

    const handleRemoveConfirm = useCallback(async (): Promise<void> => {
        if (!removeMember || isRemoving) {
            return
        }

        setIsRemoving(true)

        try {
            await removeSelectedEngagementAssignment(engagementId, removeMember.id)
            await engagementResult.mutate()
            setRemoveMember(undefined)
            showSuccessToast('Assignment removed. The application is back to Submitted.')
        } catch (error) {
            const message = error instanceof Error
                ? error.message
                : 'Failed to remove assignment'
            showErrorToast(message)
        } finally {
            setIsRemoving(false)
        }
    }, [engagementId, engagementResult, isRemoving, removeMember])

    const handleCompleteConfirm = useCallback(async (): Promise<void> => {
        if (!completeMember) {
            return
        }

        setIsCompleting(true)

        try {
            await updateEngagementAssignmentStatus(
                engagementId,
                completeMember.id,
                'COMPLETED',
            )
            await engagementResult.mutate()
            setCompleteMember(undefined)
            showSuccessToast('Assignment completed successfully')
        } catch (error) {
            const message = error instanceof Error
                ? error.message
                : 'Failed to complete assignment'
            showErrorToast(message)
        } finally {
            setIsCompleting(false)
        }
    }, [completeMember, engagementId, engagementResult])

    const handleAssignmentSave = useCallback(async (
        payload: EditAssignmentPayload,
    ): Promise<void> => {
        if (!editingAssignment) {
            return
        }

        setIsUpdatingAssignment(true)

        try {
            await partiallyUpdateEngagement(
                engagementId,
                buildAssignmentDetailsUpdatePayload(assignments, editingAssignment.id, payload),
            )
            await engagementResult.mutate()
            setEditingAssignment(undefined)
            showSuccessToast('Assignment updated successfully')
        } catch (error) {
            const message = error instanceof Error
                ? error.message
                : 'Failed to update assignment'
            showErrorToast(message)
        } finally {
            setIsUpdatingAssignment(false)
        }
    }, [assignments, editingAssignment, engagementId, engagementResult])

    useEffect(() => {
        hasScrolledToHighlightedAssignment.current = false
    }, [highlightedAssignmentId])

    useEffect(() => {
        if (!highlightedAssignmentId || hasScrolledToHighlightedAssignment.current) {
            return
        }

        const highlightedCard = assignmentCardRefs.current[highlightedAssignmentId]

        if (!highlightedCard) {
            return
        }

        hasScrolledToHighlightedAssignment.current = true
        highlightedCard.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
        })
        highlightedCard.focus({
            preventScroll: true,
        })
    }, [assignments, highlightedAssignmentId])

    if (engagementResult.isLoading || projectResult.isLoading) {
        return (
            <PageWrapper
                backUrl={backUrl}
                breadCrumb={[]}
                pageTitle={pageTitle}
            >
                <LoadingSpinner />
            </PageWrapper>
        )
    }

    if (engagementResult.error) {
        return (
            <PageWrapper
                backUrl={backUrl}
                breadCrumb={[]}
                pageTitle={pageTitle}
            >
                <ErrorMessage
                    message={engagementResult.error.message}
                    onRetry={() => {
                        engagementResult.mutate()
                            .catch(() => undefined)
                    }}
                />
            </PageWrapper>
        )
    }

    return (
        <PageWrapper
            backUrl={backUrl}
            breadCrumb={[]}
            pageTitle={pageTitle}
        >
            <div className={styles.container}>
                <EngagementManagersField
                    canEdit={canManageManagers}
                    engagementId={engagementId}
                    isLoading={engagementManagersResult.isLoading}
                    managers={engagementManagersResult.managers}
                    onChange={refreshEngagementManagers}
                />
                {assignments.length === 0
                    ? <div className={styles.empty}>No assigned members found.</div>
                    : (
                        <div className={styles.list}>
                            {assignments.map(assignment => {
                                const normalizedStatus = normalizeAssignmentStatus(String(assignment.status || ''))
                                const assignedStatus = isAssignedStatus(String(assignment.status || ''))
                                const canEdit = canEditAssignment(String(assignment.status || ''))
                                const selectedStatus = isSelectedStatus(String(assignment.status || ''))
                                const isHighlightedAssignment = String(assignment.id) === highlightedAssignmentId
                                const remarksText = toTrimmedText(assignment.otherRemarks)

                                return (
                                    <article
                                        key={String(assignment.id)}
                                        ref={node => {
                                            assignmentCardRefs.current[String(assignment.id)] = node
                                        }}
                                        className={classNames(
                                            styles.card,
                                            isHighlightedAssignment && styles.cardHighlighted,
                                        )}
                                        tabIndex={-1}
                                    >
                                        <div className={styles.cardHeader}>
                                            <div className={styles.memberHeader}>
                                                <div className={styles.memberHandle}>{assignment.memberHandle || '-'}</div>
                                                <span
                                                    className={classNames(
                                                        styles.statusPill,
                                                        getAssignmentStatusPillClass(normalizedStatus),
                                                    )}
                                                >
                                                    {normalizedStatus || '-'}
                                                </span>
                                            </div>
                                        </div>

                                        <div className={styles.metaGrid}>
                                            <div>
                                                <span className={styles.label}>Other Remarks</span>
                                                <span className={styles.value}>
                                                    {remarksText
                                                        ? (
                                                            <button
                                                                aria-label={`View other remarks for ${assignment.memberHandle || 'member'}`}
                                                                aria-haspopup='dialog'
                                                                className={styles.remarksButton}
                                                                onClick={() => setRemarksAssignment(assignment)}
                                                                title='View other remarks'
                                                                type='button'
                                                            >
                                                                <IconComment
                                                                    aria-hidden='true'
                                                                    className={styles.remarksIcon}
                                                                />
                                                            </button>
                                                        )
                                                        : '-'}
                                                </span>
                                            </div>
                                            <div>
                                                <span className={styles.label}>
                                                    Billing Start Date
                                                    <span aria-hidden='true' className={styles.required}>*</span>
                                                </span>
                                                <span className={styles.value}>{formatDate(assignment.startDate)}</span>
                                            </div>
                                            <div>
                                                <span className={styles.label}>Duration</span>
                                                <span className={styles.value}>{formatAssignmentDurationWeeks(assignment.durationWeeks)}</span>
                                            </div>
                                            <div>
                                                <span className={styles.label}>
                                                    Rate Per Hour
                                                    <span aria-hidden='true' className={styles.required}>*</span>
                                                </span>
                                                <span className={styles.value}>{formatCurrency(assignment.ratePerHour)}</span>
                                            </div>
                                            <div>
                                                <span className={styles.label}>
                                                    Standard Hours Per Day
                                                    <span aria-hidden='true' className={styles.required}>*</span>
                                                </span>
                                                <span className={styles.value}>
                                                    {getAssignmentStandardHoursPerDay(assignment) || '-'}
                                                </span>
                                            </div>
                                            <div>
                                                <span className={styles.label}>
                                                    Payment Cycle
                                                    <span aria-hidden='true' className={styles.required}>*</span>
                                                </span>
                                                <span className={styles.value}>{formatPaymentCycle(assignment.paymentCycle)}</span>
                                            </div>
                                            <div>
                                                <span className={styles.label}>Total Hours</span>
                                                <span className={styles.value}>
                                                    {getAssignmentTotalHours(assignment) ?? '-'}
                                                </span>
                                            </div>
                                            <div>
                                                <span className={styles.label}>Hours Left</span>
                                                <span className={styles.value}>{renderHoursLeft(assignment)}</span>
                                            </div>
                                            <div>
                                                <span className={styles.label}>Candidate Wipro ID</span>
                                                <span className={styles.value}>{assignment.candidateWiproId || '-'}</span>
                                            </div>
                                            <div>
                                                <span className={styles.label}>Wipro ID End Date</span>
                                                <span className={styles.value}>{formatDate(assignment.wiproIdEndDate)}</span>
                                            </div>
                                            <div>
                                                <span className={styles.label}>Source</span>
                                                <span className={styles.value}>{formatAssignmentSource(assignment.source)}</span>
                                            </div>
                                            <div>
                                                <span className={styles.label}>Days Left in Engagement</span>
                                                <span className={styles.value}>
                                                    {formatAssignmentDaysLeftInEngagement(
                                                        assignment.startDate,
                                                        assignment.durationWeeks,
                                                        String(assignment.status || '')
                                                            .trim()
                                                            .toUpperCase() === 'TERMINATED'
                                                            ? assignment.status
                                                            : engagementResult.engagement?.status,
                                                    )}
                                                </span>
                                            </div>
                                        </div>

                                        {assignment.terminationReason
                                            ? (
                                                <div className={styles.terminationReason}>
                                                    <span className={styles.label}>Termination Reason</span>
                                                    <span className={styles.value}>{assignment.terminationReason}</span>
                                                </div>
                                            )
                                            : undefined}

                                        <div className={styles.actions}>
                                            <div className={styles.leftActions}>
                                                <Link
                                                    to={`/projects/${projectId}/engagements/${engagementId}/assignments/${assignment.id}/feedback`}
                                                >
                                                    <Button
                                                        label='Feedback'
                                                        secondary
                                                        size='sm'
                                                    />
                                                </Link>
                                                <Link
                                                    to={`/projects/${projectId}/engagements/${engagementId}/assignments/${assignment.id}/experience`}
                                                >
                                                    <Button
                                                        label='Experience'
                                                        secondary
                                                        size='sm'
                                                    />
                                                </Link>
                                                {hasTimesheet(String(assignment.status || '')) && (
                                                    <a
                                                        href={buildTimesheetUrl(
                                                            engagementId,
                                                            assignment.id,
                                                        )}
                                                        rel='noreferrer'
                                                        target='_blank'
                                                    >
                                                        <Button
                                                            label='View Timesheet'
                                                            secondary
                                                            size='sm'
                                                        />
                                                    </a>
                                                )}
                                                <Button
                                                    label='Show Payment History'
                                                    onClick={() => setHistoryMember(assignment)}
                                                    secondary
                                                    size='sm'
                                                />
                                                {canEdit
                                                    ? (
                                                        <Button
                                                            label='Edit'
                                                            onClick={() => setEditingAssignment(assignment)}
                                                            secondary
                                                            size='sm'
                                                        />
                                                    )
                                                    : undefined}
                                                {assignedStatus
                                                    ? (
                                                        <Button
                                                            label='Pay'
                                                            onClick={() => handlePayClick(assignment)}
                                                            variant='linkblue'
                                                            primary
                                                            size='sm'
                                                        />
                                                    )
                                                    : undefined}
                                            </div>
                                            {assignedStatus
                                                ? (
                                                    <div className={styles.rightActions}>
                                                        <Button
                                                            className={styles.completeButton}
                                                            label='Complete'
                                                            onClick={() => setCompleteMember(assignment)}
                                                            primary
                                                            size='sm'
                                                        />
                                                        <Button
                                                            label='Terminate'
                                                            onClick={() => setTerminateMember(assignment)}
                                                            variant='danger'
                                                            primary
                                                            size='sm'
                                                        />
                                                    </div>
                                                )
                                                : undefined}
                                            {selectedStatus
                                                ? (
                                                    <div className={styles.rightActions}>
                                                        <Button
                                                            label='Remove Assignment'
                                                            onClick={() => setRemoveMember(assignment)}
                                                            variant='danger'
                                                            primary
                                                            size='sm'
                                                        />
                                                    </div>
                                                )
                                                : undefined}
                                        </div>
                                    </article>
                                )
                            })}
                        </div>
                    )}
            </div>

            <PaymentHistoryModal
                assignmentId={historyMember?.id}
                memberHandle={historyMember?.memberHandle}
                onClose={() => setHistoryMember(undefined)}
                open={!!historyMember}
            />

            <PaymentFormModal
                engagementId={engagementId}
                billingAccountId={projectBillingAccountResult.billingAccount?.id
                    || projectResult.project?.billingAccountId}
                billingAccountMarkup={projectBillingAccountResult.billingAccount?.markup}
                engagementName={engagementResult.engagement?.title}
                isSubmitting={isSubmittingPayment}
                member={paymentMember}
                onCancel={() => setPaymentMember(undefined)}
                onConfirm={handlePaymentSubmit}
                open={!!paymentMember}
                projectName={projectResult.project?.name}
            />

            <BaseModal
                buttons={(
                    <div className={styles.modalActions}>
                        <Button
                            label='Close'
                            onClick={() => setRemarksAssignment(undefined)}
                            secondary
                        />
                    </div>
                )}
                onClose={() => setRemarksAssignment(undefined)}
                open={!!remarksAssignment}
                title='Other Remarks'
            >
                <div className={styles.modalContent}>
                    <div className={styles.modalSubtitle}>{remarksAssignment?.memberHandle || '-'}</div>
                    <p className={styles.remarksContent}>
                        {toTrimmedText(remarksAssignment?.otherRemarks)}
                    </p>
                </div>
            </BaseModal>

            <EditAssignmentModal
                assignment={editingAssignment}
                isSubmitting={isUpdatingAssignment}
                onCancel={() => setEditingAssignment(undefined)}
                onConfirm={handleAssignmentSave}
                open={!!editingAssignment}
            />

            <TerminateAssignmentModal
                isProcessing={isTerminating}
                memberHandle={terminateMember?.memberHandle}
                onCancel={() => setTerminateMember(undefined)}
                onConfirm={handleTerminateConfirm}
                open={!!terminateMember}
            />

            {removeMember && (
                <ConfirmationModal
                    confirmButtonDanger
                    confirmDisabled={isRemoving}
                    confirmText={isRemoving ? 'Removing...' : 'Remove Assignment'}
                    message={`Remove the assignment offer for ${removeMember.memberHandle || 'this member'}? `
                        + 'The engagement is removed from their assignments, their application goes back to '
                        + 'Submitted, and they are emailed that the application was revoked.'}
                    onCancel={() => {
                        if (!isRemoving) {
                            setRemoveMember(undefined)
                        }
                    }}
                    onConfirm={() => {
                        handleRemoveConfirm()
                            .catch(() => undefined)
                    }}
                    title='Remove Assignment'
                />
            )}

            <CompleteAssignmentModal
                isProcessing={isCompleting}
                memberHandle={completeMember?.memberHandle}
                onCancel={() => setCompleteMember(undefined)}
                onConfirm={handleCompleteConfirm}
                open={!!completeMember}
            />
        </PageWrapper>
    )
}

export default EngagementPaymentPage
