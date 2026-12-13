import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { pageWindow } from '../src/components/common/page-window.js'

const pagination = readFileSync(new URL('../src/components/common/PaginationControl.vue', import.meta.url), 'utf8')

describe('PAGEBTN pagination shows what the list needs (owner 2026-12-12)', () => {
  it('PAGEBTN-01 a list with one page has no page control; up to 7 pages show every number, above that the window', () => {
    expect(pagination).toContain('v-if="totalPages > 1"')
    expect(pagination).toContain('const PAGE_BUTTONS_MAX = 7')
    expect(pagination).toContain('many.value ? windowPages.value : pageOptions.value')
    expect(pagination).toContain(':aria-current="option === safePage ? \'page\' : undefined"')
  })
  it('PAGEBTN-02 the daisyUI look: join with « » arrows, btn-active on the current page, 44px, spoken as before', () => {
    expect(pagination).toContain('class="join w-full sm:w-auto"')
    expect(pagination).toContain('aria-label="ก่อนหน้า" @click="goTo(safePage - 1)">«</button>')
    expect(pagination).toContain('aria-label="ถัดไป" @click="goTo(safePage + 1)">»</button>')
    expect(pagination).toContain("'btn-active': option === safePage")
    expect(pagination).toContain('btn-disabled min-h-11')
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
    expect(pagination).toContain("'hidden sm:inline-flex': many")
    expect(pagination).toContain('v-if="many" class="select join-item')
    expect(pagination).toContain('text-center sm:hidden')
  })
})

describe('PAGEPOS changing page keeps the screen where it was (owner 2026-12-13)', () => {
  const barIn = (main, top) => ({ closest: () => main, getBoundingClientRect: () => ({ top }) })
  it('PAGEPOS-01 holds the height while loading, then scrolls the new bar back and lets go', async () => {
    const { holdPosition, restorePosition } = await import('../src/components/common/keep-position.js')
    const main = { offsetHeight: 1314, style: { minHeight: '' } }
    const moved = []
    holdPosition(barIn(main, 500), 'users', { scrollBy: (x, y) => moved.push(y) })
    expect(main.style.minHeight).toBe('1314px')
    restorePosition(barIn(main, 900), 'another list')
    expect(moved).toEqual([])
    restorePosition(barIn(main, 900), 'users')
    expect(moved).toEqual([400])
    expect(main.style.minHeight).toBe('')
    restorePosition(barIn(main, 100), 'users')
    expect(moved).toEqual([400])
  })
  it('PAGEPOS-02 every page move and the page size go through the hold', () => {
    expect(pagination).toContain('@click="goTo(option)"')
    expect(pagination).toContain('@click="goTo(safePage + 1)"')
    expect(pagination).toContain('@change="goTo(Number($event.target.value))"')
    expect(pagination).toContain('holdPosition(bar.value, props.label)')
  })
})
