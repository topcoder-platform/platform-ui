interface Grecaptcha {
    ready: (callback: () => void) => void
    execute: (siteKey: string, options: { action: string }) => Promise<string>
}

declare global {
    interface Window {
        grecaptcha?: Grecaptcha
    }
}

const RECAPTCHA_SCRIPT_ID = 'tc-recaptcha-v3'
const RECAPTCHA_LOAD_TIMEOUT_MS = 10000

const scriptPromises = new Map<string, Promise<Grecaptcha>>()

/**
 * Loads the Google reCAPTCHA v3 script for a site key once per page.
 *
 * @param siteKey public reCAPTCHA v3 site key.
 * @returns the ready `grecaptcha` client.
 * @throws when the script cannot be loaded (blocked, offline or timed out); the cached
 * promise is cleared so a later call can retry.
 */
export function loadRecaptcha(siteKey: string): Promise<Grecaptcha> {
    const cached = scriptPromises.get(siteKey)
    if (cached) {
        return cached
    }

    const promise = new Promise<Grecaptcha>((resolve, reject) => {
        const timeout = window.setTimeout(() => {
            reject(new Error('reCAPTCHA did not load in time'))
        }, RECAPTCHA_LOAD_TIMEOUT_MS)

        const onReady = (): void => {
            const client = window.grecaptcha
            if (!client) {
                window.clearTimeout(timeout)
                reject(new Error('reCAPTCHA is unavailable'))
                return
            }

            client.ready(() => {
                window.clearTimeout(timeout)
                resolve(client)
            })
        }

        if (window.grecaptcha) {
            onReady()
            return
        }

        document.getElementById(RECAPTCHA_SCRIPT_ID)
            ?.remove()

        const script = document.createElement('script')
        script.id = RECAPTCHA_SCRIPT_ID
        script.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(siteKey)}`
        script.async = true
        script.defer = true
        script.onload = onReady
        script.onerror = () => {
            window.clearTimeout(timeout)
            reject(new Error('reCAPTCHA failed to load'))
        }

        document.head.appendChild(script)
    })

    promise.catch(() => scriptPromises.delete(siteKey))
    scriptPromises.set(siteKey, promise)

    return promise
}

/**
 * Gets a fresh reCAPTCHA v3 token for one form submission.
 *
 * @param siteKey public reCAPTCHA v3 site key.
 * @param action action name recorded with the token; the server checks it matches.
 * @returns a single-use token, valid for two minutes.
 * @throws when reCAPTCHA cannot be loaded or does not return a token.
 */
export async function getRecaptchaToken(siteKey: string, action: string): Promise<string> {
    const client = await loadRecaptcha(siteKey)
    const token = await client.execute(siteKey, { action })

    if (!token) {
        throw new Error('reCAPTCHA did not return a token')
    }

    return token
}
