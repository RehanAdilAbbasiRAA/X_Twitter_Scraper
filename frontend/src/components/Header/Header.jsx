import './Header.css'

export default function Header({ cached, ollamaModel, showOllama = true }) {
  return (
    <header className="header glass-card">
      <div className="header__brand">
        <div className="header__icon"><i className="fa-solid fa-diagram-project" /></div>
        <div>
          <div className="header__title-row">
            <h1 className="header__title">X / Twitter Link Intelligence Suite</h1>
            <span className="header__version">Enterprise v3.5 + Ollama</span>
          </div>
          <p className="header__subtitle">Rate-Limited Queue, Multi-Account Rotation &amp; Local Ollama Integration</p>
        </div>
      </div>
      <div className="header__badges">
        {cached && (
          <span className="header__badge header__badge--cache">
            <i className="fa-solid fa-bolt" /> CACHE HIT
          </span>
        )}
        {showOllama && (
          <span className="header__badge header__badge--ollama" title={ollamaModel}>
            <i className="fa-solid fa-brain" /> LOCAL OLLAMA READY
          </span>
        )}
      </div>
    </header>
  )
}
