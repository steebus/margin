/**
 * Which way a page change moves (styles/app.css, `:active-view-transition-type`). Going deeper slides the new page
 * in over the old like a sheet laid on top; Back slides it off again. Switching tabs, replacing the address and
 * changing a filter stay a crossfade, because nothing was stacked or unstacked.
 */
type Place = { pathname: string; state: { __TSR_index?: number } }
export type RouteChange = { fromLocation?: Place; toLocation: Place; pathChanged: boolean }

const TABS = new Set(['/', '/shelves', '/notes', '/explore', '/capture'])

export function transitionTypes({ fromLocation, toLocation, pathChanged }: RouteChange): string[] {
  if (!fromLocation || !pathChanged) return ['swap']
  const from = fromLocation.state.__TSR_index ?? 0
  const to = toLocation.state.__TSR_index ?? 0
  if (to < from) return ['back']
  if (to > from && !TABS.has(toLocation.pathname)) return ['forward']
  return ['swap']
}

/**
 * After a page change, focus goes to the new page's heading, so a screen reader says where it arrived and the next
 * Tab starts from the top of the page rather than from a link that's no longer there.
 */
export function focusNewPage(main: HTMLElement | null) {
  if (!main) return
  // A page that put the cursor in a field (Add a book's search) keeps it there.
  const active = document.activeElement
  if (active && main.contains(active) && active.matches('input, textarea, select, [contenteditable]')) return
  const target = main.querySelector<HTMLElement>('h1') ?? main
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
  target.focus({ preventScroll: true })
}
