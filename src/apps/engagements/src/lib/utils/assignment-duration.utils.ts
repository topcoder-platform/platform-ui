/**
 * Assignment duration helpers. Assignments are measured in weeks (up to 2 decimals);
 * legacy `durationMonths` values from older API responses are converted on read.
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
 * Resolves the assignment duration in weeks, preferring `durationWeeks` and
 * falling back to `durationMonths * 52 / 12` rounded to 2 decimals.
 *
 * @param durationWeeks duration in weeks from the API.
 * @param durationMonths legacy duration in months.
 * @returns duration in weeks, or `undefined` when neither value is usable.
 */
export const resolveAssignmentDurationWeeks = (
    durationWeeks: unknown,
    durationMonths?: unknown,
): number | undefined => {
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
 * @param fallback label used when the duration is unavailable.
 * @returns label such as `12.4 weeks` / `1 week`, or the fallback.
 */
export const formatAssignmentDurationWeeks = (
    durationWeeks: unknown,
    fallback: string,
): string => {
    const weeks = toFinitePositiveNumber(durationWeeks)

    if (weeks === undefined) {
        return fallback
    }

    const rounded = roundToTwoDecimals(weeks)

    return `${rounded} week${rounded === 1 ? '' : 's'}`
}
