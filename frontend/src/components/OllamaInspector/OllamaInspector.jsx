import './OllamaInspector.css'

export default function OllamaInspector({ selectedItem, result, loading, model, onAnalyze }) {
  return (
    <aside className="inspector glass-card">
      <div>
        <div className="inspector__head">
          <h3 className="inspector__title"><i className="fa-solid fa-brain" /> Local Ollama Inspector</h3>
          <span className="inspector__model">{model}</span>
        </div>

        {selectedItem ? (
          <div className="inspector__body">
            <div className="inspector__tweet">
              <div className="inspector__meta">
                <span className="inspector__sender">@{selectedItem.sender}</span>
                <span>{selectedItem.timestamp.substring(0, 16)}</span>
              </div>
              <p className="inspector__content">"{selectedItem.content}"</p>
              <div className="inspector__link-row">
                <a className="inspector__link" href={selectedItem.tweet_url} target="_blank" rel="noopener noreferrer">
                  <span>View Tweet</span> <i className="fa-solid fa-arrow-up-right-from-square" />
                </a>
              </div>
            </div>

            <button className="inspector__analyze" onClick={() => onAnalyze(selectedItem)} disabled={loading}>
              <i className={loading ? 'fa-solid fa-spinner spin' : 'fa-solid fa-microchip'} />
              <span>Re-Analyze via Local Ollama</span>
            </button>

            {result && (
              <div className="inspector__result">
                <div className="inspector__result-head">
                  <span className="inspector__label">Label: {result.label}</span>
                  <span className="inspector__score">Score: {result.score || 'N/A'}</span>
                </div>
                <p className="inspector__summary">{result.summary}</p>
              </div>
            )}
          </div>
        ) : (
          <p className="inspector__empty">Click any row in the interaction logs table below to inspect and test via local Ollama.</p>
        )}
      </div>

      <button className="inspector__print no-print" onClick={() => window.print()}>
        <i className="fa-solid fa-file-pdf" /> Print / Save Intelligence Dossier
      </button>
    </aside>
  )
}
