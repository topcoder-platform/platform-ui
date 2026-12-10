import cookies from 'browser-cookies'

import { decodeToken, getFreshToken } from '@topcoder-platform/tc-auth-lib'
import { EnvironmentConfig } from '~/config'

import { initializeAsync } from './authentication.functions'
import { sessionRecoveryEvent } from './session-recovery'

jest.mock('@topcoder-platform/tc-auth-lib', () => ({
    configureConnector: jest.fn(),
    decodeToken: jest.fn(),
    getFreshToken: jest.fn(),
}))
jest.mock('browser-cookies', () => ({ get: jest.fn() }))
jest.mock('../../logger', () => ({ logError: jest.fn() }))
jest.mock('~/config', () => ({
    AppSubdomain: { topgear: 'topgear' },
    EnvironmentConfig: { AUTH: { ACCOUNTS_APP_CONNECTOR: 'https://accounts.example.com' }, REAUTH_OFFSET: 55 },
    ToolTitle: {},
}), { virtual: true })

describe('browser session verification', () => {
    beforeEach(() => {
        jest.useFakeTimers()
        jest.resetAllMocks();
        (getFreshToken as jest.Mock).mockResolvedValue('token')
    })
    afterEach(() => jest.useRealTimers())

    it.each([undefined, false, 'true', 'false', 1])('rejects unverified tokens (%s)', async value => {
        (decodeToken as jest.Mock).mockReturnValue({ email_verified: value, exp: Date.now() / 1000 + 300 })
        expect(await initializeAsync())
            .toBeUndefined()
        expect(jest.getTimerCount())
            .toBe(0)
    })

    const verifiedClaims = ['email_verified', 'emailVerified', 'emailActive', 'https://topcoder.com/emailVerified']
    it.each(verifiedClaims)('accepts boolean verification in %s', async name => {
        (decodeToken as jest.Mock).mockReturnValue({ exp: Date.now() / 1000 + 300, [name]: true })
        expect(await initializeAsync())
            .toBe('token')
        expect(jest.getTimerCount())
            .toBe(1)
    })

    it.each([
        { 'https://attacker.example/email_verified': true },
        { email_verified: false, emailVerified: true },
        { isMachine: true, roles: ['Administrator'] },
    ])('rejects spoofed or conflicting verification: %j', async claims => {
        (decodeToken as jest.Mock).mockReturnValue(claims)
        expect(await initializeAsync())
            .toBeUndefined()
    })

    it('intercepts a legacy token returned by the connector after the app has mounted', async () => {
        const originalEnv = EnvironmentConfig.ENV
        const recover = jest.fn()
        window.addEventListener(sessionRecoveryEvent, recover)
        try {
            EnvironmentConfig.ENV = 'dev';
            (decodeToken as jest.Mock).mockReturnValue({ email_verified: true, exp: 172900, iat: 100 })
            expect(await initializeAsync())
                .toBeUndefined()
            expect(recover)
                .toHaveBeenCalledTimes(1)
            expect(jest.getTimerCount())
                .toBe(0)
        } finally {
            EnvironmentConfig.ENV = originalEnv
            window.removeEventListener(sessionRecoveryEvent, recover)
        }
    })

    it('keeps a signed-out Opportunities visitor anonymous without requesting a fresh token', async () => {
        const location = window.location
        Object.defineProperty(window, 'location', {
            configurable: true,
            value: { hostname: 'opportunities.topcoder-dev.com', pathname: '/reviews' },
        })
        try {
            (cookies.get as jest.Mock).mockImplementation(name => (name === 'tcOpportunitiesGuest' ? '1' : undefined))
            expect(await initializeAsync())
                .toBeUndefined()
            expect(getFreshToken).not.toHaveBeenCalled()
        } finally {
            Object.defineProperty(window, 'location', { configurable: true, value: location })
        }
    })

    it('shares renewal across requests and schedules one timer for the replacement', async () => {
        const claims = { email_verified: true, exp: Date.now() / 1000 + 86400 };
        (decodeToken as jest.Mock).mockReturnValue(claims)
        await Promise.all([initializeAsync(), initializeAsync(), initializeAsync()])
        expect(getFreshToken)
            .toHaveBeenCalledTimes(1)
        expect(jest.getTimerCount())
            .toBe(1);
        (getFreshToken as jest.Mock).mockResolvedValue('replacement')
        jest.advanceTimersByTime((86400 - 55) * 1000)
        claims.exp += 86400
        expect(await initializeAsync())
            .toBe('replacement')
        expect(getFreshToken)
            .toHaveBeenCalledTimes(2)
        expect(jest.getTimerCount())
            .toBe(1)
    })

    it('treats malformed tokens as signed out', async () => {
        (decodeToken as jest.Mock).mockImplementation(() => { throw new Error('invalid token') })
        expect(await initializeAsync())
            .toBeUndefined()
    })
})
