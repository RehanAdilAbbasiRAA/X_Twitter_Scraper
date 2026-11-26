import { useCallback, useState } from 'react'
import { fetchAnalysis } from '../api/analysisApi.js'

/** Runs the graph analysis. run() resolves with the payload, or null on error. */
export default function useAnalysis() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const run = useCallback(async (params) => {
    setLoading(true)
    setError('')
    try {
      const json = await fetchAnalysis(params)
      setData(json)
      return json
    } catch (err) {
      setError(err.message === 'Failed to fetch' ? 'Failed to connect to backend server.' : err.message)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  return { data, loading, error, run }
}
