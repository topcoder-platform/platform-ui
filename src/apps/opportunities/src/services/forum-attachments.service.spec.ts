import { pickFiles, requestUploadScan, uploadFile } from '~/libs/shared/lib/services/s3-upload'

import {
    getForumAttachmentStatus,
    isScannedAttachmentUrl,
    pickForumAttachments,
    uploadForumAttachment,
} from './forum-attachments.service'

jest.mock('~/libs/shared/lib/services/s3-upload', () => ({
    pickFiles: jest.fn(), requestUploadScan: jest.fn(), uploadFile: jest.fn(),
}), { virtual: true })

describe('forum attachments', () => {
    beforeEach(() => {
        (uploadFile as jest.Mock).mockImplementation(async file => ({
            filename: file.name, mimetype: file.type, uploadToken: 'grant', url: 'https://files.example/file',
        }));
        (requestUploadScan as jest.Mock).mockReset()
            .mockResolvedValue('pending')
    })
    it('uploads XML as a downloadable attachment without modifying its bytes', async () => {
        const file = new File(['<document/>'], 'document.xml', { type: 'application/xml' })
        await expect(uploadForumAttachment(file)).resolves.toBe('[document.xml](<https://files.example/file>)')
        expect(uploadFile)
            .toHaveBeenCalledWith(file, { purpose: 'forum' })
    })
    it('embeds safe images and strips Markdown syntax from the filename', async () => {
        await expect(uploadForumAttachment(new File(['image'], 'a[bad].png', { type: 'image/png' })))
            .resolves.toBe('![abad.png](<https://files.example/file>)')
    })
    it('rejects active content before uploading and rejects insecure URLs', async () => {
        await Promise.all(['image.svg', 'page.html', 'run.exe', 'noextension'].map(name => (
            expect(uploadForumAttachment(new File(['x'], name))).rejects.toThrow('not allowed')
        )))

        expect(uploadFile).not.toHaveBeenCalled();
        (uploadFile as jest.Mock).mockResolvedValue({ url: 'http://insecure.example/file' })
        await expect(uploadForumAttachment(new File(['x'], 'file.txt'))).rejects.toThrow('invalid attachment URL')
    })
    it('submits each completed upload for malware scanning and rejects infected files', async () => {
        await uploadForumAttachment(new File(['x'], 'notes.txt', { type: 'text/plain' }))
        expect(requestUploadScan)
            .toHaveBeenCalledWith(expect.objectContaining({ uploadToken: 'grant' }));
        (requestUploadScan as jest.Mock).mockResolvedValueOnce('infected')
        await expect(uploadForumAttachment(new File(['x'], 'eicar.zip', { type: 'application/zip' })))
            .rejects.toThrow('failed the malware scan')
    })
    it('rejects empty files before uploading', async () => {
        await expect(uploadForumAttachment(new File([], 'empty.txt'))).rejects.toThrow('25 MB')
    })
    it('inserts dashboard uploads and handles closing without selecting a file', async () => {
        (pickFiles as jest.Mock).mockResolvedValueOnce([
            { filename: 'image.png', mimetype: 'image/png', url: 'https://files.example/image' },
            { filename: 'notes.txt', mimetype: 'text/plain', url: 'https://files.example/text' },
        ])
            .mockResolvedValueOnce([])
        await expect(pickForumAttachments()).resolves.toBe(
            '![image.png](<https://files.example/image>)\n[notes.txt](<https://files.example/text>)',
        )
        expect(requestUploadScan)
            .toHaveBeenCalledTimes(2)
        expect((pickFiles as jest.Mock).mock.calls[0][0].allowedFileTypes)
            .not.toContain('.svg')
        await expect(pickForumAttachments()).resolves.toBe('')
    })

})

describe('forum attachment scan status', () => {
    const api = 'https://api.topcoder-dev.com/v6/uploads/files'
    it('recognizes only durable Files API download links', () => {
        expect(isScannedAttachmentUrl(`${api}/abcdefghijklmnopqrstuvwxyz012345`, api))
            .toBe(true)
        expect(isScannedAttachmentUrl(`${api}/abc/status`, api))
            .toBe(false)
        expect(isScannedAttachmentUrl('https://cdn.example/file.png', api))
            .toBe(false)
        expect(isScannedAttachmentUrl(undefined, api))
            .toBe(false)
    })
    it('reads status anonymously without caching', async () => {
        const fetchMock = jest.fn()
            .mockResolvedValue({ json: async () => ({ status: 'pending' }), ok: true })
        global.fetch = fetchMock as unknown as typeof fetch
        await expect(getForumAttachmentStatus(`${api}/handle`)).resolves.toBe('pending')
        expect(fetchMock)
            .toHaveBeenCalledWith(`${api}/handle/status`, { cache: 'no-store', credentials: 'omit' })
        fetchMock.mockResolvedValue({ ok: false, status: 429 })
        await expect(getForumAttachmentStatus(`${api}/handle`)).rejects.toThrow('429')
    })
})
