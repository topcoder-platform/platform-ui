import { formatApprovedTimesheetWorkPeriod } from '../../utils/approved-timesheet.utils'

/** "Nov 1, 2026 - Nov 7, 2026", or a single date when the period is one day. */
export function formatWorkPeriod(start: string, end: string): string {
    const period = formatApprovedTimesheetWorkPeriod({ workPeriodEnd: end, workPeriodStart: start })

    return start === end ? period.split(' - ')[0] : period
}
