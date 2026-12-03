/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports */
import { xhrGetAsync } from '~/libs/core'

import { getEngagementById } from './engagements.service'

jest.mock('~/config', () => ({
    EnvironmentConfig: {
        API: {
            V6: 'https://example.com/v6',
        },
    },
}), {
    virtual: true,
})
jest.mock('~/libs/core', () => ({
    xhrGetAsync: jest.fn(),
    xhrGetPaginatedAsync: jest.fn(),
    xhrPatchAsync: jest.fn(),
}), {
    virtual: true,
})
jest.mock('~/libs/shared', () => ({
    fetchSkillsByIds: () => Promise.resolve([]),
}), {
    virtual: true,
})
jest.mock('./member-experience.service', () => ({}))

describe('getEngagementById', () => {
    it('normalizes assignment durations to weeks, converting legacy months', async () => {
        (xhrGetAsync as jest.Mock).mockResolvedValue({
            assignments: [
                { durationMonths: 6, durationWeeks: 12.4, id: 'a-1' },
                { durationMonths: 3, id: 'a-2' },
                { durationWeeks: '8.25', id: 'a-3' },
                { id: 'a-4' },
            ],
            id: 'engagement-1',
        })

        const engagement = await getEngagementById('engagement-1')

        expect(engagement.assignments?.map(assignment => assignment.durationWeeks))
            .toEqual([12.4, 13, 8.25, undefined])
    })
})
