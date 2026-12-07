import { getWorkPeriodRangeError } from './work-period-range.utils'

describe('getWorkPeriodRangeError', () => {
    it('accepts a missing date, a single day and a 45-day period', () => {
        expect(getWorkPeriodRangeError(undefined, new Date(2026, 10, 13)))
            .toBeUndefined()
        expect(getWorkPeriodRangeError(new Date(2026, 10, 13), undefined))
            .toBeUndefined()
        expect(getWorkPeriodRangeError(new Date(2026, 10, 13), new Date(2026, 10, 13)))
            .toBeUndefined()
        expect(getWorkPeriodRangeError(new Date(2026, 9, 1), new Date(2026, 10, 14)))
            .toBeUndefined()
    })

    it('rejects an inverted period', () => {
        expect(getWorkPeriodRangeError(new Date(2026, 10, 13), new Date(2026, 10, 9)))
            .toBe('The to date cannot be earlier than the from date.')
    })

    it('rejects a period over 45 days, across a daylight saving change', () => {
        expect(getWorkPeriodRangeError(new Date(2026, 9, 1), new Date(2026, 10, 15)))
            .toBe('The work period cannot span more than 45 days.')
    })
})
