import { useEffect, useState } from 'react'
import { fetchConfig } from '../api/systemApi.js'
import { DEFAULT_FEATURES, DEFAULT_SCRAPE_LIMITS } from '../utils/constants.js'

/** Backend public config: Ollama model + feature switches + scrape limits from config.json. */
export default function useAppConfig() {
  const [config, setConfig] = useState({
    ollama: { model: 'llama3.2', enabled: true },
    features: DEFAULT_FEATURES,
    scrape: DEFAULT_SCRAPE_LIMITS,
    queue: { poll_seconds: 3 },
  })

  useEffect(() => {
    fetchConfig()
      .then((cfg) => setConfig({
        ...cfg,
        features: { ...DEFAULT_FEATURES, ...(cfg.features || {}) },
        scrape: { ...DEFAULT_SCRAPE_LIMITS, ...(cfg.scrape || {}) },
      }))
      .catch(() => {})
  }, [])

  return config
}
