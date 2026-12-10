import { decodeToken } from '@topcoder-platform/tc-auth-lib'
import { EnvironmentConfig } from '~/config'

import {
    handleOpportunitiesUnauthorized,
    isOpportunitiesGuest,
} from './libs/core/lib/auth/authentication-functions/opportunities-session'
import { sessionRecoveryEvent } from './libs/core/lib/auth/authentication-functions/session-recovery'

const mockRender = jest.fn()
jest.mock('react-dom/client', () => ({ createRoot: () => ({ render: mockRender }) }))
jest.mock('react-dom', () => ({ flushSync: (render: () => void) => render() }))
jest.mock('react-router-dom', () => ({ BrowserRouter: 'router' }))
jest.mock('~/apps/platform', () => ({ PlatformApp: 'platform' }), { virtual: true })
jest.mock('@topcoder-platform/tc-auth-lib', () => ({ decodeToken: jest.fn() }))
jest.mock('~/config', () => ({
    AppSubdomain: { topgear: 'topgear' },
    EnvironmentConfig: {
        AUTH: { ACCOUNTS_APP_CONNECTOR: 'https://accounts-auth0.topcoder-dev.com' },
        ENV: 'dev',
        TC_DOMAIN: 'localhost',
    },
}), { virtual: true })

const originalLocation = window.location
const mockReplace = jest.fn()
let cleanup: (() => void) | undefined

function boot(): void {
    const listen = jest.spyOn(window, 'addEventListener')
    jest.isolateModules(() => {
        // Re-run the real bootstrap for each simulated page load.
        jest.requireActual('./index')
    })
    const recovery = listen.mock.calls.find(([name]) => name === sessionRecoveryEvent)
    cleanup = () => { if (recovery) window.removeEventListener(recovery[0], recovery[1]) }
    listen.mockRestore()
}

describe('Platform UI session recovery', () => {
    beforeEach(() => {
        jest.clearAllMocks()
        window.sessionStorage.clear()
        EnvironmentConfig.ENV = 'dev'
        EnvironmentConfig.AUTH.ACCOUNTS_APP_CONNECTOR = 'https://accounts-auth0.topcoder-dev.com'
        Object.defineProperty(window, 'location', {
            configurable: true,
            value: { href: 'https://review.topcoder-dev.com/tasks?a=1&b=2#details', replace: mockReplace },
        })
        document.cookie = 'tcjwt=cookie; path=/';
        (decodeToken as jest.Mock).mockReturnValue({ email_verified: true, exp: 172900, iat: 100 })
    })
    afterEach(() => {
        cleanup?.()
        document.cookie = 'tcjwt=; max-age=0; path=/'
        document.cookie = 'tcOpportunitiesGuest=; max-age=0; domain=localhost; path=/'
        document.cookie = 'tcsso=; max-age=0; path=/'
        Object.defineProperty(window, 'location', { configurable: true, value: originalLocation })
    })

    it.each(['work', 'engagements', 'review'])('recovers before mounting %s and preserves the full link', app => {
        window.location.href = `https://${app}.topcoder-dev.com/tasks?a=1&b=2#details`
        boot()
        const target = new URL(mockReplace.mock.calls[0][0])
        expect(target.searchParams.get('retUrl'))
            .toBe(window.location.href)
        expect(target.searchParams.get('recoverSession'))
            .toBe('1')
        expect(mockRender.mock.calls[0][0].type)
            .toBe('main')
        window.dispatchEvent(new Event(sessionRecoveryEvent))
        expect(mockReplace)
            .toHaveBeenCalledTimes(1)
        cleanup?.()
        boot()
        expect(mockReplace)
            .toHaveBeenCalledTimes(1)
        expect(mockRender.mock.calls[1][0].type)
            .toBe('main')
    })

    it('recovers an overlong production member session on the original deep link', () => {
        EnvironmentConfig.ENV = 'prod'
        EnvironmentConfig.AUTH.ACCOUNTS_APP_CONNECTOR = 'https://accounts-auth0.topcoder.com'
        window.location.href = 'https://review.topcoder.com/tasks?project=42#details'
        boot()
        const target = new URL(mockReplace.mock.calls[0][0])
        expect(target.origin)
            .toBe('https://accounts-auth0.topcoder.com')
        expect(target.searchParams.get('recoverSession'))
            .toBe('1')
        expect(target.searchParams.get('retUrl'))
            .toBe(window.location.href)
    })

    it.each(['guest', '24h', 'qa'])('mounts the app for %s', scenario => {
        if (scenario === 'guest') document.cookie = 'tcjwt=; max-age=0; path=/'
        if (scenario === 'qa') EnvironmentConfig.ENV = 'qa'
        if (scenario === '24h') (decodeToken as jest.Mock).mockReturnValue({ email_verified: true, exp: 86401, iat: 1 })
        boot()
        expect(mockReplace).not.toHaveBeenCalled()
        expect(mockRender.mock.calls[0][0].type)
            .toBe(Symbol.for('react.strict_mode'))
    })
    it.each([
        ['www', '/opportunities/challenge/123', 'malformed'],
        ['opportunities', '/challenge/123', 'expired'],
        ['www', '/challenges/123', 'unverified'],
        ['platform-ui', '/opportunities/reviews', 'overlong'],
    ])('discards a %s %s session (%s) and keeps the same public page', (host, pathname, reason) => {
        const decode = decodeToken as jest.Mock
        const now = Date.now() / 1000
        const verified = reason !== 'unverified'
        const exp = reason === 'expired' ? now - 100 : now + 300
        decode.mockReturnValue({ email_verified: verified, exp, handle: 'member', iat: now - 172800 })
        if (reason === 'malformed') decode.mockImplementation(() => { throw new Error('invalid JWT') })
        Object.assign(window.location, { hostname: `${host}.topcoder-dev.com`, pathname })
        document.cookie = 'tcsso=legacy; path=/'
        boot()
        expect(mockReplace).not.toHaveBeenCalled()
        expect(mockRender.mock.calls[0][0].type)
            .toBe(Symbol.for('react.strict_mode'))
        expect(document.cookie).not.toMatch(/(?:tcjwt|tcsso)=/)
        expect(isOpportunitiesGuest())
            .toBe(true)
        // A deliberately established valid session clears guest mode.
        decode.mockReturnValue({ email_verified: true, exp: now + 300, handle: 'member', iat: now })
        document.cookie = 'tcjwt=fresh; path=/'
        expect(isOpportunitiesGuest())
            .toBe(false)
        expect(document.cookie).not.toContain('tcOpportunitiesGuest')
    })

    it('ignores a late 401 for an old cookie and reloads the public view once for a current rejection', () => {
        const reload = jest.fn()
        Object.assign(window.location, { hostname: 'www.topcoder-dev.com', pathname: '/opportunities', reload })
        handleOpportunitiesUnauthorized('Bearer previous')
        handleOpportunitiesUnauthorized(undefined)
        expect(reload).not.toHaveBeenCalled()
        handleOpportunitiesUnauthorized('Bearer cookie')
        handleOpportunitiesUnauthorized('Bearer cookie')
        expect(reload)
            .toHaveBeenCalledTimes(1)
        expect(isOpportunitiesGuest())
            .toBe(true)
        expect(mockReplace).not.toHaveBeenCalled()
    })

    it('moves signed-out member home to the guest listing and preserves the TopGear access gate', () => {
        const replaceState = jest.spyOn(window.history, 'replaceState')
        Object.assign(window.location, { hostname: 'topgear.topcoder-dev.com', pathname: '/opportunities/home' })
        expect(isOpportunitiesGuest())
            .toBe(false)
        Object.assign(window.location, { hostname: 'www.topcoder-dev.com' })
        expect(isOpportunitiesGuest())
            .toBe(true)
        expect(replaceState)
            .toHaveBeenCalledWith(undefined, '', '/opportunities')
        replaceState.mockRestore()
    })

})
