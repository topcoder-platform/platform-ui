import cookies from 'browser-cookies'

import { decodeToken } from '@topcoder-platform/tc-auth-lib'
import { EnvironmentConfig } from '~/config'

import { sessionRecoveryEvent } from './libs/core/lib/auth/authentication-functions/session-recovery'

const mockRender = jest.fn()
jest.mock('react-dom/client', () => ({ createRoot: () => ({ render: mockRender }) }))
jest.mock('react-dom', () => ({ flushSync: (render: () => void) => render() }))
jest.mock('react-router-dom', () => ({ BrowserRouter: 'router' }))
jest.mock('~/apps/platform', () => ({ PlatformApp: 'platform' }), { virtual: true })
jest.mock('browser-cookies', () => ({ get: jest.fn() }))
jest.mock('@topcoder-platform/tc-auth-lib', () => ({ decodeToken: jest.fn() }))
jest.mock('~/config', () => ({
    AppSubdomain: { topgear: 'topgear' },
    EnvironmentConfig: { AUTH: { ACCOUNTS_APP_CONNECTOR: 'https://accounts-auth0.topcoder-dev.com' }, ENV: 'dev' },
}), { virtual: true })

const originalLocation = window.location
const mockReplace = jest.fn()
let cleanup: () => void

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
        Object.defineProperty(window, 'location', {
            configurable: true,
            value: { href: 'https://review.topcoder-dev.com/tasks?a=1&b=2#details', replace: mockReplace },
        });
        (cookies.get as jest.Mock).mockReturnValue('cookie');
        (decodeToken as jest.Mock).mockReturnValue({ email_verified: true, exp: 172900, iat: 100 })
    })
    afterEach(() => {
        cleanup()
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
        cleanup()
        boot()
        expect(mockReplace)
            .toHaveBeenCalledTimes(1)
        expect(mockRender.mock.calls[1][0].type)
            .toBe('main')
    })

    it.each(['guest', '24h', 'prod'])('mounts the app for %s', scenario => {
        if (scenario === 'guest') (cookies.get as jest.Mock).mockReturnValue(undefined)
        if (scenario === 'prod') EnvironmentConfig.ENV = 'prod'
        if (scenario === '24h') (decodeToken as jest.Mock).mockReturnValue({ email_verified: true, exp: 86401, iat: 1 })
        boot()
        expect(mockReplace).not.toHaveBeenCalled()
        expect(mockRender.mock.calls[0][0].type)
            .toBe(Symbol.for('react.strict_mode'))
    })
})
