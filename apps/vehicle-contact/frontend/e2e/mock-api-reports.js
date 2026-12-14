// the mocked vehicles.report answers (split from mock-api.js to keep files small)
export const reportHandlers = (at) => ({
    // owner 2026-12-13: vehicles by room / by person
    'vehicles.report': (p) => {
      const car = (id, plate) => ({ vehicleId: id, plate, province: '30', brand: 'TOYOTA', model: 'Vios', color: 'ขาว', contactName: 'นายทดสอบ', phone: '0812345678', organization: 'สภ.เมือง' })
      const room = [{ building: 'อาคาร 1', buildingCode: 'B1', room: '101', count: 3, limit: 2, over: true, reason: 'ผู้บังคับบัญชาอนุญาต', vehicles: [car('v1', 'กข1'), car('v2', 'กข2'), car('v3', 'กข3')] }]
      const person = [{ name: 'นายทดสอบ', otherNames: [], manyNames: false, phone: '0812345678', organization: 'สภ.เมือง', count: 3, vehicles: room[0].vehicles }]
      const base = { kind: p.kind, title: p.kind === 'ROOM' ? 'รายงานรถตามห้องพัก' : 'รายงานรถตามคนที่ให้ติดต่อ', reportId: 'VRR-TEST', generatedAt: at(0), rowCount: 1, vehicleCount: 3, truncated: false, perRoom: 2, buildings: [{ code: 'B1', label: 'อาคาร 1' }], organizations: [] }
      if (p.format === 'PDF') return { ...base, rows: [], pdfBase64: 'JVBERi0xLjQK', fileName: 'VRR-TEST.pdf', sha256: 'a'.repeat(64) }
      return { ...base, rows: p.kind === 'ROOM' ? room : person }
    },
})
