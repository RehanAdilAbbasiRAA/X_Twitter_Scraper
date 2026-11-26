import './EmptyState.css'

export default function EmptyState() {
  return (
    <section className="empty glass-card">
      <div className="empty__icon"><i className="fa-solid fa-magnifying-glass" /></div>
      <h3 className="empty__title">Ready for Enterprise Scraping</h3>
      <p className="empty__text">
        Select your target volume limit (up to 1,000 posts). Results are cached in MongoDB; the backend uses
        semaphores and delay jitter to safely scrape large networks.
      </p>
    </section>
  )
}
