/**
 * Duration helpers for Flexi-Talent assignment rows. Assignment durations are
 * measured in weeks (up to 2 decimals); legacy `durationMonths` values from
 * older API responses are converted with `months * 52 / 12`.
 */

export interface FlexiDurationFields {
    durationLabel?: string | null
    /** Legacy duration in months, returned by older API versions. */
    durationMonths?: number | null
    durationWeeks?: number | null
}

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
 * Resolves a duration in weeks, preferring `durationWeeks` and falling back to
 * converted `durationMonths`.
 *
 * @param durationWeeks duration in weeks.
 * @param durationMonths legacy duration in months.
 * @returns duration in weeks rounded to 2 decimals, or `undefined`.
 */
export function resolveFlexiDurationWeeks(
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
 * Formats Flexi-Talent duration fields, always in weeks when a numeric duration is present.
 *
 * @param fields duration fields from a Flexi-Talent row.
 * @param unit `short` renders `12.4 wk`, `long` renders `12.4 weeks`.
 * @returns duration label, the backend label for non-numeric durations, or `undefined`.
 */
export function formatFlexiDuration(
    fields: FlexiDurationFields,
    unit: 'long' | 'short' = 'short',
): string | undefined {
    const weeks = resolveFlexiDurationWeeks(fields.durationWeeks, fields.durationMonths)

    if (weeks !== undefined) {
        if (unit === 'short') {
            return `${weeks} wk`
        }

        return `${weeks} week${weeks === 1 ? '' : 's'}`
    }

    return fields.durationLabel || undefined
}
