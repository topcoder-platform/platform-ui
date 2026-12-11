import {
    formatAssignmentDaysLeftInEngagement,
    getAssignmentDaysLeftInEngagement,
} from './assignment-dates.utils'

describe('assignment-dates.utils', () => {
    describe('getAssignmentDaysLeftInEngagement', () => {
        it('returns remaining whole days from billing start plus duration weeks', () => {
            const daysLeft = getAssignmentDaysLeftInEngagement(
                '2026-01-01T12:00:00.000Z',
                4,
                new Date('2026-01-16T12:00:00.000Z'),
            )

            expect(daysLeft)
                .toBe(13)
        })

        it('supports decimal week durations', () => {
            const daysLeft = getAssignmentDaysLeftInEngagement(
                '2026-01-01T12:00:00.000Z',
                2.5,
                new Date('2026-01-16T12:00:00.000Z'),
            )

            // 2.5 weeks = 17.5 days, rounded to 18 -> ends 2026-01-19.
            expect(daysLeft)
                .toBe(3)
        })

        it('returns 0 when the engagement has already ended', () => {
            const daysLeft = getAssignmentDaysLeftInEngagement(
                '2026-01-01T12:00:00.000Z',
                4,
                new Date('2026-03-01T12:00:00.000Z'),
            )

            expect(daysLeft)
                .toBe(0)
        })

        it('returns undefined when start date or duration is missing', () => {
            expect(getAssignmentDaysLeftInEngagement(undefined, 3))
                .toBeUndefined()
            expect(getAssignmentDaysLeftInEngagement('2026-01-01T12:00:00.000Z', undefined))
                .toBeUndefined()
        })
    })

    describe('formatAssignmentDaysLeftInEngagement', () => {
        it('formats remaining days for display', () => {
            expect(formatAssignmentDaysLeftInEngagement(
                '2026-01-01T12:00:00.000Z',
                4,
                undefined,
                new Date('2026-01-28T12:00:00.000Z'),
            ))
                .toBe('1 day')

            expect(formatAssignmentDaysLeftInEngagement(
                '2026-01-01T12:00:00.000Z',
                4,
                'ASSIGNED',
                new Date('2026-01-16T12:00:00.000Z'),
            ))
                .toBe('13 days')

            expect(formatAssignmentDaysLeftInEngagement(undefined, 3))
                .toBe('-')
        })

        it('returns N/A for cancelled or closed engagements, and terminated assignments', () => {
            expect(formatAssignmentDaysLeftInEngagement(
                '2026-01-01T12:00:00.000Z',
                4,
                'CANCELLED',
                new Date('2026-01-16T12:00:00.000Z'),
            ))
                .toBe('N/A')

            expect(formatAssignmentDaysLeftInEngagement(
                '2026-01-01T12:00:00.000Z',
                4,
                'Closed',
                new Date('2026-01-16T12:00:00.000Z'),
            ))
                .toBe('N/A')

            expect(formatAssignmentDaysLeftInEngagement(
                '2026-01-01T12:00:00.000Z',
                4,
                'TERMINATED',
                new Date('2026-01-16T12:00:00.000Z'),
            ))
                .toBe('N/A')

            expect(formatAssignmentDaysLeftInEngagement(
                '2026-01-01T12:00:00.000Z',
                4,
                'Active',
                new Date('2026-01-16T12:00:00.000Z'),
            ))
                .toBe('13 days')
        })
    })
})
