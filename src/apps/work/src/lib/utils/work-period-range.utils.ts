/** The longest work period any Work Periods tab filters on. */
export const WORK_PERIOD_MAX_DAYS = 45

const DAY_IN_MS = 24 * 60 * 60 * 1000

/**
 * Why a work period filter cannot be used, or undefined when it can. Either date may be left out;
 * the span is only checked once both are picked. Tabs that need both dates check that themselves.
 *
 * @param fromDate first day of the period.
 * @param toDate last day of the period.
 * @param rangeLabel what the range is, for the too-long message; the work period by default.
 * @returns the message to show in place of the list, or undefined.
 */
export function getWorkPeriodRangeError(
    fromDate?: Date,
    toDate?: Date,
    rangeLabel: string = 'work period',
): string | undefined {
    if (!fromDate || !toDate) {
        return undefined
    }

    if (toDate.getTime() < fromDate.getTime()) {
        return 'The to date cannot be earlier than the from date.'
    }

    // Rounded, so a daylight saving change inside the period does not shift the day count.
    if (Math.round((toDate.getTime() - fromDate.getTime()) / DAY_IN_MS) + 1 > WORK_PERIOD_MAX_DAYS) {
        return `The ${rangeLabel} cannot span more than ${WORK_PERIOD_MAX_DAYS} days.`
    }

    return undefined
}
