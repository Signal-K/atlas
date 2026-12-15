import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { MobileIcon } from './MobileIcon'

// Bottom sheet, matching the Atlas Mobile mockup's `hasSheet` chrome:
// backdrop + rounded-top slide-up panel with a title row and a scrollable
// body. Used across Profile, Planner, Journal, and the Event Detail
// overlay for every "quick pick" surface (location, instruments, camera
// recipe, capture, entry detail, challenge, itinerary builder, paywall).
export function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: React.ReactNode
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()

    function focusableItems() {
      const nodes = dialogRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )
      return nodes ? [...nodes].filter(node => node.offsetParent !== null) : []
    }

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const items = focusableItems()
      if (items.length === 0) {
        event.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const current = document.activeElement
      if (event.shiftKey && (current === first || current === dialogRef.current)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && current === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <>
      <div className="az-sheet-backdrop" onClick={onClose} />
      <div className="az-sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={dialogRef}>
        <div className="az-sheet-header">
          <strong>{title}</strong>
          <button type="button" className="az-icon-btn" aria-label="Close" onClick={onClose}>
            <MobileIcon name="close" size={15} />
          </button>
        </div>
        <div className="az-sheet-body">{children}</div>
      </div>
    </>,
    document.body,
  )
}
