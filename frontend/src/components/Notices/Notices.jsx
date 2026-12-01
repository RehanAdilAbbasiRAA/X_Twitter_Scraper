import './Notices.css'

const ICON = { error: 'fa-circle-xmark', warn: 'fa-triangle-exclamation', info: 'fa-circle-info' }

/** items: [{ level: 'error' | 'warn' | 'info', text }] */
export default function Notices({ items }) {
  if (!items?.length) return null
  return (
    <ul className="notices">
      {items.map((n, i) => (
        <li key={`${n.level}-${i}`} className={`notices__item notices__item--${n.level}`}>
          <i className={`fa-solid ${ICON[n.level]}`} /> <span>{n.text}</span>
        </li>
      ))}
    </ul>
  )
}
