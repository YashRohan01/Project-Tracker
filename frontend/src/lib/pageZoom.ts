/**
 * The page-wide `zoom` set on <html> in index.css (e.g. 0.9), read back from
 * the computed style so the stylesheet stays the single source of truth.
 * Returns 1 when no zoom is applied.
 */
export function readPageZoom(): number {
  if (typeof document === 'undefined') return 1
  const zoom = parseFloat(getComputedStyle(document.documentElement).zoom)
  return Number.isFinite(zoom) && zoom > 0 ? zoom : 1
}
