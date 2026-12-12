// After an action the result notice used to sit at the bottom of a long page, out of sight (UAT 2026-12-12). The notice now
// sits at the top of the page content, and the page scrolls to it when it appears.
import { nextTick, watch } from 'vue'

export function useScrollToNotice(source, selector = '[data-result-notice]') {
  watch(source, async (value) => {
    if (!value) return
    await nextTick()
    document.querySelector(selector)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  })
}
