// Owner 2026-12-12 (UAT B-34): the public pages and a vehicle owner's pages show the small print at 16px, not 14px
// (the people who use them are often older). Staff and admin pages keep their denser sizes.
export function wantsReadableText(route, roles = []) {
  if (route?.meta?.public) return true
  return roles.length > 0 && roles.every((role) => role === 'OWNER')
}

export function applyReadableText(on, root = document.documentElement) {
  root.classList.toggle('p6-readable', Boolean(on))
}
