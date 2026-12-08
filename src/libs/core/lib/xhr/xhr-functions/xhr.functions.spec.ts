import { AxiosHeaders, AxiosInstance, InternalAxiosRequestConfig } from 'axios'

import { tokenGetAsync } from '../../auth'
import { handleOpportunitiesUnauthorized } from '../../auth/authentication-functions/opportunities-session'

import { createInstance, getAsync, postAsync } from './xhr.functions'

jest.mock('~/config', () => ({
    EnvironmentConfig: {
        API: { URL: 'https://api.example' },
        LOCAL_SERVICE_OVERRIDES: [],
    },
}), { virtual: true })

jest.mock('../../auth', () => ({
    tokenGetAsync: jest.fn(),
}), { virtual: true })

describe('xhr post serialization', () => {
    it('serializes submission payloads as JSON and keeps the application/json content type', async () => {
        const tokenGet = tokenGetAsync as jest.MockedFunction<typeof tokenGetAsync>
        tokenGet.mockResolvedValue({ token: 'auth-token' } as never)
        const controller = new AbortController()
        const payload = {
            challengeId: 'challenge-id',
            memberId: '123',
            type: 'CHECKPOINT_SUBMISSION',
            url: 'https://s3.amazonaws.com/submission-dmz/challenge-id-123-CHECKPOINT_SUBMISSION.zip',
        }
        let captured: InternalAxiosRequestConfig | undefined
        const xhr = createInstance()
        xhr.defaults.adapter = async config => {
            captured = config

            return {
                config,
                data: { id: 'submission-id' },
                headers: new AxiosHeaders(),
                status: 201,
                statusText: 'Created',
            }
        }

        await expect(postAsync(
            'https://api.example/v6/submissions',
            payload,
            { signal: controller.signal },
            xhr,
        ))
            .resolves.toEqual({ id: 'submission-id' })

        expect(tokenGet)
            .toHaveBeenCalledTimes(1)
        expect(captured?.data)
            .toBe(JSON.stringify(payload))
        expect(AxiosHeaders.from(captured?.headers)
            .get('Content-Type'))
            .toBe('application/json')
        expect(AxiosHeaders.from(captured?.headers)
            .get('Authorization'))
            .toBe('Bearer auth-token')
        expect(captured?.signal)
            .toBe(controller.signal)
    })
})

describe('xhr get request configuration', () => {
    it('forwards cancellation and timeout controls to Axios', async () => {
        const controller = new AbortController()
        const get = jest.fn()
            .mockResolvedValue({ data: { id: 'term-id' } })
        const xhr = { get } as unknown as AxiosInstance

        await expect(getAsync(
            'https://api.example/v5/terms/term-id',
            xhr,
            { signal: controller.signal, timeout: 10_000 },
        ))
            .resolves.toEqual({ id: 'term-id' })
        expect(get)
            .toHaveBeenCalledWith(
                'https://api.example/v5/terms/term-id',
                { signal: controller.signal, timeout: 10_000 },
            )
    })
})

jest.mock('../../auth/authentication-functions/opportunities-session', () => ({
    handleOpportunitiesUnauthorized: jest.fn(),
}))

describe('Opportunities bearer rejection', () => {
    it.each([
        [401, 'https://api.example/v6/members', true],
        [403, 'https://api.example/v6/members', false],
        [503, 'https://api.example/v6/members', false],
        [401, 'https://another.example/v6/members', false],
    ] as const)('handles HTTP %s from %s', async (status, url, unauthorized) => {
        const rejected = handleOpportunitiesUnauthorized as jest.Mock
        rejected.mockClear();
        (tokenGetAsync as jest.Mock).mockResolvedValue({ token: 'current' })
        const xhr = createInstance()
        xhr.defaults.adapter = async config => {
            throw Object.assign(new Error('Request failed'), { response: { config, status } })
        }

        await expect(getAsync(url, xhr)).rejects.toBeDefined()
        if (unauthorized) {
            expect(rejected)
                .toHaveBeenCalledWith('Bearer current')
        } else expect(rejected).not.toHaveBeenCalled()
    })
})
