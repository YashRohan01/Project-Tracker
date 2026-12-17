import { DragOverlay, type DropAnimation } from '@dnd-kit/core'
import type { ReactNode } from 'react'
import { readPageZoom } from '../lib/pageZoom'

// Settles the lifted card into its slot instead of snapping (dnd-kit's default
// is 250ms ease).
const dropAnimation: DropAnimation = {
  duration: 200,
  easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
}

/**
 * A <DragOverlay> that stays under the cursor and animates on drop, even though
 * the whole app is scaled with `html { zoom }`.
 *
 * Two things go wrong with a plain DragOverlay here:
 * - It is `position: fixed` and placed from screen-pixel measurements
 *   (getBoundingClientRect, pointer deltas). Those pixels are then multiplied by
 *   the page zoom again when rendered, so the card sits off its original spot,
 *   is drawn too small, and drifts away from the cursor as you drag. Giving the
 *   overlay the inverse zoom cancels the page zoom for its own position, size and
 *   transform; the inner wrapper puts the card's content back at the page zoom so
 *   it lays out exactly like the card it was lifted from.
 * - dnd-kit only runs the drop animation when the overlay's child has both a `key`
 *   and an `id` equal to the dragged item's id. The wrapper supplies them.
 *
 * Pass the dragged item's id as `itemId` (null when nothing is being dragged).
 */
export function ZoomSafeDragOverlay({ itemId, children }: { itemId: string | null; children: ReactNode }) {
  const zoom = readPageZoom()
  return (
    <DragOverlay dropAnimation={dropAnimation} style={zoom === 1 ? undefined : { zoom: 1 / zoom }}>
      {itemId && children ? (
        <div key={itemId} id={itemId} style={zoom === 1 ? undefined : { zoom }}>
          {children}
        </div>
      ) : null}
    </DragOverlay>
  )
}
