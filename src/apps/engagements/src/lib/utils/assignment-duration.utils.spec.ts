/* eslint-disable unicorn/no-null */
import {
    formatAssignmentDurationWeeks,
    resolveAssignmentDurationWeeks,
} from './assignment-duration.utils'

describe('assignment-duration.utils', () => {
    it('prefers durationWeeks and falls back to converted durationMonths', () => {
        expect(resolveAssignmentDurationWeeks(12.4, 6))
            .toBe(12.4)
        expect(resolveAssignmentDurationWeeks('8.5'))
            .toBe(8.5)
        expect(resolveAssignmentDurationWeeks(undefined, 1))
            .toBe(4.33)
        expect(resolveAssignmentDurationWeeks(null, '6'))
            .toBe(26)
        expect(resolveAssignmentDurationWeeks(null, null))
            .toBeUndefined()
    })

    it('formats weeks with a fallback', () => {
        expect(formatAssignmentDurationWeeks(12.4, '-'))
            .toBe('12.4 weeks')
        expect(formatAssignmentDurationWeeks(1, '-'))
            .toBe('1 week')
        expect(formatAssignmentDurationWeeks(undefined, 'Not specified'))
            .toBe('Not specified')
    })
})
