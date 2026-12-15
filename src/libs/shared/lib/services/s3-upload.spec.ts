/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports */
import { xhrPostAsync } from '~/libs/core'

import { uploadFile, waitForUploadScan } from './s3-upload'

jest.mock('~/config', () => ({ EnvironmentConfig: {} }), { virtual: true })
jest.mock('~/libs/core', () => ({ xhrPostAsync: jest.fn() }), { virtual: true })
jest.mock('~/libs/ui/lib/components/modals/upload-picker-event', () => ({
    notifyUploadPicker: jest.fn(),
}), { virtual: true })
jest.mock('@uppy/aws-s3', () => ({ __esModule: true, default: jest.fn() }))
jest.mock('@uppy/core', () => ({
    __esModule: true,
    default: class {
        file: unknown

        progress?: (percent: number) => void

        addPreProcessor(): this { return this }

        use(): this { return this }

        on(event: string, handler: (percent: number) => void): void {
            if (event === 'progress') this.progress = handler
        }

        addFile(input: { data: File; name: string; type: string }): string {
            this.file = {
                ...input,
                meta: {
                    session: {
                        bucket: 'attachments',
                        key: 'uppy/support/test/file.txt',
                        token: 'upload-token',
                        url: 'https://files.test/read',
                    },
                },
                progress: { uploadComplete: true },
                size: input.data.size,
            }
            return 'file'
        }

        getFile(): unknown { return this.file }

        async upload(): Promise<{ failed: never[] }> {
            this.progress?.(50)
            return { failed: [] }
        }

        destroy(): void {
            this.progress?.(0)
        }
    },
}))

describe('Shared single-file upload progress', () => {
    it('keeps completed uploads at 100 percent when Uppy cleanup emits zero progress', async () => {
        const onProgress = jest.fn()
        const file = new File(['notes'], 'file.txt', { type: 'text/plain' })
        const uploaded = await uploadFile(file, { onProgress, purpose: 'support' })
        expect(uploaded.url)
            .toBe('https://files.test/read')
        expect(onProgress.mock.calls)
            .toEqual([[50], [100]])
    })
})

const mockedPost = xhrPostAsync as jest.MockedFunction<typeof xhrPostAsync>

describe('Malware scan requests', () => {
    beforeEach(() => mockedPost.mockReset())

    it('starts the scan for scanned purposes as soon as the upload completes', async () => {
        mockedPost.mockResolvedValue({ status: 'pending' })
        const file = new File(['cv'], 'cv.pdf', { type: 'application/pdf' })
        await uploadFile(file, { purpose: 'cv' })
        expect(mockedPost)
            .toHaveBeenCalledWith(expect.stringMatching(/\/scans$/), { token: 'upload-token' })
    })

    it('does not fail the upload when the scan request fails', async () => {
        mockedPost.mockRejectedValue(new Error('unavailable'))
        const file = new File(['notes'], 'notes.txt', { type: 'text/plain' })
        await expect(uploadFile(file, { purpose: 'review' })).resolves.toBeTruthy()
    })

    it('does not request scans for unscanned or self-managed purposes', async () => {
        const file = new File(['x'], 'x.zip', { type: 'application/zip' })
        await uploadFile(file, { purpose: 'project' })
        await uploadFile(file, { purpose: 'forum' })
        expect(mockedPost).not.toHaveBeenCalled()
    })
})

describe('waitForUploadScan', () => {
    const respond = (status: string, ok = true): Response => ({
        json: () => Promise.resolve({ status }),
        ok,
        status: ok ? 200 : 503,
    } as unknown as Response)

    afterEach(() => jest.restoreAllMocks())

    it('polls the status endpoint until the scan finishes', async () => {
        const fetchMock = jest.fn()
            .mockResolvedValueOnce(respond('pending'))
            .mockResolvedValueOnce(respond('infected'))
        global.fetch = fetchMock as unknown as typeof fetch
        await expect(waitForUploadScan('https://files.test/read', { intervalMs: 1 }))
            .resolves.toBe('infected')
        expect(fetchMock)
            .toHaveBeenCalledWith('https://files.test/read/status', { cache: 'no-store', credentials: 'omit' })
    })

    it('reports pending when the scan outlasts the timeout', async () => {
        global.fetch = jest.fn()
            .mockResolvedValue(respond('pending')) as unknown as typeof fetch
        await expect(waitForUploadScan('https://files.test/read', { intervalMs: 1, timeoutMs: 5 }))
            .resolves.toBe('pending')
    })

    it('throws when every status request fails', async () => {
        global.fetch = jest.fn()
            .mockResolvedValue(respond('', false)) as unknown as typeof fetch
        await expect(waitForUploadScan('https://files.test/read', { intervalMs: 1, timeoutMs: 5 }))
            .rejects.toThrow('Scan status request failed')
    })
})
