import { useEffect, useRef } from 'react'

type Rect = { left: number; right: number; top: number; bottom: number }

/** Whether a point lies outside a box. Used for the pointer, not the event target: the dialog is its own target. */
export const isOutside = (r: Rect, x: number, y: number) => x < r.left || x > r.right || y < r.top || y > r.bottom

/** Longest a sheet waits for its closing slide before it's taken away regardless. */
const SETTLE_MS = 600

/** Resolves once the element's own CSS transitions (the closing slide, the backdrop fade) have run. */
function settled(el: Element) {
  const own = el.getAnimations({ subtree: true }).filter(a => typeof CSSTransition !== 'undefined' && a instanceof CSSTransition)
  return Promise.race([
    Promise.allSettled(own.map(a => a.finished)),
    new Promise(resolve => setTimeout(resolve, SETTLE_MS)),
  ])
}

/**
 * A `<dialog>` sheet: opened modal on mount, closed by Esc, Back, a tap outside or `close()`. However it closes, the
 * CSS slides it away first (styles/app.css, `.sheet`) and `onClosed` runs after, when it's safe to unmount.
 */
export function useSheet(onClosed: () => void) {
  const ref = useRef<HTMLDialogElement>(null)
  const closed = useRef(onClosed)
  closed.current = onClosed

  useEffect(() => {
    const dialog = ref.current!
    // A tap on the dimmed page closes it: pressed and released outside the sheet, so a text selection that ends on
    // the backdrop doesn't. Not native closedby="any": a sheet opened by holding a book would close as soon as the
    // finger lifted, because that release lands on the backdrop. Here only a press that began after opening counts.
    let pressedOutside = false
    const down = (e: PointerEvent) => { pressedOutside = isOutside(dialog.getBoundingClientRect(), e.clientX, e.clientY) }
    const up = (e: PointerEvent) => {
      if (pressedOutside && isOutside(dialog.getBoundingClientRect(), e.clientX, e.clientY)) dialog.close()
      pressedOutside = false
    }
    dialog.addEventListener('pointerdown', down)
    dialog.addEventListener('pointerup', up)
    let live = true
    const onClose = () => {
      // A close queued before the sheet reopened (React remounting it in development) isn't this sheet closing.
      if (dialog.open) return
      void settled(dialog).then(() => { if (live && !dialog.open) closed.current() })
    }
    dialog.addEventListener('close', onClose)
    dialog.showModal()
    return () => {
      live = false
      dialog.removeEventListener('close', onClose)
      dialog.removeEventListener('pointerdown', down)
      dialog.removeEventListener('pointerup', up)
      if (dialog.open) dialog.close()
    }
  }, [])

  return { ref, close: () => ref.current?.close() }
}
