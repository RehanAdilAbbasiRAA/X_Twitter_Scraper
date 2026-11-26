import './ErrorBanner.css'

export default function ErrorBanner({ message }) {
  if (!message) return null
  return (
    <div className="error-banner" role="alert">
      <i className="fa-solid fa-triangle-exclamation" /> {message}
    </div>
  )
}
