import { uploadFile, waitForUploadScan } from '~/libs/shared/lib/services/s3-upload'

export interface EngagementAttachmentUploadOptions {
    engagementId?: string
    assignmentId?: string
    category?: string
    onProgress?: (percent: number) => void
    /** Called once the upload finishes and the malware scan of a CV begins. */
    onScanning?: () => void
}

export interface EngagementAttachmentUploadResult {
    url: string
    handle: string
    key?: string
    filename: string
    mimetype?: string
    size?: number
}

export const CV_INFECTED_MESSAGE
    = 'This CV failed our malware scan and was not uploaded. Please upload a different file.'

/**
 * Uploads an engagement attachment. CVs are scanned before the form keeps them:
 * a CV flagged by the malware scan is rejected so it is never attached to an
 * application. Other attachments are scanned in the background and are served
 * only once clean.
 *
 * @param file local file.
 * @param options upload context, progress, and scan callbacks.
 * @returns the stored file.
 * @throws Error with CV_INFECTED_MESSAGE when the CV is quarantined, or when the upload fails.
 */
export const uploadEngagementAttachment = async (
    file: File,
    options: EngagementAttachmentUploadOptions = {},
): Promise<EngagementAttachmentUploadResult> => {
    const isCv = options.category === 'application-cv'
    const uploaded = await uploadFile(file, {
        contextId: options.engagementId,
        onProgress: options.onProgress,
        purpose: isCv ? 'cv' : 'engagement',
    })
    if (!isCv) return uploaded

    options.onScanning?.()
    // A scan that outlasts the wait, or a status service that is unreachable,
    // keeps the CV: downloads are still served only after a clean verdict.
    const status = await waitForUploadScan(uploaded.url)
        .catch(() => 'pending' as const)
    if (status === 'infected') throw new Error(CV_INFECTED_MESSAGE)
    return uploaded
}

export default uploadEngagementAttachment
