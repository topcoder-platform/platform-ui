/**
 * Helpers for the engagement assignment duration, which is captured in weeks.
 *
 * Assignments used to store `durationMonths` (whole months). The engagements API
 * now returns `durationWeeks` (up to 2 decimals); legacy month values are still
 * converted on read while older responses are around.
 */

export const ASSIGNMENT_WORKING_DAYS_PER_WEEK = 5
export const ASSIGNMENT_DURATION_WEEKS_MAX_DECIMAL_PLACES = 2

function roundToTwoDecimals(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100
}

function toFinitePositiveNumber(value: unknown): number | undefined {
    if (value === undefined || value === null || value === '') {
        return undefined
    }

    const parsed = Number(value)

    return Number.isFinite(parsed) && parsed > 0
        ? parsed
        : undefined
}

/**
 * Converts a legacy assignment duration in months into weeks.
 *
 * @param durationMonths legacy duration in months.
 * @returns weeks rounded to 2 decimals (`months * 52 / 12`), or `undefined` when invalid.
 */
export function convertAssignmentDurationMonthsToWeeks(durationMonths: unknown): number | undefined {
    const months = toFinitePositiveNumber(durationMonths)

    return months === undefined
        ? undefined
        : roundToTwoDecimals((months * 52) / 12)
}

/**
 * Resolves the assignment duration in weeks, preferring `durationWeeks` and
 * falling back to a converted legacy `durationMonths` value.
 *
 * @param durationWeeks duration in weeks from the API.
 * @param durationMonths legacy duration in months from older API responses.
 * @returns duration in weeks, or `undefined` when neither value is usable.
 */
export function resolveAssignmentDurationWeeks(
    durationWeeks: unknown,
    durationMonths?: unknown,
): number | undefined {
    const weeks = toFinitePositiveNumber(durationWeeks)

    if (weeks !== undefined) {
        return roundToTwoDecimals(weeks)
    }

    return convertAssignmentDurationMonthsToWeeks(durationMonths)
}

/**
 * Formats an assignment duration in weeks for display.
 *
 * @param durationWeeks duration in weeks.
 * @returns label such as `12.4 weeks` / `1 week`, or `-` when unavailable.
 */
export function formatAssignmentDurationWeeks(durationWeeks: unknown): string {
    const weeks = toFinitePositiveNumber(durationWeeks)

    if (weeks === undefined) {
        return '-'
    }

    const rounded = roundToTwoDecimals(weeks)

    return `${rounded} week${rounded === 1 ? '' : 's'}`
}

/**
 * Calculates the total assignment hours from the duration and standard hours per day:
 * `durationWeeks * 5 * standardHoursPerDay`.
 *
 * @param durationWeeks duration in weeks.
 * @param standardHoursPerDay standard working hours per day.
 * @returns total hours rounded to 2 decimals, or `undefined` when either input is invalid.
 */
export function calculateAssignmentTotalHours(
    durationWeeks: unknown,
    standardHoursPerDay: unknown,
): number | undefined {
    const weeks = toFinitePositiveNumber(durationWeeks)
    const hoursPerDay = toFinitePositiveNumber(standardHoursPerDay)

    if (weeks === undefined || hoursPerDay === undefined) {
        return undefined
    }

    return roundToTwoDecimals(weeks * ASSIGNMENT_WORKING_DAYS_PER_WEEK * hoursPerDay)
}
