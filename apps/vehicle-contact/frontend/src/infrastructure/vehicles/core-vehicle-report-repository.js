// vehicles.report: the rows for the screen and the Excel file, or the PDF the core drew; and handing a file to the browser.
import { downloadPdf, REPORT_TIMEOUT_MS } from '../audit/core-user-activity-repository.js'

export function createCoreVehicleReportRepository({ callOperation, doc = globalThis.document }) {
  return Object.freeze({
    async fetch({ kind, format = 'VIEW', q, buildingCode, organizationId, overOnly, minCount }) {
      const payload = { kind, format, ...(q ? { q } : {}), ...(buildingCode ? { buildingCode } : {}), ...(organizationId ? { organizationId } : {}),
        ...(overOnly ? { overOnly: true } : {}), ...(minCount > 1 ? { minCount } : {}) }
      const response = await callOperation('vehicles.report', payload, { timeoutMs: REPORT_TIMEOUT_MS })
      const d = response.data
      if (!d || d.kind !== kind || !Array.isArray(d.rows) || (format === 'PDF' && typeof d.pdfBase64 !== 'string')) {
        throw Object.assign(new Error('Invalid report response'), { code: 'INVALID_ENVELOPE' })
      }
      return d
    },
    savePdf: (base64, fileName) => downloadPdf(base64, fileName, doc),
    saveExcel(bytes, fileName) {
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
      const a = doc.createElement('a')
      a.href = url; a.download = fileName; doc.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    },
  })
}
