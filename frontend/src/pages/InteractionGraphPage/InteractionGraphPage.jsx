import { useCallback, useMemo, useState } from 'react'
import EmptyState from '../../components/EmptyState/EmptyState.jsx'
import ErrorBanner from '../../components/ErrorBanner/ErrorBanner.jsx'
import Footer from '../../components/Footer/Footer.jsx'
import Header from '../../components/Header/Header.jsx'
import InteractionDetail from '../../components/InteractionDetail/InteractionDetail.jsx'
import InteractionLogs from '../../components/InteractionLogs/InteractionLogs.jsx'
import LoadingState from '../../components/LoadingState/LoadingState.jsx'
import NetworkGraph from '../../components/NetworkGraph/NetworkGraph.jsx'
import Notices from '../../components/Notices/Notices.jsx'
import ProfilePopup from '../../components/ProfilePopup/ProfilePopup.jsx'
import OllamaInspector from '../../components/OllamaInspector/OllamaInspector.jsx'
import QueryForm from '../../components/QueryForm/QueryForm.jsx'
import StatsCards from '../../components/StatsCards/StatsCards.jsx'
import TopInteractors from '../../components/TopInteractors/TopInteractors.jsx'
import { effectiveOptions } from '../../config/options.js'
import { SECTIONS } from '../../config/sections.js'
import useAnalysis from '../../hooks/useAnalysis.js'
import useAppConfig from '../../hooks/useAppConfig.js'
import useLogFilters from '../../hooks/useLogFilters.js'
import useOllamaInspector from '../../hooks/useOllamaInspector.js'
import usePagination from '../../hooks/usePagination.js'
import useQueryPlan from '../../hooks/useQueryPlan.js'
import {
  DEFAULT_HANDLES, DEFAULT_OPTIONS, DEFAULT_POST_LIMIT, DEFAULT_REPLIES_PER_POST, DEFAULT_REPLIES_POSTS,
  DEFAULT_TOP_N, PAGE_SIZES,
} from '../../utils/constants.js'
import { pairRows } from '../../utils/describe.js'
import { computeStats, filterByHandles } from '../../utils/stats.js'
import { validateQuery } from '../../utils/validate.js'
import './InteractionGraphPage.css'

export default function InteractionGraphPage() {
  const [form, setForm] = useState({
    handlesInput: DEFAULT_HANDLES,
    postLimit: DEFAULT_POST_LIMIT,
    repliesPerPost: DEFAULT_REPLIES_PER_POST,
    repliesMaxPosts: DEFAULT_REPLIES_POSTS,
    options: DEFAULT_OPTIONS,
  })
  const [topN, setTopN] = useState(DEFAULT_TOP_N)

  const config = useAppConfig()
  const features = config.features
  const { data, loading, error, run } = useAnalysis()
  const inspector = useOllamaInspector()
  const interactions = data ? data.interactions : []
  const logs = useLogFilters(interactions)
  const [logHandles, setLogHandles] = useState([])
  const [profileFor, setProfileFor] = useState(null)
  const [edgePair, setEdgePair] = useState(null)
  const logRows = useMemo(() => filterByHandles(logs.filtered, logHandles), [logs.filtered, logHandles])
  const pager = usePagination(logRows, PAGE_SIZES[0])

  const showInLogs = useCallback((handles) => {
    setLogHandles(handles)
    logs.setFilter('ALL')
    logs.setSearchTerm('')
    setProfileFor(null)
    setTimeout(() => document.getElementById('logs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }, [logs])
  const showPair = useCallback((a, b) => {
    setProfileFor(null)
    setEdgePair([a, b])
    setTimeout(() => document.getElementById('pair-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }, [])
  const stats = useMemo(() => computeStats(interactions), [interactions])

  // what is really sent: hidden / server-disabled options are forced off
  const opts = useMemo(() => effectiveOptions(form.options, features), [form.options, features])
  const validation = useMemo(
    () => validateQuery({ ...form, opts, scrape: config.scrape }),
    [form, opts, config.scrape],
  )
  const apiParams = {
    handles: validation.handles.join(','),
    limit: form.postLimit,
    repliesPerPost: form.repliesPerPost,
    repliesMaxPosts: Math.min(form.repliesMaxPosts, form.postLimit),
    options: opts,
  }
  const plan = useQueryPlan(apiParams, SECTIONS.planPreview && validation.errors.length === 0)

  const handleAnalyze = async () => {
    if (validation.errors.length) return
    setEdgePair(null); setProfileFor(null); setLogHandles([])
    const json = await run(apiParams)
    if (json?.interactions?.length) inspector.select(json.interactions[0])
  }

  // log filters: only types that exist in this result
  const logFilters = ['ALL']
  if (stats.replies) logFilters.push('DIRECT REPLY')
  if (stats.mentions) logFilters.push('MENTION')
  if (stats.retweets) logFilters.push('RETWEET')
  if (features.sentiment) logFilters.push('HOSTILE', 'FRIENDLY')
  const activeFilter = logFilters.includes(logs.filter) ? logs.filter : 'ALL'

  const serverNotices = (data?.cache?.warnings || []).map((text) => ({ level: 'warn', text }))

  return (
    <main className="ig-page">
      <Header
        cached={data?.cached}
        ollamaModel={config.ollama?.model}
        showOllama={config.ollama?.enabled && (features.sentiment || features.ollama_inspector)}
      />

      <QueryForm
        form={form} onChange={setForm}
        features={features} scrape={config.scrape} handleCount={validation.handles.length}
        validation={validation} plan={plan} showPlan={SECTIONS.planPreview}
        loading={loading} onSubmit={handleAnalyze}
      />

      <ErrorBanner message={error} />
      {!loading && <Notices items={serverNotices} />}
      {!data && !loading && !error && <EmptyState />}
      {loading && <LoadingState />}

      {data && !loading && (
        <>
          {SECTIONS.statsCards && features.stats_cards && (
            <StatsCards data={data} stats={stats} showSentiment={features.sentiment} onPickFilter={logs.setFilter} />
          )}

          {SECTIONS.topInteractors && features.interactors && (
            <TopInteractors data={data} topN={topN} onTopNChange={setTopN} showSentiment={features.sentiment} onOpen={setProfileFor} />
          )}

          {SECTIONS.graph && (
            <div className="ig-page__main">
              <div className={`ig-page__graph ${SECTIONS.inspector && features.ollama_inspector ? '' : 'ig-page__graph--full'}`}>
                <NetworkGraph data={data} topN={topN} onNodeClick={setProfileFor} onEdgeClick={showPair} />
              </div>
              {SECTIONS.inspector && features.ollama_inspector && (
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
          )}

          {edgePair && (
            <div id="pair-detail">
              <InteractionDetail
                a={edgePair[0]} b={edgePair[1]}
                rows={pairRows(data.interactions, edgePair[0], edgePair[1])}
                showSentiment={features.sentiment}
                onClose={() => setEdgePair(null)}
                onShowInLogs={showInLogs}
              />
            </div>
          )}

          {SECTIONS.logs && features.interaction_logs && (
            <InteractionLogs
              pager={pager}
              selectedItem={inspector.selectedItem}
              onSelect={inspector.select}
              handles={logHandles}
              onClearHandles={() => setLogHandles([])}
              onPickHandle={(h) => setLogHandles([h])}
              filter={activeFilter} onFilterChange={logs.setFilter}
              searchTerm={logs.searchTerm} onSearchChange={logs.setSearchTerm}
              filters={logFilters}
              showSentiment={features.sentiment}
            />
          )}
        </>
      )}

      {profileFor && data && (
        <ProfilePopup
          key={profileFor}
          username={profileFor}
          data={data}
          onClose={() => setProfileFor(null)}
          onShowPair={showPair}
          onShowInLogs={showInLogs}
        />
      )}

      {SECTIONS.footer && <Footer data={data} />}
    </main>
  )
}
