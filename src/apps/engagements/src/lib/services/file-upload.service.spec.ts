import { uploadFile, waitForUploadScan } from '~/libs/shared/lib/services/s3-upload'

import { CV_INFECTED_MESSAGE, uploadEngagementAttachment } from './file-upload.service'

jest.mock('~/libs/shared/lib/services/s3-upload', () => ({
    uploadFile: jest.fn(),
    waitForUploadScan: jest.fn(),
}), { virtual: true })

const mockedUpload = uploadFile as jest.MockedFunction<typeof uploadFile>
const mockedWait = waitForUploadScan as jest.MockedFunction<typeof waitForUploadScan>
const uploaded = {
    container: 'scan-dmz',
    filename: 'cv.pdf',
    handle: 'uppy/cv/cv.pdf',
    key: 'uppy/cv/cv.pdf',
    mimetype: 'application/pdf',
    originalFilename: 'cv.pdf',
    size: 10,
    uploadToken: 'token',
    url: 'https://files.test/handle',
}
const file = new File(['cv'], 'cv.pdf', { type: 'application/pdf' })

describe('uploadEngagementAttachment', () => {
    beforeEach(() => {
        jest.clearAllMocks()
        mockedUpload.mockResolvedValue(uploaded)
    })

    it('keeps a CV only after the malware scan reports it clean', async () => {
        mockedWait.mockResolvedValue('clean')
        const onScanning = jest.fn()
        await expect(uploadEngagementAttachment(file, { category: 'application-cv', onScanning }))
            .resolves.toEqual(uploaded)
        expect(mockedUpload)
            .toHaveBeenCalledWith(file, expect.objectContaining({ purpose: 'cv' }))
        expect(onScanning)
            .toHaveBeenCalledTimes(1)
        expect(mockedWait)
            .toHaveBeenCalledWith(uploaded.url)
    })

    it('rejects a CV that the malware scan quarantines', async () => {
        mockedWait.mockResolvedValue('infected')
        await expect(uploadEngagementAttachment(file, { category: 'application-cv' }))
            .rejects.toThrow(CV_INFECTED_MESSAGE)
    })

    it('keeps a CV whose scan is still running or unreachable; downloads stay gated', async () => {
        mockedWait.mockResolvedValueOnce('pending')
        await expect(uploadEngagementAttachment(file, { category: 'application-cv' }))
            .resolves.toEqual(uploaded)
        mockedWait.mockRejectedValueOnce(new Error('offline'))
        await expect(uploadEngagementAttachment(file, { category: 'application-cv' }))
            .resolves.toEqual(uploaded)
    })

    it('does not wait for scans of other engagement attachments', async () => {
        await uploadEngagementAttachment(file, { category: 'experience' })
        expect(mockedUpload)
            .toHaveBeenCalledWith(file, expect.objectContaining({ purpose: 'engagement' }))
        expect(mockedWait).not.toHaveBeenCalled()
    })
})
