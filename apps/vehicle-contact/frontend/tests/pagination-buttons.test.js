import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const pagination = readFileSync(new URL('../src/components/common/PaginationControl.vue', import.meta.url), 'utf8')

describe('PAGEBTN pagination shows what the list needs (owner 2026-12-12)', () => {
  it('PAGEBTN-01 a list with one page has no page control, with 2-7 pages it shows the page numbers, above that the drop-down', () => {
    expect(pagination).toContain('v-if="totalPages > 1"')
    expect(pagination).toContain('const PAGE_BUTTONS_MAX = 7')
    expect(pagination).toContain('v-if="totalPages <= PAGE_BUTTONS_MAX"')
    expect(pagination).toContain('data-page-buttons')
    expect(pagination).toContain(':aria-current="option === safePage ? \'page\' : undefined"')
    expect(pagination).toContain('v-else class="select join-item')
  })
  it('PAGEBTN-02 the page buttons are as big as the others (44px) and spoken as "page N"', () => {
    expect(pagination).toMatch(/data-page-buttons><button[^>]*min-h-11/)
    expect(pagination).toContain(':aria-label="`หน้า ${option}`"')
  })
  it('PAGEBTN-03 a page size of 1 stays valid but is not offered, unless it is the current size', () => {
    expect(pagination).toContain('Object.freeze([1, 5, 10, 15, 25, 50, 100])')
    expect(pagination).toContain('PAGE_SIZE_OPTIONS.filter((value) => value !== 1 || props.pageSize === 1)')
    expect(pagination).toContain('v-for="option in sizeChoices"')
  })
})
