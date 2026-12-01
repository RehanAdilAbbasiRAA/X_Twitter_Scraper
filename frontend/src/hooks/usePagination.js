import { useEffect, useMemo, useState } from 'react'
import { PAGE_SIZES } from '../utils/constants.js'

/** Client-side paging. Page resets to 1 whenever the item list changes (new filter / new search). */
export default function usePagination(items, initialSize = PAGE_SIZES[0]) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(initialSize)

  useEffect(() => { setPage(1) }, [items, pageSize])

  const total = items.length
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(page, pageCount)
  const offset = (current - 1) * pageSize
  const pageItems = useMemo(() => items.slice(offset, offset + pageSize), [items, offset, pageSize])

  return { page: current, setPage, pageSize, setPageSize, pageCount, total, offset, pageItems }
}
