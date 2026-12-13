// Owner 2026-12-13: changing page must not throw the screen back to the top. While a list loads, its page swaps the rows
// (and the pagination bar) for a short skeleton, the document gets shorter and the browser scrolls up. So: before asking
// for another page, hold the height of <main>; when the bar is back (the same label), put it where it was and let go.
const GIVE_UP_MS = 8000
let held = null

function release() {
  if (!held) return
  if (held.main) held.main.style.minHeight = ''
  clearTimeout(held.timer)
  held = null
}

export function holdPosition(bar, label, env = globalThis) {
  release()
  if (!bar) return
  const main = bar.closest('main')
  if (main) main.style.minHeight = `${main.offsetHeight}px`
  held = { label, main, bar, top: bar.getBoundingClientRect().top, env, timer: setTimeout(release, GIVE_UP_MS) }
}

// call when a bar appears or has new data and is enabled again
export function restorePosition(bar, label) {
  if (!held || held.label !== label || !bar) return
  const { top, env } = held
  env.scrollBy(0, bar.getBoundingClientRect().top - top)
  release()
}
