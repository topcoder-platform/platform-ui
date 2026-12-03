/* eslint-disable react/jsx-no-bind */

import { FC, Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import classNames from 'classnames'

import { TIMESHEETS_PAGE_SIZE } from '../../constants'
import { useFetchWorkPeriodSummary } from '../../hooks'
import { WorkPeriodStatus, WorkPeriodSummaryRow } from '../../models'
import { toWorkDateString } from '../../utils/timesheet-reminder.utils'
import { ErrorMessage } from '../ErrorMessage'
import { LoadingSpinner } from '../LoadingSpinner'
import { Pagination } from '../Pagination'
import { TimesheetEngagementLink, TimesheetWorkPeriodLink } from '../TimesheetEngagementLink'

import { formatWorkPeriod } from './work-period.utils'
import { WorkPeriodFilters, WorkPeriodTextFilters } from './WorkPeriodFilters'
import styles from './WorkPeriods.module.scss'

/** Matches the API's limit: the summary is worked out day by day. */
const MAX_PERIOD_DAYS = 93
const DAY_IN_MS = 24 * 60 * 60 * 1000

const STATUS_LABELS: Record<WorkPeriodStatus, string> = {
    APPROVED: 'Approved',
    NOT_SUBMITTED: 'Not Submitted',
    PAID: 'Paid',
    PENDING_APPROVAL: 'Pending Approval',
}

const STATUS_CLASSES: Record<WorkPeriodStatus, string> = {
    APPROVED: styles.statusApproved,
    NOT_SUBMITTED: styles.statusNotSubmitted,
    PAID: styles.statusPaid,
    PENDING_APPROVAL: styles.statusPending,
}

const columnLabels = ['Assignee', 'Work Period', 'Status']

/** The month so far: the first of this month to today. */
function getCurrentMonthSoFar(): { fromDate: Date, toDate: Date } {
    const today = new Date()

    return {
        fromDate: new Date(today.getFullYear(), today.getMonth(), 1),
        toDate: new Date(today.getFullYear(), today.getMonth(), today.getDate()),
    }
}

function getPeriodError(fromDate?: Date, toDate?: Date): string | undefined {
    if (!fromDate || !toDate) {
        return 'Select the work period to view data.'
    }

    if (toDate.getTime() < fromDate.getTime()) {
        return 'The to date cannot be earlier than the from date.'
    }

    if (Math.round((toDate.getTime() - fromDate.getTime()) / DAY_IN_MS) + 1 > MAX_PERIOD_DAYS) {
        return `The work period cannot span more than ${MAX_PERIOD_DAYS} days.`
    }

    return undefined
}

interface EngagementGroup {
    engagementId: string
    engagementTitle: string
    projectId: string
    rows: WorkPeriodSummaryRow[]
}

/** Consecutive rows of one engagement, in the order the API sorted them. */
function groupByEngagement(rows: WorkPeriodSummaryRow[]): EngagementGroup[] {
    return rows.reduce<EngagementGroup[]>((groups, row) => {
        const current = groups[groups.length - 1]

        if (current && current.engagementId === row.engagementId) {
            current.rows.push(row)
        } else {
            groups.push({
                engagementId: row.engagementId,
                engagementTitle: row.engagementTitle,
                projectId: row.projectId,
                rows: [row],
            })
        }

        return groups
    }, [])
}

interface WorkPeriodSummaryTabProps {
    /** Leaves out assignments on the test projects the API is configured with. */
    excludeTestProjects?: boolean
}

/**
 * Where each assignment stands over a work period, grouped by engagement: which days are paid,
 * approved, waiting for approval, or not submitted yet.
 */
export const WorkPeriodSummaryTab: FC<WorkPeriodSummaryTabProps> = (props: WorkPeriodSummaryTabProps) => {
    const excludeTestProjects = props.excludeTestProjects === true
    const defaultPeriod = useMemo(getCurrentMonthSoFar, [])
    const [textFilters, setTextFilters] = useState<WorkPeriodTextFilters>({ assignee: '', engagement: '' })
    const [fromDate, setFromDate] = useState<Date | undefined>(defaultPeriod.fromDate)
    const [toDate, setToDate] = useState<Date | undefined>(defaultPeriod.toDate)
    const [page, setPage] = useState<number>(1)
    const [perPage, setPerPage] = useState<number>(TIMESHEETS_PAGE_SIZE)

    const periodError = getPeriodError(fromDate, toDate)
    const fromDateFilter = fromDate ? toWorkDateString(fromDate) : undefined
    const toDateFilter = toDate ? toWorkDateString(toDate) : undefined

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

    const result = useFetchWorkPeriodSummary(
        {
            assignee: textFilters.assignee || undefined,
            engagement: textFilters.engagement || undefined,
            excludeTestProjects,
            fromDate: fromDateFilter,
            page,
            perPage,
            toDate: toDateFilter,
        },
        !periodError,
    )
    const groups = useMemo(() => groupByEngagement(result.data?.data ?? []), [result.data])
    const totalCount = result.data?.meta.totalCount ?? 0

    function renderAssignment(row: WorkPeriodSummaryRow): JSX.Element[] {
        return row.periods.map((period, index) => (
            <tr key={`${row.id}-${period.start}`}>
                <td className={styles.memberHandle}>{index === 0 ? row.assigneeHandle || '-' : ''}</td>
                <td className={styles.noWrap}>
                    <TimesheetWorkPeriodLink
                        assignmentId={row.assignmentId}
                        engagementId={row.engagementId}
                        workPeriod={formatWorkPeriod(period.start, period.end)}
                    />
                </td>
                <td>
                    <span className={classNames(styles.statusPill, STATUS_CLASSES[period.status])}>
                        {STATUS_LABELS[period.status]}
                    </span>
                </td>
            </tr>
        ))
    }

    function renderTable(): JSX.Element {
        if (periodError) {
            return <ErrorMessage message={periodError} />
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
                            {columnLabels.map(label => <th key={label}>{label}</th>)}
                        </tr>
                    </thead>
                    <tbody>
                        {groups.length
                            ? groups.map(group => (
                                <Fragment key={group.engagementId}>
                                    <tr className={styles.groupRow}>
                                        <th colSpan={columnLabels.length} scope='rowgroup'>
                                            <TimesheetEngagementLink
                                                engagementId={group.engagementId}
                                                engagementTitle={group.engagementTitle}
                                                projectId={group.projectId}
                                            />
                                        </th>
                                    </tr>
                                    {group.rows.flatMap(renderAssignment)}
                                </Fragment>
                            ))
                            : (
                                <tr>
                                    <td className={styles.emptyRow} colSpan={columnLabels.length}>
                                        No assignments cover this work period.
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
                idPrefix='work-work-period-summary'
                onFromDateChange={setFromDate}
                onTextFiltersChange={handleTextFiltersChange}
                onToDateChange={setToDate}
                toDate={toDate}
            />

            {renderTable()}

            {totalCount > 0 && !result.error && !periodError && (
                <Pagination
                    page={page}
                    perPage={perPage}
                    total={totalCount}
                    itemLabel='assignments'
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

export default WorkPeriodSummaryTab
