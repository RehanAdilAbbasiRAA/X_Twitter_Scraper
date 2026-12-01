import './Footer.css'

export default function Footer({ data }) {
  const c = data?.cache
  return (
    <footer className="footer glass-card">
      <div className="footer__brand">
        <i className="fa-solid fa-diagram-project" /> X Interaction Graph
        <span className="footer__muted"> · twscrape + Ollama · MongoDB cache</span>
      </div>
      {c && (
        <div className="footer__stats">
          <span title="Served from MongoDB"><i className="fa-solid fa-database" /> {c.cached_calls} cached</span>
          <span title="Requests sent to X"><i className="fa-solid fa-cloud-arrow-down" /> {c.live_calls} live</span>
          {c.new_posts > 0 && <span><i className="fa-solid fa-plus" /> {c.new_posts} new posts</span>}
        </div>
      )}
      <div className="footer__muted">© {new Date().getFullYear()} · for research use</div>
    </footer>
  )
}
