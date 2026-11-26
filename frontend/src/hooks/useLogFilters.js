import { useMemo, useState } from 'react'
import { filterLogs } from '../utils/stats.js'

export default function useLogFilters(interactions) {
  const [filter, setFilter] = useState('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const filtered = useMemo(() => filterLogs(interactions, filter, searchTerm), [interactions, filter, searchTerm])
  return { filter, setFilter, searchTerm, setSearchTerm, filtered }
}
