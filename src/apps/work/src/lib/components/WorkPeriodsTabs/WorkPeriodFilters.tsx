import { ChangeEvent, FC, useEffect, useState } from 'react'

import { IconOutline, InputDatePicker } from '~/libs/ui'

import styles from './WorkPeriods.module.scss'

const FILTER_DEBOUNCE_MS = 300

export interface WorkPeriodTextFilters {
    assignee: string
    engagement: string
}

interface WorkPeriodFiltersProps {
    /** Used to give the inputs ids of their own on each tab. */
    idPrefix: string
    fromDate?: Date
    toDate?: Date
    /** Called with trimmed values once typing pauses. */
    onTextFiltersChange: (filters: WorkPeriodTextFilters) => void
    onFromDateChange: (date: Date | undefined) => void
    onToDateChange: (date: Date | undefined) => void
    /** Paid Date From and To are shown only when the tab handles them. */
    paidFromDate?: Date
    paidToDate?: Date
    onPaidFromDateChange?: (date: Date | undefined) => void
    onPaidToDateChange?: (date: Date | undefined) => void
}

/**
 * Engagement name, assignee and work period filters, shared by the Work Periods tabs, and the paid
 * date filters of the tabs that have them.
 */
export const WorkPeriodFilters: FC<WorkPeriodFiltersProps> = (props: WorkPeriodFiltersProps) => {
    const onTextFiltersChange = props.onTextFiltersChange
    const [engagementInput, setEngagementInput] = useState<string>('')
    const [assigneeInput, setAssigneeInput] = useState<string>('')

    useEffect(() => {
        const timeout = setTimeout(() => {
            onTextFiltersChange({
                assignee: assigneeInput.trim(),
                engagement: engagementInput.trim(),
            })
        }, FILTER_DEBOUNCE_MS)

        return () => clearTimeout(timeout)
    }, [assigneeInput, engagementInput, onTextFiltersChange])

    function handleEngagementChange(event: ChangeEvent<HTMLInputElement>): void {
        setEngagementInput(event.target.value)
    }

    function handleAssigneeChange(event: ChangeEvent<HTMLInputElement>): void {
        setAssigneeInput(event.target.value)
    }

    function handleFromDateChange(date: Date | null): void {
        props.onFromDateChange(date ?? undefined)
    }

    function handleToDateChange(date: Date | null): void {
        props.onToDateChange(date ?? undefined)
    }

    function handlePaidFromDateChange(date: Date | null): void {
        props.onPaidFromDateChange?.(date ?? undefined)
    }

    function handlePaidToDateChange(date: Date | null): void {
        props.onPaidToDateChange?.(date ?? undefined)
    }

    const showPaidDates = !!props.onPaidFromDateChange && !!props.onPaidToDateChange

    return (
        <div className={styles.filters}>
            <div className={styles.filterField}>
                <label htmlFor={`${props.idPrefix}-engagement`}>Engagement name</label>
                <div className={styles.searchInputWrap}>
                    <IconOutline.SearchIcon className={styles.searchIcon} />
                    <input
                        id={`${props.idPrefix}-engagement`}
                        className={styles.searchInput}
                        onChange={handleEngagementChange}
                        placeholder='Search by engagement name'
                        type='text'
                        value={engagementInput}
                    />
                </div>
            </div>

            <div className={styles.filterField}>
                <label htmlFor={`${props.idPrefix}-assignee`}>Assignee</label>
                <div className={styles.searchInputWrap}>
                    <IconOutline.SearchIcon className={styles.searchIcon} />
                    <input
                        id={`${props.idPrefix}-assignee`}
                        className={styles.searchInput}
                        onChange={handleAssigneeChange}
                        placeholder='Search by assignee handle'
                        type='text'
                        value={assigneeInput}
                    />
                </div>
            </div>

            <div className={styles.filterField}>
                <InputDatePicker
                    className={styles.datePicker}
                    classNameWrapper={styles.datePickerWrapper}
                    date={props.fromDate}
                    disabled={false}
                    isClearable
                    label='Work period from'
                    maxDate={props.toDate}
                    onChange={handleFromDateChange}
                />
            </div>

            <div className={styles.filterField}>
                <InputDatePicker
                    className={styles.datePicker}
                    classNameWrapper={styles.datePickerWrapper}
                    date={props.toDate}
                    disabled={false}
                    isClearable
                    label='Work period to'
                    minDate={props.fromDate}
                    onChange={handleToDateChange}
                />
            </div>

            {showPaidDates && (
                <>
                    <div className={styles.filterField}>
                        <InputDatePicker
                            className={styles.datePicker}
                            classNameWrapper={styles.datePickerWrapper}
                            date={props.paidFromDate}
                            disabled={false}
                            isClearable
                            label='Paid date from'
                            maxDate={props.paidToDate}
                            onChange={handlePaidFromDateChange}
                        />
                    </div>

                    <div className={styles.filterField}>
                        <InputDatePicker
                            className={styles.datePicker}
                            classNameWrapper={styles.datePickerWrapper}
                            date={props.paidToDate}
                            disabled={false}
                            isClearable
                            label='Paid date to'
                            minDate={props.paidFromDate}
                            onChange={handlePaidToDateChange}
                        />
                    </div>
                </>
            )}
        </div>
    )
}

export default WorkPeriodFilters
