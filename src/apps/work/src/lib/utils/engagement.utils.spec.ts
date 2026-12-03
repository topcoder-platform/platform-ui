import {
    ENGAGEMENT_STATUSES,
} from '../constants'

import {
    formatEngagementRoleLevel,
    formatEngagementStatus,
    formatLocation,
    fromEngagementDateInputValue,
    fromEngagementRoleLevelApi,
    fromEngagementStatusApi,
    getCountableEngagementAssignments,
    getEngagementStatusPillVariant,
    normalizeEngagement,
    toEngagementDateInputValue,
    toEngagementRoleLevelApi,
    toEngagementStatusApi,
} from './engagement.utils'

jest.mock('~/config', () => ({
    EnvironmentConfig: new Proxy({}, {
        get: (): string => 'https://www.topcoder-dev.com',
    }),
}), { virtual: true })

describe('engagement.utils status mappings', () => {
    it('exposes On Hold in the work app status list', () => {
        expect(ENGAGEMENT_STATUSES)
            .toContain('On Hold')
        expect(ENGAGEMENT_STATUSES)
            .not.toContain('Pending Assignment')
    })

    it('maps the On Hold filter label to the backend status', () => {
        expect(toEngagementStatusApi('On Hold'))
            .toBe('ON_HOLD')
    })

    it('keeps legacy Pending Assignment inputs compatible with the backend', () => {
        expect(toEngagementStatusApi('Pending Assignment'))
            .toBe('ON_HOLD')
    })

    it('formats ON_HOLD and legacy pending assignment API values as On Hold', () => {
        expect(fromEngagementStatusApi('ON_HOLD'))
            .toBe('On Hold')
        expect(fromEngagementStatusApi('PENDING_ASSIGNMENT'))
            .toBe('On Hold')
        expect(formatEngagementStatus('ON_HOLD'))
            .toBe('On Hold')
    })

    it('maps On Hold and legacy pending assignment statuses to the yellow pill variant', () => {
        expect(getEngagementStatusPillVariant('On Hold'))
            .toBe('yellow')
        expect(getEngagementStatusPillVariant('ON_HOLD'))
            .toBe('yellow')
        expect(getEngagementStatusPillVariant('Pending Assignment'))
            .toBe('yellow')
    })

    it('preserves assignment history while deriving assigned handles from active rows', () => {
        const normalized = normalizeEngagement({
            assignedMemberHandles: ['stale_member'],
            assignments: [
                {
                    id: 'assignment-active',
                    memberHandle: 'active_member',
                    status: 'ASSIGNED',
                },
                {
                    id: 'assignment-completed',
                    memberHandle: 'completed_member',
                    status: 'COMPLETED',
                },
                {
                    id: 'assignment-terminated',
                    memberHandle: 'terminated_member',
                    status: 'TERMINATED',
                },
            ],
            id: 'engagement-1',
        } as any)

        expect(normalized.assignments.map(assignment => assignment.memberHandle))
            .toEqual(['active_member', 'completed_member', 'terminated_member'])
        expect(normalized.assignedMemberHandles)
            .toEqual(['active_member'])
        expect(getCountableEngagementAssignments(normalized.assignments)
            .map(assignment => assignment.memberHandle))
            .toEqual(['active_member'])
    })

    it('normalizes assignment durations to weeks, converting legacy months', () => {
        const normalized = normalizeEngagement({
            assignments: [
                {
                    durationMonths: 6,
                    durationWeeks: 12.4,
                    id: 'assignment-weeks',
                    memberHandle: 'weeks_member',
                    status: 'ASSIGNED',
                },
                {
                    durationMonths: 3,
                    id: 'assignment-legacy',
                    memberHandle: 'legacy_member',
                    status: 'ASSIGNED',
                },
                {
                    id: 'assignment-none',
                    memberHandle: 'no_duration_member',
                    status: 'ASSIGNED',
                },
            ],
            id: 'engagement-1',
        } as any)

        expect(normalized.assignments.map(assignment => assignment.durationWeeks))
            .toEqual([12.4, 13, undefined])
    })

    it('normalizes and formats internal account fields', () => {
        const normalized = normalizeEngagement({
            account: 'Acme Corp',
            id: 'engagement-1',
            receivedDateFromAccount: '2026-07-15T00:00:00.000Z',
            roleLevel: 'SENIOR',
            smu: 'North America',
            spoc: 'Jane Doe',
        } as any)

        expect(normalized.account)
            .toBe('Acme Corp')
        expect(normalized.receivedDateFromAccount)
            .toBe('2026-07-15T00:00:00.000Z')
        expect(normalized.roleLevel)
            .toBe('SENIOR')
        expect(normalized.smu)
            .toBe('North America')
        expect(normalized.spoc)
            .toBe('Jane Doe')
        expect(formatEngagementRoleLevel('SENIOR'))
            .toBe('Senior')
        expect(toEngagementRoleLevelApi('Senior'))
            .toBe('SENIOR')
        expect(fromEngagementRoleLevelApi('MID'))
            .toBe('MID')
        expect(toEngagementDateInputValue('2026-07-15T12:00:00.000Z'))
            .toBe('2026-07-15')
        expect(fromEngagementDateInputValue('2026-07-15'))
            .toBe('2026-07-15T00:00:00.000Z')
        expect(fromEngagementDateInputValue(''))
            .toBeUndefined()
    })
})

describe('formatLocation', () => {
    it('shows country names without timezones', () => {
        expect(formatLocation({
            countries: ['IN', 'US'],
            timezones: ['Asia/Kolkata', 'America/New_York'],
        } as any))
            .toBe('India, United States')
    })

    it('returns Remote when countries are missing or Any', () => {
        expect(formatLocation({
            timezones: ['Asia/Kolkata'],
        } as any))
            .toBe('Remote')
        expect(formatLocation({
            countries: ['Any'],
            timezones: ['Asia/Kolkata'],
        } as any))
            .toBe('Remote')
    })
})
