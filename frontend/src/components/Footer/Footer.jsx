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
          <span title="Read from saved data in MongoDB"><i className="fa-solid fa-database" /> {c.cached_calls} reused from MongoDB</span>
          <span title="New requests sent to X in the last run"><i className="fa-solid fa-cloud-arrow-down" /> {c.live_calls} new requests to X</span>
          {c.new_posts > 0 && <span><i className="fa-solid fa-plus" /> {c.new_posts} new posts found</span>}
        </div>
      )}
      <div className="footer__muted">© {new Date().getFullYear()} · for research use</div>
    </footer>
  )
}
