import { useEffect, useState } from 'react'
import { fetchConfig } from '../api/systemApi.js'
import { DEFAULT_FEATURES } from '../utils/constants.js'

/** Backend public config: Ollama model + feature switches from config.json. */
export default function useAppConfig() {
  const [config, setConfig] = useState({ ollama: { model: 'llama3.2', enabled: true }, features: DEFAULT_FEATURES })

  useEffect(() => {
    fetchConfig()
      .then((cfg) => setConfig({ ...cfg, features: { ...DEFAULT_FEATURES, ...(cfg.features || {}) } }))
      .catch(() => {})
  }, [])

  return config
}
