import { decodeToken } from '@topcoder-platform/tc-auth-lib'
import { EnvironmentConfig } from '~/config'

import { hasVerifiedEmail } from './email-verification'

export const sessionRecoveryEvent = 'tc-session-recovery'

export function needsSessionRecovery(token?: string | null): boolean {
    if (EnvironmentConfig.ENV !== 'dev' || !token) return false
    try {
        const claims = decodeToken(token)
        return hasVerifiedEmail(claims)
            && !(Number.isFinite(claims.iat) && Number.isFinite(claims.exp)
                && claims.exp > claims.iat && claims.exp - claims.iat <= 86400)
    } catch {
        return false
    }
}
