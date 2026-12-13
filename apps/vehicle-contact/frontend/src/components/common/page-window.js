// Page numbers shown on a wide screen when there are many pages (owner 2026-12-12: no drop-down above a smartphone):
// the first, the last and the current page with one neighbour each side; a gap of one page is filled with its number,
// a bigger gap becomes '…'. Example: 20 pages, page 10 -> 1 … 9 10 11 … 20.
export function pageWindow(current, total) {
  const keep = new Set([1, total, current - 1, current, current + 1].filter((n) => n >= 1 && n <= total))
  const sorted = [...keep].sort((a, b) => a - b)
  const out = []
  sorted.forEach((n, i) => {
    const prev = sorted[i - 1]
    if (i > 0 && n - prev === 2) out.push(prev + 1)
    else if (i > 0 && n - prev > 2) out.push('…')
    out.push(n)
  })
  return out
}
