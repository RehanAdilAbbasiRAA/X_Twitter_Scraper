import { useMemo, useState } from 'react'
import EmptyState from '../../components/EmptyState/EmptyState.jsx'
import ErrorBanner from '../../components/ErrorBanner/ErrorBanner.jsx'
import Header from '../../components/Header/Header.jsx'
import InteractionLogs from '../../components/InteractionLogs/InteractionLogs.jsx'
import LoadingState from '../../components/LoadingState/LoadingState.jsx'
import NetworkGraph from '../../components/NetworkGraph/NetworkGraph.jsx'
import OllamaInspector from '../../components/OllamaInspector/OllamaInspector.jsx'
import QueryForm from '../../components/QueryForm/QueryForm.jsx'
import StatsCards from '../../components/StatsCards/StatsCards.jsx'
import useAnalysis from '../../hooks/useAnalysis.js'
import useAppConfig from '../../hooks/useAppConfig.js'
import useLogFilters from '../../hooks/useLogFilters.js'
import useOllamaInspector from '../../hooks/useOllamaInspector.js'
import {
  BASE_LOG_FILTERS, DEFAULT_HANDLES, DEFAULT_OPTIONS, DEFAULT_POST_LIMIT, SENTIMENT_LOG_FILTERS,
} from '../../utils/constants.js'
import { computeStats } from '../../utils/stats.js'
import './InteractionGraphPage.css'

export default function InteractionGraphPage() {
  const [handlesInput, setHandlesInput] = useState(DEFAULT_HANDLES)
  const [discoverMode, setDiscoverMode] = useState(false)
  const [postLimit, setPostLimit] = useState(DEFAULT_POST_LIMIT)
  const [options, setOptions] = useState(DEFAULT_OPTIONS)

  const config = useAppConfig()
  const features = config.features
  const logFilters = features.sentiment ? [...BASE_LOG_FILTERS, ...SENTIMENT_LOG_FILTERS] : BASE_LOG_FILTERS
  const { data, loading, error, run } = useAnalysis()
  const inspector = useOllamaInspector()
  const interactions = data ? data.interactions : []
  const logs = useLogFilters(interactions)
  const stats = useMemo(() => computeStats(interactions), [interactions])

  const handleAnalyze = async () => {
    if (!handlesInput.trim()) return
    const json = await run({ handles: handlesInput, discoverMode, limit: postLimit, options })
    if (json?.interactions?.length) inspector.select(json.interactions[0])
  }

  return (
    <main className="ig-page">
      <Header
        cached={data?.cached}
        ollamaModel={config.ollama?.model}
        showOllama={config.ollama?.enabled && (features.sentiment || features.ollama_inspector)}
      />

      <QueryForm
        handlesInput={handlesInput} onHandlesChange={setHandlesInput}
        discoverMode={discoverMode} onDiscoverChange={setDiscoverMode}
        postLimit={postLimit} onLimitChange={setPostLimit}
        features={features} options={options} onOptionsChange={setOptions}
        loading={loading} onSubmit={handleAnalyze}
      />

      <ErrorBanner message={error} />
      {!data && !loading && !error && <EmptyState />}
      {loading && <LoadingState />}

      {data && !loading && (
        <>
          {features.stats_cards && (
            <StatsCards
              data={data} stats={stats} postLimit={postLimit}
              showSentiment={features.sentiment}
              onPickFilter={logs.setFilter}
            />
          )}

          <div className="ig-page__main">
            <div className={`ig-page__graph ${features.ollama_inspector ? '' : 'ig-page__graph--full'}`}>
              <NetworkGraph data={data} />
            </div>
            {features.ollama_inspector && (
              <div className="ig-page__inspector">
                <OllamaInspector
                  selectedItem={inspector.selectedItem}
                  result={inspector.result}
                  loading={inspector.loading}
                  model={config.ollama?.model}
                  onAnalyze={inspector.analyze}
                />
              </div>
            )}
          </div>

          {features.interaction_logs && (
            <InteractionLogs
              rows={logs.filtered}
              selectedItem={inspector.selectedItem}
              onSelect={inspector.select}
              filter={logs.filter} onFilterChange={logs.setFilter}
              searchTerm={logs.searchTerm} onSearchChange={logs.setSearchTerm}
              filters={logFilters}
              showSentiment={features.sentiment}
            />
          )}
        </>
      )}
    </main>
  )
}
