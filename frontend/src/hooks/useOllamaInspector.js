import { useCallback, useState } from 'react'
import { analyzeWithOllama } from '../api/inspectorApi.js'

/** Selected log row + on-demand Ollama re-analysis of it. */
export default function useOllamaInspector() {
  const [selectedItem, setSelectedItem] = useState(null)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)

  const select = useCallback((item) => {
    setSelectedItem(item)
    setResult(null)
  }, [])

  const analyze = useCallback(async (item) => {
    setLoading(true)
    setResult(null)
    try {
      setResult(await analyzeWithOllama({ text: item.content, target: item.recipient, commenter: item.sender }))
    } catch {
      setResult({ label: 'Local Ollama Offline/Error', summary: 'Ensure Ollama is running locally on port 11434.' })
    } finally {
      setLoading(false)
    }
  }, [])

  return { selectedItem, result, loading, select, analyze }
}
