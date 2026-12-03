/* eslint-disable react/jsx-no-bind */

import {
    FC,
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react'

import {
    BaseModal,
    Button,
} from '~/libs/ui'

import {
    StartDateTimeInput,
} from '../../../../lib/components/form'
import {
    ASSIGNMENT_SOURCES,
    ASSIGNMENT_SOURCE_LABELS,
} from '../../../../lib/constants'
import {
    ASSIGNMENT_DURATION_WEEKS_MAX_DECIMAL_PLACES,
    calculateAssignmentRatePerWeek,
    calculateAssignmentTotalHours,
    deserializeTentativeAssignmentDate,
    sanitizePositiveNumericInput,
    serializeTentativeAssignmentDate,
    toPositiveNumber,
    toPositiveNumberWithMaxDecimalPlaces,
} from '../../../../lib/utils'

import styles from './AssignmentDetailsModal.module.scss'

export interface AssignmentDetailsFormValue {
    agreementRate: string
    candidateWiproId?: string
    durationWeeks: string
    memberHandle: string
    otherRemarks?: string
    paymentCycle: string
    ratePerHour: string
    source?: string
    startDate: string
    standardHoursPerDay: string
    standardHoursPerWeek: string
    totalHours?: string
    wiproIdEndDate?: string
}

interface AssignmentDetailsModalProps {
    initialValue?: AssignmentDetailsFormValue
    memberHandle?: string
    onCancel: () => void
    onSave: (data: AssignmentDetailsFormValue) => void
    open: boolean
}

interface ValidationErrors {
    durationWeeks?: string
    paymentCycle?: string
    ratePerHour?: string
    startDate?: string
    standardHoursPerDay?: string
    totalHours?: string
}

export const AssignmentDetailsModal: FC<AssignmentDetailsModalProps> = (
    props: AssignmentDetailsModalProps,
) => {
    const [candidateWiproId, setCandidateWiproId] = useState<string>(
        props.initialValue?.candidateWiproId || '',
    )
    const [durationWeeks, setDurationWeeks] = useState<string>(props.initialValue?.durationWeeks || '')
    const [errors, setErrors] = useState<ValidationErrors>({})
    const [otherRemarks, setOtherRemarks] = useState<string>(props.initialValue?.otherRemarks || '')
    const [paymentCycle, setPaymentCycle] = useState<string>(props.initialValue?.paymentCycle || 'WEEKLY')
    const [ratePerHour, setRatePerHour] = useState<string>(props.initialValue?.ratePerHour || '')
    const [source, setSource] = useState<string>(props.initialValue?.source || '')
    const [startDate, setStartDate] = useState<Date | undefined>(
        deserializeTentativeAssignmentDate(props.initialValue?.startDate),
    )
    const [standardHoursPerDay, setStandardHoursPerDay] = useState<string>(
        props.initialValue?.standardHoursPerDay || '',
    )
    const [totalHours, setTotalHours] = useState<string>(props.initialValue?.totalHours || '')
    const [wiproIdEndDate, setWiproIdEndDate] = useState<Date | undefined>(
        deserializeTentativeAssignmentDate(props.initialValue?.wiproIdEndDate),
    )

    const agreementRate = useMemo(
        () => {
            const parsedStandardHoursPerDay = toPositiveNumberWithMaxDecimalPlaces(
                standardHoursPerDay,
                2,
            )

            if (parsedStandardHoursPerDay === undefined) {
                return ''
            }

            return calculateAssignmentRatePerWeek(ratePerHour, parsedStandardHoursPerDay * 5)
        },
        [ratePerHour, standardHoursPerDay],
    )

    useEffect(() => {
        if (!props.open) {
            return
        }

        setCandidateWiproId(props.initialValue?.candidateWiproId || '')
        setDurationWeeks(props.initialValue?.durationWeeks || '')
        setPaymentCycle(props.initialValue?.paymentCycle || 'WEEKLY')
        setRatePerHour(props.initialValue?.ratePerHour || '')
        setSource(props.initialValue?.source || '')
        setStartDate(deserializeTentativeAssignmentDate(props.initialValue?.startDate))
        setStandardHoursPerDay(props.initialValue?.standardHoursPerDay || '')
        setTotalHours(props.initialValue?.totalHours || '')
        setWiproIdEndDate(deserializeTentativeAssignmentDate(props.initialValue?.wiproIdEndDate))
        setOtherRemarks(props.initialValue?.otherRemarks || '')
        setErrors({})
    }, [props.initialValue, props.open])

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

    const handleSave = useCallback((): void => {
        const nextErrors: ValidationErrors = {}
        const parsedDurationWeeks = toPositiveNumberWithMaxDecimalPlaces(
            durationWeeks,
            ASSIGNMENT_DURATION_WEEKS_MAX_DECIMAL_PLACES,
        )
        const parsedRatePerHour = toPositiveNumber(ratePerHour)
        const parsedStandardHoursPerDay = toPositiveNumberWithMaxDecimalPlaces(
            standardHoursPerDay,
            2,
        )
        const normalizedPaymentCycle = String(paymentCycle || 'WEEKLY')
            .trim()
            .toUpperCase()
        // Optional: blank means no total is tracked, so hours left stays blank too.
        const parsedTotalHours = totalHours.trim()
            ? toPositiveNumberWithMaxDecimalPlaces(totalHours, 2)
            : undefined

        if (!startDate) {
            nextErrors.startDate = 'Billing start date is required.'
        }

        if (totalHours.trim() && parsedTotalHours === undefined) {
            nextErrors.totalHours = 'Total hours must be a positive number with up to 2 decimal places.'
        }

        if (parsedDurationWeeks === undefined) {
            nextErrors.durationWeeks = 'Duration must be a positive number of weeks with up to 2 decimal places.'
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
            || parsedDurationWeeks === undefined
            || parsedRatePerHour === undefined
            || parsedStandardHoursPerDay === undefined
        ) {
            return
        }

        props.onSave({
            agreementRate,
            candidateWiproId: candidateWiproId.trim() || undefined,
            durationWeeks: String(parsedDurationWeeks),
            memberHandle: props.memberHandle || '',
            otherRemarks: otherRemarks.trim() || undefined,
            paymentCycle: normalizedPaymentCycle,
            ratePerHour: parsedRatePerHour.toString(),
            source: source.trim() || undefined,
            standardHoursPerDay: String(parsedStandardHoursPerDay),
            standardHoursPerWeek: String(Number((parsedStandardHoursPerDay * 5).toFixed(2))),
            startDate: serializeTentativeAssignmentDate(startDate),
            totalHours: parsedTotalHours === undefined ? undefined : String(parsedTotalHours),
            wiproIdEndDate: wiproIdEndDate
                ? serializeTentativeAssignmentDate(wiproIdEndDate)
                : undefined,
        })
    }, [
        agreementRate,
        candidateWiproId,
        durationWeeks,
        otherRemarks,
        paymentCycle,
        props,
        ratePerHour,
        source,
        standardHoursPerDay,
        startDate,
        totalHours,
        wiproIdEndDate,
    ])

    return (
        <BaseModal
            open={props.open}
            onClose={props.onCancel}
            title='Assign Member'
            size='lg'
            buttons={(
                <div className={styles.actions}>
                    <Button
                        label='Cancel'
                        onClick={props.onCancel}
                        secondary
                    />
                    <Button
                        label='Save'
                        onClick={handleSave}
                        primary
                    />
                </div>
            )}
        >
            <div className={styles.content}>
                <div className={styles.memberRow}>
                    <span className={styles.label}>Member</span>
                    <span className={styles.value}>{props.memberHandle || '-'}</span>
                </div>

                <div className={styles.fieldRow}>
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
                        ? <p className={styles.error}>{errors.startDate}</p>
                        : undefined}
                </div>

                <div className={styles.fieldRow}>
                    <label className={styles.label} htmlFor='assignment-duration-weeks'>
                        Duration (Weeks) *
                    </label>
                    <input
                        id='assignment-duration-weeks'
                        className={styles.input}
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
                        ? <p className={styles.error}>{errors.durationWeeks}</p>
                        : undefined}
                </div>

                <div className={styles.fieldRow}>
                    <label className={styles.label} htmlFor='assignment-rate-per-hour'>
                        Rate per hour *
                    </label>
                    <input
                        id='assignment-rate-per-hour'
                        className={styles.input}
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
                        ? <p className={styles.error}>{errors.ratePerHour}</p>
                        : undefined}
                </div>

                <div className={styles.fieldRow}>
                    <label className={styles.label} htmlFor='assignment-standard-hours'>
                        Standard hours per day *
                    </label>
                    <input
                        id='assignment-standard-hours'
                        className={styles.input}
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
                        ? <p className={styles.error}>{errors.standardHoursPerDay}</p>
                        : undefined}
                </div>

                <div className={styles.fieldRow}>
                    <label className={styles.label} htmlFor='assignment-total-hours'>
                        Total hours
                    </label>
                    <input
                        id='assignment-total-hours'
                        className={styles.input}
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
                        ? <p className={styles.error}>{errors.totalHours}</p>
                        : undefined}
                </div>

                <div className={styles.fieldRow}>
                    <label className={styles.label} htmlFor='assignment-payment-cycle'>
                        Payment cycle *
                    </label>
                    <select
                        id='assignment-payment-cycle'
                        className={styles.input}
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
                        ? <p className={styles.error}>{errors.paymentCycle}</p>
                        : undefined}
                </div>

                <div className={styles.fieldRow}>
                    <label className={styles.label} htmlFor='assignment-remarks'>
                        Other remarks
                    </label>
                    <textarea
                        id='assignment-remarks'
                        className={styles.textarea}
                        onChange={event => setOtherRemarks(event.target.value)}
                        rows={3}
                        value={otherRemarks}
                    />
                </div>

                <div className={styles.fieldRow}>
                    <label className={styles.label} htmlFor='assignment-candidate-wipro-id'>
                        Candidate Wipro ID
                    </label>
                    <input
                        id='assignment-candidate-wipro-id'
                        className={styles.input}
                        onChange={event => setCandidateWiproId(event.target.value)}
                        type='text'
                        value={candidateWiproId}
                    />
                </div>

                <div className={styles.fieldRow}>
                    <StartDateTimeInput
                        label='Wipro ID End Date'
                        onChange={value => setWiproIdEndDate(value || undefined)}
                        preventOpenOnFocus
                        showTimeSelect={false}
                        showTimezone={false}
                        value={wiproIdEndDate}
                    />
                </div>

                <div className={styles.fieldRow}>
                    <label className={styles.label} htmlFor='assignment-source'>
                        Source
                    </label>
                    <select
                        id='assignment-source'
                        className={styles.input}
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

export default AssignmentDetailsModal
