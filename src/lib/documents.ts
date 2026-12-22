// Imported on demand. Extract plain text only, never render embedded document markup.
export async function importDocument(file: File) {
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose a file smaller than 20 MB.')
  const ext = file.name.split('.').pop()?.toLowerCase()
  let text = ''
  if (ext === 'txt') text = await file.text()
  else if (ext === 'docx') {
    const { unzipSync, strFromU8 } = await import('fflate')
    const name = 'word/document.xml'
    const data = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: f => f.name === name && f.originalSize <= 8 * 1024 * 1024,
    })[name]
    if (!data) throw new Error('Cannot find a readable Word document under 8 MB of XML.')
    const xml = new DOMParser().parseFromString(strFromU8(data), 'application/xml')
    if (xml.querySelector('parsererror')) throw new Error('This Word file is damaged.')
    text = Array.from(xml.getElementsByTagNameNS('*', 'p'), p =>
      Array.from(p.getElementsByTagNameNS('*', '*'), node => {
        if (node.localName === 't') return node.textContent ?? ''
        if (node.localName === 'tab') return '\t'
        if (node.localName === 'br' || node.localName === 'cr') return '\n'
        return ''
      }).join('')
    ).join('\n')
  } else if (ext === 'pdf') {
    const pdf = await import('pdfjs-dist')
    pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    const task = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
    try {
      const doc = await task.promise
      if (doc.numPages > 300) throw new Error('Split the PDF into sections of 300 pages or fewer.')
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i)
        const content = await page.getTextContent()
        for (const item of content.items) {
          if ('str' in item) text += item.str + (item.hasEOL ? '\n' : '')
        }
        text += '\n'
        page.cleanup()
        if (text.length > 200000) break
      }
    } finally {
      await task.destroy()
    }
  } else throw new Error('Choose a .txt, .docx or .pdf file.')
  text = text.replace(/\r\n?/g, '\n').trimEnd()
  if (!text) throw new Error('No readable text found. For scans, open Extract Text and use a page image.')
  if (Array.from(text).length > 100000) throw new Error('Split the document into runs of 100,000 characters or fewer.')
  return text
}
