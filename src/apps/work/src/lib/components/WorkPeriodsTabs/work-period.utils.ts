import { formatApprovedTimesheetWorkPeriod } from '../../utils/approved-timesheet.utils'

/** "Nov 1, 2026 - Nov 7, 2026", or a single date when the period is one day. */
export function formatWorkPeriod(start: string, end: string): string {
    const period = formatApprovedTimesheetWorkPeriod({ workPeriodEnd: end, workPeriodStart: start })

    return start === end ? period.split(' - ')[0] : period
}

/** The month so far: the first of this month to today. The default period of the Work Periods tabs. */
export function getCurrentMonthSoFar(): { fromDate: Date, toDate: Date } {
    const today = new Date()

    return {
        fromDate: new Date(today.getFullYear(), today.getMonth(), 1),
        toDate: new Date(today.getFullYear(), today.getMonth(), today.getDate()),
    }
}
