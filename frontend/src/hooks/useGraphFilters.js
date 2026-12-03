import { useCallback, useMemo, useState } from 'react'
import { DEFAULT_TOP_N } from '../utils/constants.js'

const ALL_SENT = { neutral: true, hostile: true, friendly: true }

/**
 * Filters shared by the graph AND the Top Interactors panel (and the AI report):
 *   hidden handles, common-only, stance, minimum interactions, how many interactors per handle.
 */
export default function useGraphFilters(data) {
  const [hidden, setHidden] = useState(() => new Set())
  const [commonOnly, setCommonOnly] = useState(false)
  const [sent, setSent] = useState(ALL_SENT)
  const [minInteractions, setMin] = useState(1)
  const [topN, setTopN] = useState(DEFAULT_TOP_N)

  const allTargets = data?.targets || []
  const visible = useMemo(() => allTargets.filter((t) => !hidden.has(t)), [allTargets, hidden])
  const rows = useMemo(
    () => (data ? data.interactions.filter((r) => sent[r.type === 'Repost' ? 'neutral' : (r.sentiment || 'Neutral').toLowerCase()] !== false) : []),
    [data, sent],
  )

  const toggleHandle = useCallback((t) => setHidden((prev) => {
    const n = new Set(prev)
    if (n.has(t)) n.delete(t)
    else if (allTargets.length - n.size > 1) n.add(t)  // always keep one handle
    return n
  }), [allTargets.length])

  const reset = useCallback(() => { setHidden(new Set()); setCommonOnly(false); setSent(ALL_SENT); setMin(1) }, [])
  const active = hidden.size + (commonOnly ? 1 : 0) + Object.values(sent).filter((v) => !v).length + (minInteractions > 1 ? 1 : 0)

  return { hidden, visible, allTargets, rows, commonOnly, setCommonOnly, sent, setSent, minInteractions, setMin, topN, setTopN, toggleHandle, reset, active }
}
