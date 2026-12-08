import { StrictMode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, Root } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'

import { PlatformApp } from '~/apps/platform'

import { login } from './libs/core/lib/auth/authentication-functions/authentication-url.config'
import {
    isOpportunitiesGuest,
    sessionCookie,
} from './libs/core/lib/auth/authentication-functions/opportunities-session'
import {
    needsSessionRecovery,
    sessionRecoveryEvent,
} from './libs/core/lib/auth/authentication-functions/session-recovery'

const root: Root = createRoot(document.getElementById('root') as Element)
const recoveryMarker = 'tc-session-recovery-attempted'
let recovering = false

function recoverSession(): void {
    if (recovering) return
    recovering = true
    const recoveryUrl = `${login(window.location.href)}&recoverSession=1`
    // Unmount route guards before a rejected token can trigger the ordinary login redirect.
    flushSync(() => root.render(
        <main>
            <h1>Renew your session</h1>
            <p>Your session needs a new sign-in to continue.</p>
            <a href={recoveryUrl}>Continue to sign in</a>
        </main>,
    ))
    try {
        if (window.sessionStorage.getItem(recoveryMarker)) return
        window.sessionStorage.setItem(recoveryMarker, '1')
    } catch {
        // The sign-in link also works when browser storage is unavailable.
        return
    }

    window.location.replace(recoveryUrl)
}

window.addEventListener(sessionRecoveryEvent, recoverSession)
if (!isOpportunitiesGuest() && needsSessionRecovery(sessionCookie())) {
    recoverSession()
} else {
    try {
        window.sessionStorage.removeItem(recoveryMarker)
    } catch {
        // Guests and users with compatible cookies can continue without session storage.
    }

    root.render(
        <StrictMode>
            <BrowserRouter>
                <PlatformApp />
            </BrowserRouter>
        </StrictMode>,
    )
}
