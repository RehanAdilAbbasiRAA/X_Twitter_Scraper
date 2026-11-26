import './LoadingState.css'

export default function LoadingState() {
  return (
    <section className="loading glass-card">
      <i className="fa-solid fa-circle-notch loading__spinner spin" />
      <h3 className="loading__title">Safely Scraped Posts in Progress...</h3>
      <p className="loading__text">Cached searches load instantly; new ones queue via semaphore &amp; the rotating account pool.</p>
    </section>
  )
}
