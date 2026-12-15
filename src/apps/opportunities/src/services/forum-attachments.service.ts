import {
    pickFiles,
    requestUploadScan,
    UploadedFile,
    uploadFile,
} from '~/libs/shared/lib/services/s3-upload'

/**
 * Extensions accepted by the Files API forum allowlist. HTML, SVG, scripts, and
 * executables are rejected; the server also verifies the MIME type.
 */
export const FORUM_ATTACHMENT_EXTENSIONS: string[] = [
    '.7z', '.bmp', '.csv', '.doc', '.docx', '.gif', '.gz', '.jpeg', '.jpg', '.json', '.log', '.pdf',
    '.png', '.ppt', '.pptx', '.rar', '.tar', '.tgz', '.tif', '.tiff', '.txt', '.webp', '.xls', '.xlsx',
    '.xml', '.zip',
]

function assertAllowedType(filename: string): void {
    const dot = filename.lastIndexOf('.')
    const extension = dot === -1 ? '' : filename.slice(dot)
        .toLowerCase()
    if (!FORUM_ATTACHMENT_EXTENSIONS.includes(extension)) {
        throw new Error('This file type is not allowed for forum attachments.')
    }
}

/**
 * Sends a completed upload to the AV scanner. The file is served only after
 * the scan passes; until then its link reports that scanning is in progress.
 * @throws Error when the file was flagged as malicious.
 */
async function scanAttachment(file: UploadedFile): Promise<UploadedFile> {
    if (await requestUploadScan(file) === 'infected') {
        throw new Error(`${file.filename} failed the malware scan and cannot be attached.`)
    }

    return file
}

/** Uploads a selected forum attachment using the shared Uppy S3 uploader.
 * @param file Image or downloadable attachment, limited to 25 MiB.
 * @returns Escaped Markdown link using the durable HTTPS URL.
 * @throws Error for invalid size/type/configuration/response, upload failure, or malware.
 */
export async function uploadForumAttachment(file: File): Promise<string> {
    if (!file.size || file.size > 25 * 1024 * 1024) throw new Error('Choose a file between 1 byte and 25 MB.')
    assertAllowedType(file.name)
    const result = await uploadFile(file, { purpose: 'forum' })
    return attachmentMarkdown(await scanAttachment(result))
}

function attachmentMarkdown(file: UploadedFile): string {
    const url = new URL(file.url)
    if (url.protocol !== 'https:') throw new Error('The upload service returned an invalid attachment URL.')
    const label = file.filename.replace(/[\\[\]<>]/g, '')
        .replace(/[\r\n]/g, ' ') || 'Attachment'
    const image = /^image\/(png|jpeg|gif|webp)$/.test(file.mimetype)
    return `${image ? '!' : ''}[${label}](<${url.href}>)`
}

/** Opens the upload dashboard and submits every completed upload for scanning.
 * @returns Markdown links for the uploaded files, or an empty string when none were added.
 * @throws Error when an upload is flagged as malicious or cannot be submitted for scanning.
 */
export async function pickForumAttachments(): Promise<string> {
    const files = await pickFiles({ allowedFileTypes: FORUM_ATTACHMENT_EXTENSIONS, maxFiles: 4, purpose: 'forum' })
    const scanned = await Promise.all(files.map(scanAttachment))
    return scanned.map(attachmentMarkdown)
        .join('\n')
}

export type ForumAttachmentStatus = 'clean' | 'infected' | 'pending' | 'unavailable'

/**
 * Detects a durable Files API download link, the only attachment URLs that are
 * malware-scanned and expose scan status.
 * @param url authored link or image source.
 * @param uploadsApiUrl configured Files API base URL.
 * @returns true for `<uploadsApiUrl>/<token>` links.
 * @throws Does not throw.
 */
export function isScannedAttachmentUrl(url: string | undefined, uploadsApiUrl: string): boolean {
    if (!url || !uploadsApiUrl) return false
    const base = uploadsApiUrl.replace(/\/+$/, '')
    return url.startsWith(`${base}/`) && /^[A-Za-z0-9_.-]+$/.test(url.slice(base.length + 1))
}

/**
 * Reads an attachment's scan state from the Files API without downloading it.
 * Anonymous, so guests viewing public forums see the same indicator.
 * @param url durable Files API download link.
 * @returns current scan verdict.
 * @throws Error when the status request fails.
 */
export async function getForumAttachmentStatus(url: string): Promise<ForumAttachmentStatus> {
    const response = await fetch(`${url}/status`, { cache: 'no-store', credentials: 'omit' })
    if (!response.ok) throw new Error(`Attachment status request failed (${response.status}).`)
    const body: { status?: ForumAttachmentStatus } = await response.json()
    if (!body.status) throw new Error('Attachment status response was invalid.')
    return body.status
}
