/* eslint-disable unicorn/no-null */
import {
    calculateAssignmentTotalHours,
    convertAssignmentDurationMonthsToWeeks,
    formatAssignmentDurationWeeks,
    resolveAssignmentDurationWeeks,
} from './assignment-duration.utils'

describe('assignment-duration.utils', () => {
    it('converts legacy months into weeks rounded to 2 decimals', () => {
        expect(convertAssignmentDurationMonthsToWeeks(3))
            .toBe(13)
        expect(convertAssignmentDurationMonthsToWeeks('1'))
            .toBe(4.33)
        expect(convertAssignmentDurationMonthsToWeeks(undefined))
            .toBeUndefined()
        expect(convertAssignmentDurationMonthsToWeeks(0))
            .toBeUndefined()
    })

    it('prefers durationWeeks and falls back to converted durationMonths', () => {
        expect(resolveAssignmentDurationWeeks(12.4, 6))
            .toBe(12.4)
        expect(resolveAssignmentDurationWeeks('8.25'))
            .toBe(8.25)
        expect(resolveAssignmentDurationWeeks(undefined, 6))
            .toBe(26)
        expect(resolveAssignmentDurationWeeks(null, null))
            .toBeUndefined()
    })

    it('formats durations in weeks', () => {
        expect(formatAssignmentDurationWeeks(12.4))
            .toBe('12.4 weeks')
        expect(formatAssignmentDurationWeeks('1'))
            .toBe('1 week')
        expect(formatAssignmentDurationWeeks(undefined))
            .toBe('-')
        expect(formatAssignmentDurationWeeks(''))
            .toBe('-')
    })

    it('calculates total hours as weeks x 5 x standard hours per day', () => {
        expect(calculateAssignmentTotalHours('12.4', '8'))
            .toBe(496)
        expect(calculateAssignmentTotalHours(2.5, 7.5))
            .toBe(93.75)
        expect(calculateAssignmentTotalHours('', '8'))
            .toBeUndefined()
        expect(calculateAssignmentTotalHours('4', undefined))
            .toBeUndefined()
    })
})
