import { useCallback, useEffect, useMemo, useState } from 'react'
import EmptyState from '../../components/EmptyState/EmptyState.jsx'
import ErrorBanner from '../../components/ErrorBanner/ErrorBanner.jsx'
import Footer from '../../components/Footer/Footer.jsx'
import Header from '../../components/Header/Header.jsx'
import InteractionDetail from '../../components/InteractionDetail/InteractionDetail.jsx'
import InteractionLogs from '../../components/InteractionLogs/InteractionLogs.jsx'
import QueueStatus from '../../components/QueueStatus/QueueStatus.jsx'
import NetworkGraph from '../../components/NetworkGraph/NetworkGraph.jsx'
import Notices from '../../components/Notices/Notices.jsx'
import ProfilePopup from '../../components/ProfilePopup/ProfilePopup.jsx'
import OllamaInspector from '../../components/OllamaInspector/OllamaInspector.jsx'
import ResultFilters from '../../components/ResultFilters/ResultFilters.jsx'
import QueryForm from '../../components/QueryForm/QueryForm.jsx'
import StatsCards from '../../components/StatsCards/StatsCards.jsx'
import TopInteractors from '../../components/TopInteractors/TopInteractors.jsx'
import { effectiveOptions } from '../../config/options.js'
import { SECTIONS } from '../../config/sections.js'
import useFullscreen from '../../hooks/useFullscreen.js'
import useJob from '../../hooks/useJob.js'
import useAppConfig from '../../hooks/useAppConfig.js'
import useLogFilters from '../../hooks/useLogFilters.js'
import useOllamaInspector from '../../hooks/useOllamaInspector.js'
import usePagination from '../../hooks/usePagination.js'
import useQueryPlan from '../../hooks/useQueryPlan.js'
import {
  DEFAULT_HANDLES, DEFAULT_OPTIONS, DEFAULT_POST_LIMIT, DEFAULT_REPLIES_PER_POST,
  DEFAULT_TOP_N, PAGE_SIZES,
} from '../../utils/constants.js'
import { pairRows } from '../../utils/describe.js'
import { groupByPost } from '../../utils/groupByPost.js'
import { computeStats, filterByDirection, filterByHandles } from '../../utils/stats.js'
import { validateQuery } from '../../utils/validate.js'
import './InteractionGraphPage.css'

export default function InteractionGraphPage() {
  const [form, setForm] = useState({
    handlesInput: DEFAULT_HANDLES,
    postLimit: DEFAULT_POST_LIMIT,
    repliesPerPost: DEFAULT_REPLIES_PER_POST,
    options: DEFAULT_OPTIONS,
  })
  const [topN, setTopN] = useState(DEFAULT_TOP_N)

  const config = useAppConfig()
  const fs = useFullscreen()
  const features = config.features
  const { data, job, busy, error, submitting, loading, run, resume, cancel, dismissBusy } = useJob(config.queue?.poll_seconds ?? 3)
  const inspector = useOllamaInspector()
  const [hiddenSources, setHiddenSources] = useState(new Set())
  const [direction, setDirection] = useState('')
  const toggleSource = (k) => setHiddenSources((prev) => { const n = new Set(prev); if (n.has(k)) n.delete(k); else n.add(k); return n })
  // result toggles: everything below (stats, graph, top interactors, logs) reads this filtered copy
  const view = useMemo(
    () => (data ? data.interactions.filter((r) => (r.sources || [r.source]).some((s) => !hiddenSources.has(s))) : []),
    [data, hiddenSources],
  )
  const viewData = useMemo(() => (data ? { ...data, interactions: view } : null), [data, view])
  const interactions = view
  const logs = useLogFilters(interactions)
  const [logHandles, setLogHandles] = useState([])
  const [profileFor, setProfileFor] = useState(null)
  const [edgePair, setEdgePair] = useState(null)
  const logRows = useMemo(
    () => filterByDirection(filterByHandles(logs.filtered, logHandles), direction),
    [logs.filtered, logHandles, direction],
  )
  const directions = useMemo(() => {
    const t = data?.targets || []
    return t.length < 2 ? [] : t.flatMap((a) => t.filter((b) => b !== a).map((b) => ({ value: `${a}>${b}`, label: `@${a} → @${b}` })))
  }, [data])
  const pager = usePagination(logRows, PAGE_SIZES[0])
  const [logMode, setLogMode] = useState('posts')  // 'posts' = comments grouped under each post, 'flat' = one row per interaction
  const grouped = useMemo(() => groupByPost(logRows, data?.posts), [logRows, data])
  const groupPager = usePagination(grouped, PAGE_SIZES[0])

  const showInLogs = useCallback((handles) => {
    const wasFull = fs.full
    fs.exit()  // leave full screen first, the logs are on the normal page
    setLogHandles(handles)
    logs.setFilter('ALL')
    logs.setSearchTerm('')
    setProfileFor(null)
    setEdgePair(null)
    setTimeout(() => document.getElementById('logs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), wasFull ? 350 : 60)
  }, [logs, fs])
  const showPair = useCallback((a, b) => {
    setProfileFor(null)
    setEdgePair([a, b])
    // in full screen the details open in a drawer on the left, so there is nothing to scroll to
    if (!fs.full) setTimeout(() => document.getElementById('pair-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }, [fs.full])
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
    options: opts,
  }
  const plan = useQueryPlan(apiParams, SECTIONS.planPreview && validation.errors.length === 0)

  const handleAnalyze = async () => {
    if (validation.errors.length) return
    setEdgePair(null); setProfileFor(null); setLogHandles([]); setHiddenSources(new Set()); setDirection('')
    await run(apiParams)  // queued on the server; the result arrives in `data` when it is ready
  }
  useEffect(() => {
    if (data?.interactions?.length) inspector.select(data.interactions[0])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  // log filters: only types that exist in this result
  const logFilters = ['ALL']
  if (stats.replies) logFilters.push('REPLY')
  if (stats.mentions) logFilters.push('MENTION')
  if (stats.reposts) logFilters.push('REPOST')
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
      <QueueStatus job={job} busy={busy} submitting={submitting} onCancel={cancel} onResume={resume} onDismissBusy={dismissBusy} />
      {!data && !loading && !error && !busy && <EmptyState />}

      {data && !loading && (
        <>
          {SECTIONS.statsCards && features.stats_cards && (
            <ResultFilters data={data} hidden={hiddenSources} onToggle={toggleSource} onReset={() => setHiddenSources(new Set())} />
          )}
          {SECTIONS.statsCards && features.stats_cards && (
            <StatsCards data={data} view={view} stats={stats} showSentiment={features.sentiment} onPickFilter={logs.setFilter} />
          )}

          {SECTIONS.topInteractors && features.interactors && (
            <TopInteractors data={viewData} topN={topN} onTopNChange={setTopN} showSentiment={features.sentiment} onOpen={setProfileFor} />
          )}

          {SECTIONS.graph && (
            <div className="ig-page__main">
              <div className={`ig-page__graph ${SECTIONS.inspector && features.ollama_inspector ? '' : 'ig-page__graph--full'}`}>
                <NetworkGraph data={viewData} topN={topN} onNodeClick={setProfileFor} onEdgeClick={showPair} full={fs.full} onToggleFull={fs.toggle} />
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
            <div id="pair-detail" className={fs.full ? 'drawer-left' : ''}>
              <InteractionDetail
                a={edgePair[0]} b={edgePair[1]}
                rows={pairRows(view, edgePair[0], edgePair[1])}
                showSentiment={features.sentiment}
                onClose={() => setEdgePair(null)}
                onShowInLogs={showInLogs}
              />
            </div>
          )}

          {SECTIONS.logs && features.interaction_logs && (
            <InteractionLogs
              pager={pager}
              mode={logMode}
              onModeChange={setLogMode}
              groupPager={groupPager}
              selectedItem={inspector.selectedItem}
              onSelect={inspector.select}
              handles={logHandles}
              onClearHandles={() => setLogHandles([])}
              onPickHandle={(h) => setLogHandles([h])}
              directions={directions}
              direction={direction}
              onDirectionChange={setDirection}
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
          data={viewData}
          onClose={() => setProfileFor(null)}
          onShowPair={showPair}
          onShowInLogs={showInLogs}
        />
      )}

      {SECTIONS.footer && <Footer data={data} />}
    </main>
  )
}
