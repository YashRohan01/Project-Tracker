import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

export const MAIN_AREA_ID = 'app-main'

/**
 * Covers the page content area only, leaving the app's top bar and sidebar
 * visible. Stays below the mobile sidebar drawer (z-40).
 */
export function MainAreaOverlay({ children, className = '' }: { children: ReactNode; className?: string }) {
  const target = document.getElementById(MAIN_AREA_ID)
  if (!target) return <div className={`fixed inset-0 z-50 ${className}`}>{children}</div>
  return createPortal(<div className={`absolute inset-0 z-[35] ${className}`}>{children}</div>, target)
}
