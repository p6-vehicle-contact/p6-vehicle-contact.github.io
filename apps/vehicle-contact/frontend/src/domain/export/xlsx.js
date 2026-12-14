// A very small .xlsx writer (owner 2026-12-13: reports as Excel): one sheet of text and number cells in a ZIP without
// compression — no library to keep up to date. Text is written as inline strings, so a value that starts with = + - @ is
// never read as a formula.
const xml = (v) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
export const columnName = (i) => (i < 26 ? String.fromCharCode(65 + i) : columnName(Math.floor(i / 26) - 1) + columnName(i % 26))

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }

const le = (value, size) => Array.from({ length: size }, (_, i) => (value >>> (8 * i)) & 0xff)
function join(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}
// files: [[name, text]] → a ZIP (method 0 = stored, UTF-8 names)
export function zip(files) {
  const enc = new TextEncoder(), local = [], central = []
  let offset = 0
  for (const [name, content] of files) {
    const n = enc.encode(name), data = enc.encode(content), crc = crc32(data)
    const head = [...le(20, 2), ...le(0x0800, 2), ...le(0, 2), ...le(0, 4), ...le(crc, 4), ...le(data.length, 4), ...le(data.length, 4), ...le(n.length, 2), ...le(0, 2)]
    local.push(Uint8Array.from([...le(0x04034b50, 4), ...head]), n, data)
    central.push(Uint8Array.from([...le(0x02014b50, 4), ...le(20, 2), ...head, ...le(0, 2), ...le(0, 2), ...le(0, 2), ...le(0, 4), ...le(offset, 4)]), n)
    offset += 30 + n.length + data.length
  }
  const directory = join(central)
  return join([...local, directory, Uint8Array.from([...le(0x06054b50, 4), ...le(0, 4), ...le(files.length, 2), ...le(files.length, 2), ...le(directory.length, 4), ...le(offset, 4), ...le(0, 2)])])
}

const cell = (value, ref, style) => (typeof value === 'number'
  ? `<c r="${ref}"${style}><v>${value}</v></c>`
  : `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xml(value)}</t></is></c>`)

// { name, rows: [[cell, …]], widths?: [n], boldRows?: [index] } → Uint8Array of an .xlsx file
export function xlsx({ name, rows, widths = [], boldRows = [] }) {
  const bold = new Set(boldRows)
  const data = rows.map((row, r) => `<row r="${r + 1}">${row.map((v, c) => cell(v, columnName(c) + (r + 1), bold.has(r) ? ' s="1"' : '')).join('')}</row>`).join('')
  const cols = widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : ''
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const pkg = 'http://schemas.openxmlformats.org/package/2006'
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
  return zip([
    ['[Content_Types].xml', `${head}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/></Types>`],
    ['_rels/.rels', `${head}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${xml(name.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${head}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${head}<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${head}<worksheet xmlns="${main}">${cols}<sheetData>${data}</sheetData></worksheet>`],
  ])
}
