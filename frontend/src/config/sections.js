/** Page sections. true = shown, false = hidden. (Backend config.json "features" can also hide some.) */
export const SECTIONS = {
  statsCards: true,
  graph: true,
  topInteractors: true,
  inspector: false,  // old one-post Ollama box. The AI report (graph header) replaces it
  logs: true,
  planPreview: true,
  footer: true,
}
