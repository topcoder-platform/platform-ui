import cookies from 'browser-cookies'

import { decodeToken } from '@topcoder-platform/tc-auth-lib'
import { EnvironmentConfig } from '~/config'

import { hasVerifiedEmail } from './email-verification'
import { hasCompatibleLifetime } from './session-recovery'

const guestCookie = 'tcOpportunitiesGuest'

function isOpportunitiesPage(): boolean {
    const { hostname, pathname }: Location = window.location
    const subdomain = hostname?.split('.')[0]
    if (subdomain === 'opportunities') return true
    const sharedHost = hostname === EnvironmentConfig.TC_DOMAIN
        || ['www', 'platform-ui', 'localhost'].includes(subdomain)
    return sharedHost && /^\/(opportunities|challenges)(?:\/|$)/i.test(pathname)
}

export function sessionCookie(): string | undefined {
    // JWTs use URL-safe characters. Read the raw value so malformed percent escapes can also be discarded.
    return document.cookie.match(/(?:^|;\s*)tcjwt=([^;]*)/)?.[1]
}

function invalidMemberToken(token: string): boolean {
    try {
        const claims = decodeToken(token)
        return !hasVerifiedEmail(claims) || !claims.handle || !Number.isFinite(claims.exp)
            || !hasCompatibleLifetime(claims)
    } catch {
        return true
    }
}

function signOutOpportunities(token: string): boolean {
    if (!isOpportunitiesPage() || token !== sessionCookie()) return false
    const options = { domain: EnvironmentConfig.TC_DOMAIN, path: '/', secure: window.location.protocol === 'https:' }
    cookies.set(guestCookie, '1', options)
    const sessionCookies = ['tcjwt', 'tcsso']
    sessionCookies.forEach(name => {
        cookies.erase(name, options)
        cookies.erase(name, { path: '/' })
    })

    return true
}

// Member home requires authentication. A signed-out member can browse the public listing.
function showPublicListingForMemberHome(): void {
    const dedicatedHost = window.location.hostname.split('.')[0] === 'opportunities'
    const home = dedicatedHost ? '/home' : '/opportunities/home'
    if (window.location.pathname.replace(/\/$/, '')
        .toLowerCase() === home) {
        window.history.replaceState(undefined, '', dedicatedHost ? '/' : '/opportunities')
    }
}

export function isOpportunitiesGuest(reloadOnLogout?: boolean, offeredToken?: string): boolean {
    if (!isOpportunitiesPage()) return false
    const token = sessionCookie()
    if (token && invalidMemberToken(token)) {
        signOutOpportunities(token)
        showPublicListingForMemberHome()
        if (reloadOnLogout && !sessionCookie()) window.location.reload()
        return true
    }

    if (offeredToken && offeredToken !== token) return true
    if (!cookies.get(guestCookie)) return false
    if (token) {
        cookies.erase(guestCookie, { domain: EnvironmentConfig.TC_DOMAIN, path: '/' })
        return false
    }

    showPublicListingForMemberHome()
    return true
}

export function handleOpportunitiesUnauthorized(authorization: unknown): void {
    if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) return
    const token = authorization.slice(7)
    if (token === sessionCookie() && !invalidMemberToken(token) && decodeToken(token).exp <= Date.now() / 1000) {
        // A request can outlive its bearer while a tab is suspended. Accounts can still renew this session.
        return
    }

    if (signOutOpportunities(token)) {
        showPublicListingForMemberHome()
        if (!sessionCookie()) window.location.reload()
    }
}
