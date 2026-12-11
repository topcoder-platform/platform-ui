import {
    clearMemberProfileCache,
    getMemberProfileByHandle,
    getMemberProfilesByUserIds,
    searchForumMentionMembers,
} from './member-profile.service'

const mockXhrGetAsync = jest.fn()

jest.mock('~/config', () => ({
    EnvironmentConfig: { API: { V6: 'https://api.example/v6' } },
}), { virtual: true })

jest.mock('~/libs/core', () => ({
    xhrGetAsync: (...args: unknown[]) => mockXhrGetAsync(...args),
}), { virtual: true })

describe('member profile service', () => {
    beforeEach(() => {
        jest.clearAllMocks()
        clearMemberProfileCache()
    })

    it('searches the member-accessible autocomplete endpoint with bounded results', async () => {
        mockXhrGetAsync.mockResolvedValue({ result: [{ handle: 'member.name', userId: 42 }] })
        await expect(searchForumMentionMembers('mem')).resolves.toEqual([
            { handle: 'member.name', maxRating: undefined, photoURL: undefined, userId: '42' },
        ])
        const url = new URL(mockXhrGetAsync.mock.calls[0][0])
        expect(url.pathname)
            .toBe('/v6/members/autocomplete')
        expect(url.searchParams.get('term'))
            .toBe('mem')
        expect(url.searchParams.get('perPage'))
            .toBe('10')
    })

    it('normalizes a mentioned profile rating and tolerates a missing member', async () => {
        mockXhrGetAsync.mockResolvedValue({ handle: 'Member.Name', maxRating: { rating: 2300 }, userId: 42 })
        await expect(getMemberProfileByHandle('member.name')).resolves.toMatchObject({
            handle: 'Member.Name', maxRating: 2300, userId: '42',
        })
        mockXhrGetAsync.mockRejectedValue(new Error('Not found'))
        await expect(getMemberProfileByHandle('missing')).resolves.toBeUndefined()
    })

    it('de-duplicates ids and normalizes the public member projection', async () => {
        mockXhrGetAsync.mockResolvedValue({
            result: {
                content: [{
                    competitionCountryCode: 'FRA',
                    handle: 'dok',
                    maxRating: { rating: 2_345 },
                    photoURL: 'https://cdn.example/dok.png',
                    userId: 1,
                }, {
                    handle: 'NoPhoto',
                    photoURL: 'data:image/png;base64,unsafe',
                    rating: '1200',
                    userId: '2',
                }],
            },
        })

        await expect(getMemberProfilesByUserIds(['1', '1', ' 2 ', '']))
            .resolves.toEqual([{
                countryCode: 'FRA',
                handle: 'dok',
                maxRating: 2_345,
                photoURL: 'https://cdn.example/dok.png',
                userId: '1',
            }, {
                handle: 'NoPhoto',
                maxRating: 1200,
                photoURL: undefined,
                userId: '2',
            }])

        const requestedUrl = new URL(mockXhrGetAsync.mock.calls[0][0])
        expect(requestedUrl.pathname)
            .toBe('/v6/members')
        expect(requestedUrl.searchParams.get('fields'))
            .toBe('userId,handle,photoURL,maxRating,competitionCountryCode,homeCountryCode')
        expect(requestedUrl.searchParams.getAll('userIds[]'))
            .toEqual(['1', '2'])
        expect(requestedUrl.searchParams.get('perPage'))
            .toBe('2')
    })

    it('keeps successful batches when another Members API batch fails', async () => {
        const userIds = Array.from({ length: 101 }, (_, index) => String(index + 1))
        mockXhrGetAsync
            .mockRejectedValueOnce(new Error('temporary failure'))
            .mockResolvedValueOnce([{
                handle: 'OneHundredOne',
                photoURL: 'https://cdn.example/101.png',
                userId: 101,
            }])

        await expect(getMemberProfilesByUserIds(userIds))
            .resolves.toEqual([{
                handle: 'OneHundredOne',
                maxRating: undefined,
                photoURL: 'https://cdn.example/101.png',
                userId: '101',
            }])
        expect(new URL(mockXhrGetAsync.mock.calls[0][0]).searchParams.getAll('userIds[]'))
            .toHaveLength(100)
        expect(mockXhrGetAsync)
            .toHaveBeenCalledTimes(2)
    })

    it('does not request an empty member-id set', async () => {
        await expect(getMemberProfilesByUserIds([]))
            .resolves.toEqual([])
        expect(mockXhrGetAsync)
            .not.toHaveBeenCalled()
    })

    it('only requests ids that are not already cached or in flight', async () => {
        mockXhrGetAsync.mockImplementation(async (url: string) => new URL(url).searchParams
            .getAll('userIds[]')
            .map(userId => ({ handle: `member${userId}`, userId })))

        const [first, concurrent] = await Promise.all([
            getMemberProfilesByUserIds(['1', '2']),
            getMemberProfilesByUserIds(['2', '1']),
        ])
        expect(first.map(member => member.userId))
            .toEqual(['1', '2'])
        expect(concurrent.map(member => member.userId))
            .toEqual(['2', '1'])
        expect(mockXhrGetAsync)
            .toHaveBeenCalledTimes(1)

        await expect(getMemberProfilesByUserIds(['1', '2', '3']))
            .resolves.toHaveLength(3)
        expect(mockXhrGetAsync)
            .toHaveBeenCalledTimes(2)
        expect(new URL(mockXhrGetAsync.mock.calls[1][0]).searchParams.getAll('userIds[]'))
            .toEqual(['3'])
    })

    it('caches ids the Members API did not return and briefly caches failed batches', async () => {
        mockXhrGetAsync.mockResolvedValueOnce([])
        await expect(getMemberProfilesByUserIds(['9']))
            .resolves.toEqual([])
        await expect(getMemberProfilesByUserIds(['9']))
            .resolves.toEqual([])

        mockXhrGetAsync.mockRejectedValueOnce(new Error('429'))
        await expect(getMemberProfilesByUserIds(['10']))
            .resolves.toEqual([])
        await expect(getMemberProfilesByUserIds(['10']))
            .resolves.toEqual([])
        expect(mockXhrGetAsync)
            .toHaveBeenCalledTimes(2)
    })
})
