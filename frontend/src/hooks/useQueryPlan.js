import { useEffect, useRef, useState } from 'react'
import { fetchPlan } from '../api/analysisApi.js'

/** Debounced free /plan call: how many live X calls the current form would cost. */
export default function useQueryPlan(params, enabled) {
  const [plan, setPlan] = useState(null)
  const seq = useRef(0)
  const key = JSON.stringify(params)

  useEffect(() => {
    if (!enabled) { setPlan(null); return undefined }
    const id = ++seq.current
    const t = setTimeout(() => {
      fetchPlan(params).then((p) => { if (id === seq.current) setPlan(p) }).catch(() => { if (id === seq.current) setPlan(null) })
    }, 500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled])

  return plan
}
