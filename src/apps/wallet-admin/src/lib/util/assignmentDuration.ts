/**
 * Assignment duration helpers. Engagement assignments are measured in weeks
 * (up to 2 decimals); legacy `durationMonths` values from older finance or
 * engagements API responses are converted with `months * 52 / 12`.
 */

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
 * Resolves the assignment duration in weeks, preferring `durationWeeks`.
 *
 * @param durationWeeks duration in weeks.
 * @param durationMonths legacy duration in months.
 * @returns duration in weeks rounded to 2 decimals, or `undefined`.
 */
export function resolveAssignmentDurationWeeks(
    durationWeeks: unknown,
    durationMonths?: unknown,
): number | undefined {
    const weeks = toFinitePositiveNumber(durationWeeks)

    if (weeks !== undefined) {
        return roundToTwoDecimals(weeks)
    }

    const months = toFinitePositiveNumber(durationMonths)

    return months === undefined
        ? undefined
        : roundToTwoDecimals((months * 52) / 12)
}

/**
 * Formats an assignment duration in weeks.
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
