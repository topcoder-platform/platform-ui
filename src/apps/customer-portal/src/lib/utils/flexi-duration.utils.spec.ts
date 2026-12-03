/* eslint-disable unicorn/no-null */
import {
    formatFlexiDuration,
    resolveFlexiDurationWeeks,
} from './flexi-duration.utils'

describe('flexi-duration.utils', () => {
    it('prefers durationWeeks and falls back to converted durationMonths', () => {
        expect(resolveFlexiDurationWeeks(12.4, 3))
            .toBe(12.4)
        expect(resolveFlexiDurationWeeks(null, 3))
            .toBe(13)
        expect(resolveFlexiDurationWeeks(null, 1))
            .toBe(4.33)
        expect(resolveFlexiDurationWeeks(null, null))
            .toBeUndefined()
    })

    it('formats durations in weeks, using the backend label only for non-numeric durations', () => {
        expect(formatFlexiDuration({ durationLabel: '12.4 weeks', durationWeeks: 12.4 }))
            .toBe('12.4 wk')
        expect(formatFlexiDuration({ durationLabel: '3 months', durationMonths: 3 }, 'long'))
            .toBe('13 weeks')
        expect(formatFlexiDuration({ durationWeeks: 1 }, 'long'))
            .toBe('1 week')
        expect(formatFlexiDuration({ durationLabel: 'Jan 1, 2026 to Mar 31, 2026' }))
            .toBe('Jan 1, 2026 to Mar 31, 2026')
        expect(formatFlexiDuration({}))
            .toBeUndefined()
    })
})
