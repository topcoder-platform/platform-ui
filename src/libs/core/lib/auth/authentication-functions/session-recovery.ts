import { decodeToken } from '@topcoder-platform/tc-auth-lib'
import { EnvironmentConfig } from '~/config'

import { hasVerifiedEmail } from './email-verification'

export const sessionRecoveryEvent = 'tc-session-recovery'

function enforcesSessionLifetime(): boolean {
    return ['dev', 'prod'].includes(EnvironmentConfig.ENV)
}

export function hasCompatibleLifetime(claims: { exp: number, iat: number }): boolean {
    return !enforcesSessionLifetime() || (Number.isFinite(claims.iat) && Number.isFinite(claims.exp)
        && claims.exp > claims.iat && claims.exp - claims.iat <= 86400)
}

export function needsSessionRecovery(token?: string | null): boolean {
    if (!enforcesSessionLifetime() || !token) return false
    try {
        const claims = decodeToken(token)
        return hasVerifiedEmail(claims) && !hasCompatibleLifetime(claims)
    } catch {
        return false
    }
}
