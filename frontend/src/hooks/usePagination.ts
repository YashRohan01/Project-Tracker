import { useEffect, useMemo, useState } from 'react'

export const DEFAULT_PAGE_SIZE = 10

export function usePagination<T>(items: T[], pageSize: number = DEFAULT_PAGE_SIZE) {
  const [page, setPage] = useState(1)
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize))
  const currentPage = Math.min(page, pageCount)

  // Filters/sorts change the underlying list out from under an existing page
  // number — snap back to page 1 whenever the item count changes rather than
  // stranding the viewer on a now-empty or out-of-range page.
  useEffect(() => {
    setPage(1)
  }, [items.length])

  const pageItems = useMemo(
    () => items.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [items, currentPage, pageSize],
  )

  return { page: currentPage, setPage, pageCount, pageItems }
}
