/* eslint-disable react/jsx-no-bind */

import { FC, useCallback, useEffect, useMemo, useState } from 'react'

import { TIMESHEETS_PAGE_SIZE } from '../../constants'
import { useFetchPaidWorkPeriods } from '../../hooks'
import { PaidWorkPeriodRow } from '../../models'
import { formatDate } from '../../utils/date.utils'
import { formatCurrency } from '../../utils/payment.utils'
import { toWorkDateString } from '../../utils/timesheet-reminder.utils'
import { getWorkPeriodRangeError } from '../../utils/work-period-range.utils'
import { ErrorMessage } from '../ErrorMessage'
import { LoadingSpinner } from '../LoadingSpinner'
import { Pagination } from '../Pagination'
import { TimesheetEngagementLink, TimesheetWorkPeriodLink } from '../TimesheetEngagementLink'

import { formatWorkPeriod, getCurrentMonthSoFar } from './work-period.utils'
import { WorkPeriodFilters, WorkPeriodTextFilters } from './WorkPeriodFilters'
import styles from './WorkPeriods.module.scss'

/** A missing amount is unknown, not zero, so it shows as a dash. */
function formatAmount(value: number | null | undefined): string {
    return value === null || value === undefined ? '-' : formatCurrency(value)
}

/**
 * The member payment and challenge fee of a row together, unknown only when both are. Summed in
 * cents, like the totals, so the column does not pick up floating point drift.
 */
function getRowTotal(row: PaidWorkPeriodRow): number | undefined {
    if (row.memberPaymentAmount === null && row.challengeFee === null) {
        return undefined
    }

    return (Math.round((row.memberPaymentAmount ?? 0) * 100) + Math.round((row.challengeFee ?? 0) * 100)) / 100
}

const TOTAL_LABEL = 'Total Member Payments & Challenge Fees'

const columnLabels = [
    'Engagement Name',
    'Assignee',
    'Work Period',
    'Paid Date',
    'Paid By',
    'Member Payment Amount',
    'Challenge Fee Amount',
    TOTAL_LABEL,
]

/** Amount columns, right-aligned like the amounts under them. */
const numericColumnLabels = new Set(['Member Payment Amount', 'Challenge Fee Amount', TOTAL_LABEL])

interface PaidWorkPeriodsTabProps {
    /** Leaves out assignments on the test projects the API is configured with. */
    excludeTestProjects?: boolean
}

/**
 * What was paid for which work period: payments made from approved timesheets, over the dates they
 * paid, and payments made from the assignment without timesheets, on the date they were paid. It
 * opens on the month so far; with a paid date range too, rows matching either range are listed.
 */
export const PaidWorkPeriodsTab: FC<PaidWorkPeriodsTabProps> = (props: PaidWorkPeriodsTabProps) => {
    const excludeTestProjects = props.excludeTestProjects === true
    const [textFilters, setTextFilters] = useState<WorkPeriodTextFilters>({ assignee: '', engagement: '' })
    // Opens on the month so far, like the Summary tab.
    const defaultPeriod = useMemo(getCurrentMonthSoFar, [])
    const [fromDate, setFromDate] = useState<Date | undefined>(defaultPeriod.fromDate)
    const [toDate, setToDate] = useState<Date | undefined>(defaultPeriod.toDate)
    const [paidFromDate, setPaidFromDate] = useState<Date | undefined>()
    const [paidToDate, setPaidToDate] = useState<Date | undefined>()
    const [page, setPage] = useState<number>(1)
    const [perPage, setPerPage] = useState<number>(TIMESHEETS_PAGE_SIZE)

    const fromDateFilter = fromDate ? toWorkDateString(fromDate) : undefined
    const toDateFilter = toDate ? toWorkDateString(toDate) : undefined
    const paidFromDateFilter = paidFromDate ? toWorkDateString(paidFromDate) : undefined
    const paidToDateFilter = paidToDate ? toWorkDateString(paidToDate) : undefined
    const rangeError = getWorkPeriodRangeError(fromDate, toDate)
        ?? getWorkPeriodRangeError(paidFromDate, paidToDate, 'paid date range')

    const handleTextFiltersChange = useCallback((filters: WorkPeriodTextFilters): void => {
        setTextFilters(current => (
            current.assignee === filters.assignee && current.engagement === filters.engagement
                ? current
                : filters
        ))
    }, [])

    useEffect(() => {
        setPage(1)
    }, [excludeTestProjects, fromDateFilter, paidFromDateFilter, paidToDateFilter, textFilters, toDateFilter])

    const result = useFetchPaidWorkPeriods(
        {
            assignee: textFilters.assignee || undefined,
            engagement: textFilters.engagement || undefined,
            excludeTestProjects,
            fromDate: fromDateFilter,
            page,
            paidFromDate: paidFromDateFilter,
            paidToDate: paidToDateFilter,
            perPage,
            toDate: toDateFilter,
        },
        !rangeError,
    )
    const rows = result.data?.data ?? []
    const totalCount = result.data?.meta.totalCount ?? 0
    const totals = result.data?.totals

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
                <td className={styles.numeric}>{formatAmount(getRowTotal(row))}</td>
            </tr>
        )
    }

    function renderTable(): JSX.Element {
        if (rangeError) {
            return <ErrorMessage message={rangeError} />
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
            <>
                {renderTotals()}
                {renderRows()}
            </>
        )
    }

    // Over every row the filters match, on all pages. Unknown while finance cannot be read.
    function renderTotals(): JSX.Element {
        const stats = [
            { label: 'Total Member Payments', value: totals?.memberPaymentAmount },
            { label: 'Total Challenge Fees', value: totals?.challengeFee },
            { label: TOTAL_LABEL, value: totals?.total },
        ]

        return (
            <dl className={styles.totals} aria-label='Totals'>
                {stats.map(stat => (
                    <div className={styles.totalItem} key={stat.label}>
                        <dt>{stat.label}</dt>
                        <dd>{formatAmount(stat.value)}</dd>
                    </div>
                ))}
            </dl>
        )
    }

    function renderRows(): JSX.Element {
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
                onPaidFromDateChange={setPaidFromDate}
                onPaidToDateChange={setPaidToDate}
                onTextFiltersChange={handleTextFiltersChange}
                onToDateChange={setToDate}
                paidFromDate={paidFromDate}
                paidToDate={paidToDate}
                toDate={toDate}
            />

            {result.data && !result.data.financeAvailable && (
                <p className={styles.notice} role='status'>
                    Payment details are unavailable right now: amounts are missing, and payments made
                    without timesheets are not listed.
                </p>
            )}

            {renderTable()}

            {totalCount > 0 && !result.error && !rangeError && (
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
