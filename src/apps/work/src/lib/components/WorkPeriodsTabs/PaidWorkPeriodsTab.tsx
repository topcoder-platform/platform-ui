/* eslint-disable react/jsx-no-bind */

import { FC, useCallback, useEffect, useState } from 'react'

import { TIMESHEETS_PAGE_SIZE } from '../../constants'
import { useFetchPaidWorkPeriods } from '../../hooks'
import { PaidWorkPeriodRow } from '../../models'
import { formatDate } from '../../utils/date.utils'
import { formatCurrency } from '../../utils/payment.utils'
import { toWorkDateString } from '../../utils/timesheet-reminder.utils'
import { ErrorMessage } from '../ErrorMessage'
import { LoadingSpinner } from '../LoadingSpinner'
import { Pagination } from '../Pagination'
import { TimesheetEngagementLink, TimesheetWorkPeriodLink } from '../TimesheetEngagementLink'

import { formatWorkPeriod } from './work-period.utils'
import { WorkPeriodFilters, WorkPeriodTextFilters } from './WorkPeriodFilters'
import styles from './WorkPeriods.module.scss'

/** A missing amount is unknown, not zero, so it shows as a dash. */
function formatAmount(value: number | null): string {
    return value === null || value === undefined ? '-' : formatCurrency(value)
}

const columnLabels = [
    'Engagement Name',
    'Assignee',
    'Work Period',
    'Paid Date',
    'Paid By',
    'Member Payment Amount',
    'Challenge Fee Amount',
]

/** Amount columns, right-aligned like the amounts under them. */
const numericColumnLabels = new Set(['Member Payment Amount', 'Challenge Fee Amount'])

interface PaidWorkPeriodsTabProps {
    /** Leaves out assignments on the test projects the API is configured with. */
    excludeTestProjects?: boolean
}

/**
 * What was paid for which work period: payments made from approved timesheets, over the dates they
 * paid, and payments made from the assignment without timesheets, on the date they were paid.
 */
export const PaidWorkPeriodsTab: FC<PaidWorkPeriodsTabProps> = (props: PaidWorkPeriodsTabProps) => {
    const excludeTestProjects = props.excludeTestProjects === true
    const [textFilters, setTextFilters] = useState<WorkPeriodTextFilters>({ assignee: '', engagement: '' })
    const [fromDate, setFromDate] = useState<Date | undefined>()
    const [toDate, setToDate] = useState<Date | undefined>()
    const [page, setPage] = useState<number>(1)
    const [perPage, setPerPage] = useState<number>(TIMESHEETS_PAGE_SIZE)

    const fromDateFilter = fromDate ? toWorkDateString(fromDate) : undefined
    const toDateFilter = toDate ? toWorkDateString(toDate) : undefined
    const isRangeInverted = !!fromDateFilter && !!toDateFilter && toDateFilter < fromDateFilter

    const handleTextFiltersChange = useCallback((filters: WorkPeriodTextFilters): void => {
        setTextFilters(current => (
            current.assignee === filters.assignee && current.engagement === filters.engagement
                ? current
                : filters
        ))
    }, [])

    useEffect(() => {
        setPage(1)
    }, [excludeTestProjects, fromDateFilter, textFilters, toDateFilter])

    const result = useFetchPaidWorkPeriods(
        {
            assignee: textFilters.assignee || undefined,
            engagement: textFilters.engagement || undefined,
            excludeTestProjects,
            fromDate: fromDateFilter,
            page,
            perPage,
            toDate: toDateFilter,
        },
        !isRangeInverted,
    )
    const rows = result.data?.data ?? []
    const totalCount = result.data?.meta.totalCount ?? 0

    function renderRow(row: PaidWorkPeriodRow): JSX.Element {
        const workPeriod = formatWorkPeriod(row.workPeriodStart, row.workPeriodEnd)

        return (
            <tr key={row.id}>
                <td className={styles.engagementTitle}>
                    <TimesheetEngagementLink
                        engagementId={row.engagementId}
                        engagementTitle={row.engagementTitle}
                        projectId={row.projectId}
                    />
                </td>
                <td className={styles.memberHandle}>{row.assigneeHandle || '-'}</td>
                <td className={styles.noWrap}>
                    {/* A payment made without timesheets has no timesheet to open. */}
                    {row.source === 'TIMESHEET'
                        ? (
                            <TimesheetWorkPeriodLink
                                assignmentId={row.assignmentId}
                                engagementId={row.engagementId}
                                status='APPROVED'
                                workPeriod={workPeriod}
                            />
                        )
                        : workPeriod}
                </td>
                <td className={styles.noWrap}>{formatDate(row.paidAt)}</td>
                <td>{row.paidByHandle || '-'}</td>
                <td className={styles.numeric}>{formatAmount(row.memberPaymentAmount)}</td>
                <td className={styles.numeric}>{formatAmount(row.challengeFee)}</td>
            </tr>
        )
    }

    function renderTable(): JSX.Element {
        if (isRangeInverted) {
            return <ErrorMessage message='The to date cannot be earlier than the from date.' />
        }

        if (result.error) {
            return (
                <ErrorMessage
                    message={result.error.message}
                    onRetry={() => {
                        result.mutate()
                            .catch(() => undefined)
                    }}
                />
            )
        }

        if (result.isLoading) {
            return <LoadingSpinner />
        }

        return (
            <div className={styles.tableWrap}>
                <table className={styles.table}>
                    <thead>
                        <tr>
                            {columnLabels.map(label => (
                                <th
                                    className={numericColumnLabels.has(label) ? styles.numeric : undefined}
                                    key={label}
                                >
                                    {label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.length
                            ? rows.map(renderRow)
                            : (
                                <tr>
                                    <td className={styles.emptyRow} colSpan={columnLabels.length}>
                                        No payments were made for this work period.
                                    </td>
                                </tr>
                            )}
                    </tbody>
                </table>
            </div>
        )
    }

    return (
        <div className={styles.container}>
            <WorkPeriodFilters
                fromDate={fromDate}
                idPrefix='work-paid-work-periods'
                onFromDateChange={setFromDate}
                onTextFiltersChange={handleTextFiltersChange}
                onToDateChange={setToDate}
                toDate={toDate}
            />

            {result.data && !result.data.financeAvailable && (
                <p className={styles.notice} role='status'>
                    Payment details are unavailable right now: amounts are missing, and payments made
                    without timesheets are not listed.
                </p>
            )}

            {renderTable()}

            {totalCount > 0 && !result.error && !isRangeInverted && (
                <Pagination
                    page={page}
                    perPage={perPage}
                    total={totalCount}
                    itemLabel='payments'
                    onPageChange={setPage}
                    onPerPageChange={nextPerPage => {
                        setPerPage(nextPerPage)
                        setPage(1)
                    }}
                />
            )}
        </div>
    )
}

export default PaidWorkPeriodsTab
