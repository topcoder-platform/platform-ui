import { getRecaptchaToken, loadRecaptcha } from './recaptcha.utils'

describe('recaptcha.utils', () => {
    afterEach(() => {
        delete window.grecaptcha
        document.head.innerHTML = ''
    })

    it('loads the v3 script once and returns a token for the action', async () => {
        const execute = jest.fn()
            .mockResolvedValue('token-123')
        const pending = getRecaptchaToken('site-key-a', 'engagement_lead_intake')

        const scripts = document.head.querySelectorAll('script')
        expect(scripts)
            .toHaveLength(1)
        expect(scripts[0].src)
            .toBe('https://www.google.com/recaptcha/api.js?render=site-key-a')

        window.grecaptcha = { execute, ready: (callback: () => void) => callback() }
        scripts[0].dispatchEvent(new Event('load'))

        await expect(pending)
            .resolves
            .toBe('token-123')
        expect(execute)
            .toHaveBeenCalledWith('site-key-a', { action: 'engagement_lead_intake' })

        await loadRecaptcha('site-key-a')
        expect(document.head.querySelectorAll('script'))
            .toHaveLength(1)
    })

    it('rejects when the script fails to load and retries on the next call', async () => {
        const pending = loadRecaptcha('site-key-b')
        document.head.querySelector('script')
            ?.dispatchEvent(new Event('error'))

        await expect(pending)
            .rejects
            .toThrow('reCAPTCHA failed to load')

        const retry = loadRecaptcha('site-key-b')
        expect(document.head.querySelectorAll('script'))
            .toHaveLength(1)
        window.grecaptcha = { execute: jest.fn(), ready: (callback: () => void) => callback() }
        document.head.querySelector('script')
            ?.dispatchEvent(new Event('load'))

        await expect(retry)
            .resolves
            .toBe(window.grecaptcha)
    })

    it('rejects when reCAPTCHA returns an empty token', async () => {
        window.grecaptcha = {
            execute: jest.fn()
                .mockResolvedValue(''),
            ready: (callback: () => void) => callback(),
        }

        await expect(getRecaptchaToken('site-key-c', 'engagement_lead_intake'))
            .rejects
            .toThrow('reCAPTCHA did not return a token')
    })
})
