import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { pageWindow } from '../src/components/common/page-window.js'

const pagination = readFileSync(new URL('../src/components/common/PaginationControl.vue', import.meta.url), 'utf8')

describe('PAGEBTN pagination shows what the list needs (owner 2026-12-12)', () => {
  it('PAGEBTN-01 a list with one page has no page control, with 2-7 pages it shows the page numbers, above that the drop-down', () => {
    expect(pagination).toContain('v-if="totalPages > 1"')
    expect(pagination).toContain('const PAGE_BUTTONS_MAX = 7')
    expect(pagination).toContain('v-if="totalPages <= PAGE_BUTTONS_MAX"')
    expect(pagination).toContain('data-page-buttons')
    expect(pagination).toContain(':aria-current="option === safePage ? \'page\' : undefined"')
    expect(pagination).toContain('v-if="totalPages > PAGE_BUTTONS_MAX" class="select join-item')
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

describe('PAGEWIN above a smartphone there is no drop-down (owner 2026-12-12)', () => {
  it('PAGEWIN-01 the window is first, last, current and one neighbour each side; a gap of one page shows its number', () => {
    expect(pageWindow(10, 20)).toEqual([1, '…', 9, 10, 11, '…', 20])
    expect(pageWindow(1, 20)).toEqual([1, 2, '…', 20])
    expect(pageWindow(20, 20)).toEqual([1, '…', 19, 20])
    expect(pageWindow(4, 20)).toEqual([1, 2, 3, 4, 5, '…', 20])
    expect(pageWindow(3, 9)).toEqual([1, 2, 3, 4, '…', 9])
  })
  it('PAGEWIN-02 the wide screen (sm and up) shows the window, the phone keeps the drop-down', () => {
    expect(pagination).toContain('data-page-window')
    expect(pagination).toMatch(/data-page-window[\s\S]*min-h-11 min-w-11/)
    expect(pagination).toContain('hidden w-full min-w-0 justify-center sm:flex')
    expect(pagination).toContain('text-center sm:hidden')
  })
})
