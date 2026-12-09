import { configureConnector, decodeToken, getFreshToken } from '@topcoder-platform/tc-auth-lib'
import { EnvironmentConfig, ToolTitle } from '~/config'

import { PlatformRoute } from '../../router'
import { logError } from '../../logger'

import { AuthenticationRegistrationSource } from './authentication-reg-source.enum'
import { authentication as authenticationUrl } from './authentication-url.config'
import { hasVerifiedEmail } from './email-verification'
import { isOpportunitiesGuest } from './opportunities-session'
import { needsSessionRecovery, sessionRecoveryEvent } from './session-recovery'

let renewalTimer: ReturnType<typeof setTimeout> | undefined
let pending: Promise<string | undefined> | undefined
let connectorConfigured = false

function ensureConnector(): void {
    if (connectorConfigured) return
    configureConnector({
        connectorUrl: authenticationUrl,
        frameId: 'tc-accounts-iframe',
        mockMode: undefined,
        mockToken: undefined,
    })
    connectorConfigured = true
}

export function getRegistrationSource(
    activeTool: PlatformRoute | undefined,
): AuthenticationRegistrationSource | undefined {

    switch (activeTool?.id) {

        // currently, there is no reg source for members
        case ToolTitle.tcAcademy:
            return undefined

        // currently, the work tool and the platform
        // landing page use the reg source of selfService
        default:
            return AuthenticationRegistrationSource.work
    }
}

async function readSession(): Promise<string | undefined> {
    try {
        ensureConnector()
        const token = await getFreshToken()
        if (!token || isOpportunitiesGuest(true, token)) return undefined
        if (needsSessionRecovery(token)) {
            window.dispatchEvent(new Event(sessionRecoveryEvent))
            return undefined
        }

        const claims = decodeToken(token)
        if (!hasVerifiedEmail(claims) || !Number.isFinite(claims.exp) || claims.exp * 1000 <= Date.now()) {
            return undefined
        }

        const delay = (claims.exp - EnvironmentConfig.REAUTH_OFFSET) * 1000 - Date.now()
        renewalTimer = setTimeout(initializeAsync, Math.max(1000, delay))
        return token
    } catch (error) {
        logError(error instanceof Error ? error.message : String(error))
        return undefined
    }
}

export async function initializeAsync(): Promise<string | undefined> {
    if (isOpportunitiesGuest(true)) return undefined
    if (!pending) {
        clearTimeout(renewalTimer)
        pending = readSession()
            .finally(() => { pending = undefined })
    }

    return pending
}
