import type { AwsBody } from '@uppy/aws-s3'
import type { Uppy as UppyInstance, UppyFile } from '@uppy/core'
import { EnvironmentConfig } from '~/config'
import { xhrPostAsync } from '~/libs/core'
import { notifyUploadPicker } from '~/libs/ui/lib/components/modals/upload-picker-event'
import type DashboardPlugin from '@uppy/dashboard'

export type UploadPurpose = 'submission' | 'cv' | 'engagement' | 'review' | 'forum' | 'project' | 'showcase' | 'support'

export interface UploadedFile {
    url: string
    key: string
    handle: string
    container: string
    filename: string
    originalFile?: Blob
    originalFilename: string
    mimetype: string
    size: number
    /** Upload grant, used to request server-side follow-up such as malware scanning. */
    uploadToken: string
}

interface UploadSession {
    token: string
    key: string
    bucket: string
    url: string
    partSize: number
}

type UploadMeta = Record<string, unknown> & { session?: UploadSession }

interface UploadOptions {
    purpose: UploadPurpose
    contextId?: string
    onProgress?: (percent: number) => void
    signal?: AbortSignal
    maxFiles?: number
    allowedFileTypes?: string[]
}

const PART_SIZE = 10 * 1024 * 1024
const apiUrl = (): string => EnvironmentConfig.UPLOADS_API_URL
const cancelled = (): DOMException => new DOMException('Upload cancelled.', 'AbortError')

function uploadedFile(file: UppyFile<UploadMeta, AwsBody>): UploadedFile {
    const session = file.meta.session
    if (!session || !file.progress.uploadComplete) throw new Error('File upload did not complete.')
    return {
        container: session.bucket,
        filename: file.name || 'file',
        handle: session.key,
        key: session.key,
        mimetype: file.type,
        originalFile: file.data instanceof Blob ? file.data : undefined,
        originalFilename: file.name || 'file',
        size: file.size || 0,
        uploadToken: session.token,
        url: session.url,
    }
}

/** Shared Uppy 6 transport. Credentials and destination decisions stay on the API. */
async function createUploader(options: UploadOptions): Promise<UppyInstance<UploadMeta, AwsBody>> {
    const [{ default: Uppy }, { default: AwsS3 }]: [
        typeof import('@uppy/core'), typeof import('@uppy/aws-s3'),
    ] = await Promise.all([
        import('@uppy/core'), import('@uppy/aws-s3'),
    ])
    const sessions = new Map<string, UploadSession>()
    const maxFileSize = options.purpose === 'support' ? 2 * 1024 * 1024
        : options.purpose === 'cv' ? 8 * 1024 * 1024
            : options.purpose === 'forum' ? 25 * 1024 * 1024 : 500 * 1024 * 1024
    const allowedFileTypes = options.purpose === 'submission' ? ['.zip']
        : options.purpose === 'cv' ? ['.pdf', '.docx'] : options.allowedFileTypes
    const uppy = new Uppy<UploadMeta, AwsBody>({
        autoProceed: false,
        restrictions: { allowedFileTypes, maxFileSize, maxNumberOfFiles: options.maxFiles || 1, minFileSize: 1 },
    })
    uppy.addPreProcessor(async ids => {
        await Promise.all(ids.map(async id => {
            const file = uppy.getFile(id)
            if (!file || file.meta.session) return
            const session = await xhrPostAsync<{
                purpose: UploadPurpose; filename: string; contentType: string; size: number; contextId?: string
            }, UploadSession>(`${apiUrl()}/sessions`, {
                contentType: file.type || 'application/octet-stream',
                contextId: options.contextId,
                filename: file.name || 'file',
                purpose: options.purpose,
                size: file.size || 0,
            }, { signal: options.signal })
            if (!uppy.getFile(id) || options.signal?.aborted) throw cancelled()
            sessions.set(session.key, session)
            uppy.setFileMeta(id, { session })
        }))
    })
    uppy.use(AwsS3<UploadMeta, AwsBody>, {
        generateObjectKey: file => {
            if (!file.meta.session) throw new Error('Upload session is missing.')
            return file.meta.session.key
        },
        getChunkSize: () => PART_SIZE,
        signRequest: async request => {
            const session = sessions.get(request.key)
            if (!session) throw new Error('Upload session is missing.')
            // AbortMultipartUpload must still be signed after the UI is cancelled.
            return xhrPostAsync<object, { url: string }>(`${apiUrl()}/sign`, {
                ...request,
                token: session.token,
            })
        },
    })
    uppy.on('progress', progress => options.onProgress?.(Math.min(99, Math.round(progress))))
    return uppy
}

export type UploadScanStatus = 'clean' | 'infected' | 'pending'

/**
 * Purposes whose files the Files API serves only after a malware-scan verdict.
 * Submissions are scanned by their own pipeline; project and showcase files are not scanned.
 */
export const SCANNED_UPLOAD_PURPOSES: ReadonlySet<UploadPurpose> = new Set<UploadPurpose>([
    'cv',
    'engagement',
    'forum',
    'review',
    'support',
])

/**
 * Submits a completed upload for server-side malware scanning.
 * @param file completed upload returned by uploadFile or pickFiles.
 * @returns the current verdict; files are only served once `clean`.
 * @throws Error when the upload API rejects the request.
 */
export async function requestUploadScan(file: UploadedFile): Promise<UploadScanStatus> {
    const result = await xhrPostAsync<{ token: string }, { status: UploadScanStatus }>(
        `${apiUrl()}/scans`,
        { token: file.uploadToken },
    )
    return result.status
}

/**
 * Starts the malware scan as soon as an upload completes, so the file is usually
 * servable by the time someone opens it. Forum code requests (and checks) its own
 * scans. Failures are ignored: the Files API also starts a scan on first access.
 * @param purpose upload purpose.
 * @param files completed uploads.
 */
function startScans(purpose: UploadPurpose, files: UploadedFile[]): void {
    if (purpose === 'forum' || !SCANNED_UPLOAD_PURPOSES.has(purpose)) return
    files.forEach(file => {
        requestUploadScan(file)
            .catch(() => undefined)
    })
}

/**
 * Reads the scan verdict for a Files API download URL without downloading it.
 * @param url download URL returned for a completed upload.
 * @returns verdict, or `unavailable` when the upload never completed.
 * @throws Error when the status request fails.
 */
export async function getUploadScanStatus(url: string): Promise<UploadScanStatus | 'unavailable'> {
    const response = await fetch(`${url}/status`, { cache: 'no-store', credentials: 'omit' })
    if (!response.ok) throw new Error(`Scan status request failed (${response.status}).`)
    const body = await response.json() as { status?: UploadScanStatus | 'unavailable' }
    return body.status ?? 'pending'
}

const wait = (ms: number, signal?: AbortSignal): Promise<void> => new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
        clearTimeout(timer)
        reject(cancelled())
    }, { once: true })
})

/**
 * Polls a download URL until its malware scan finishes or the timeout passes.
 * @param url download URL returned for a completed upload.
 * @param options polling interval, overall timeout, and cancellation signal.
 * @returns the final verdict, or `pending` when scanning outlasts the timeout.
 * @throws Error when every status request fails; DOMException when cancelled.
 */
export async function waitForUploadScan(
    url: string,
    options: { intervalMs?: number, timeoutMs?: number, signal?: AbortSignal } = {},
): Promise<UploadScanStatus | 'unavailable'> {
    const deadline = Date.now() + (options.timeoutMs ?? 90_000)
    const poll = async (reachedBefore: boolean): Promise<UploadScanStatus | 'unavailable'> => {
        let error: unknown
        let reached = reachedBefore
        try {
            const status = await getUploadScanStatus(url)
            if (status !== 'pending') return status
            reached = true
        } catch (caught) {
            error = caught
        }

        if (Date.now() >= deadline) {
            if (!reached && error) throw error
            return 'pending'
        }

        await wait(options.intervalMs ?? 2_000, options.signal)
        return poll(reached)
    }

    return poll(false)
}

/** Upload one local file while retaining the calling form's simple native file input. */
export async function uploadFile(file: File, options: UploadOptions): Promise<UploadedFile> {
    if (options.signal?.aborted) throw cancelled()
    let complete = false
    const uppy = await createUploader({
        ...options,
        onProgress: percent => { if (!complete) options.onProgress?.(percent) },
    })
    let abort: (() => void) | undefined
    try {
        if (options.signal?.aborted) throw cancelled()
        const id = uppy.addFile({ data: file, name: file.name, type: file.type || 'application/octet-stream' })
        const aborted = new Promise<never>((resolve, reject) => {
            abort = () => { uppy.cancelAll(); reject(cancelled()) }
            options.signal?.addEventListener('abort', abort, { once: true })
        })
        const result = await Promise.race([uppy.upload(), aborted])
        if (!result || result.failed?.length) throw new Error(result?.failed?.[0]?.error || 'File upload failed.')
        const uploaded = uploadedFile(uppy.getFile(id))
        // Destroying Uppy removes files and emits a final zero-progress event.
        // Keep successful uploads at 100% while cleanup runs.
        complete = true
        options.onProgress?.(100)
        startScans(options.purpose, [uploaded])
        return uploaded
    } finally {
        if (abort) options.signal?.removeEventListener('abort', abort)
        uppy.destroy()
    }
}

/** Dashboard for attachments: drag/drop, previews, progress, retry and cancellation. */
export async function pickFiles(options: UploadOptions): Promise<UploadedFile[]> {
    const uppy = await createUploader(options)
    const { default: Dashboard }: typeof import('@uppy/dashboard') = await import('@uppy/dashboard')
    await Promise.all([
        import('@uppy/core/css/style.min.css'),
        import('@uppy/dashboard/css/style.min.css'),
    ])
    return new Promise((resolve, reject) => {
        try {
            uppy.use(Dashboard, {
                closeAfterFinish: false,
                doneButtonHandler: () => uppy.getPlugin<DashboardPlugin<UploadMeta, AwsBody>>('Dashboard')
                    ?.closeModal(),
                hideProgressDetails: false,
                proudlyDisplayPoweredByUppy: false,
            })
            uppy.on('dashboard:modal-closed', () => {
                const files = uppy.getFiles()
                    .filter(file => file.progress.uploadComplete)
                    .map(uploadedFile)
                uppy.destroy()
                notifyUploadPicker(false)
                startScans(options.purpose, files)
                resolve(files)
            })
            notifyUploadPicker(true)
            uppy.getPlugin<DashboardPlugin<UploadMeta, AwsBody>>('Dashboard')
                ?.openModal()
        } catch (error) {
            uppy.destroy()
            notifyUploadPicker(false)
            reject(error)
        }
    })
}
