import { describe, expect, it } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { importDocument } from './documents'

describe('document import', () => {
  it('normalizes Windows newlines and preserves Unicode', async () => {
    expect(await importDocument(new File(['first\r\n🦀'], 'draft.txt'))).toBe('first\n🦀')
  })
  it('preserves DOCX paragraph, run and tab boundaries', async () => {
    const body = '<w:document xmlns:w="urn:test"><w:p><w:r><w:t>A</w:t><w:tab/><w:t>B</w:t></w:r></w:p><w:p><w:t>C</w:t></w:p></w:document>'
    const zip = zipSync({ 'word/document.xml': strToU8(body) })
    expect(await importDocument(new File([new Uint8Array(zip)], 'sample.docx'))).toBe('A\tB\nC')
  })
  it('rejects unsupported and oversized files', async () => {
    await expect(importDocument(new File(['foo'], 'draft.exe'))).rejects.toThrow('Choose')
    await expect(importDocument(new File(['x'.repeat(100001)], 'large.txt'))).rejects.toThrow('100,000')
  })
})
