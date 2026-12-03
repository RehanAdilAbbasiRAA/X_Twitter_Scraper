import { useEffect, useState } from 'react'
import { apiUrl } from '../../api/client.js'
import { fetchProfile } from '../../api/profileApi.js'
import { pairRows } from '../../utils/describe.js'
import CopyButton from '../CopyButton/CopyButton.jsx'
import './ProfilePopup.css'

const fmt = (n) => (typeof n === 'number' ? n.toLocaleString() : '-')

/** Click a node: stored profile + how this account interacts with each target. */
export default function ProfilePopup({ username, data, onClose, onShowPair, onShowInLogs, onLoaded, onAddHandle, addBlocked = '', itemsPerHandle = 0 }) {
  const [profile, setProfile] = useState(data.profiles?.[username] || null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const user = data.users?.[username] || {}

  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const load = async () => {
    setBusy(true)
    setErr('')
    try {
      const p = await fetchProfile(username)
      setProfile(p)
      onLoaded?.(username, p)  // the graph node gets its photo; the profile is cached on the server too
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const others = data.targets.filter((t) => t !== username)
  const rows = others.map((t) => ({ t, n: pairRows(data.interactions, username, t).length })).filter((r) => r.n > 0)
  const total = data.interactions.filter((r) => r.sender === username || r.recipient === username).length
  const isTarget = data.targets.includes(username)
  const avatar = apiUrl(profile?.avatar_url || data.avatars?.[username] || user.avatar)

  return (
    <div className="pp__backdrop" onClick={onClose}>
      <div className="pp glass-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`@${username} profile`}>
        <button className="pp__close" onClick={onClose} aria-label="Close"><i className="fa-solid fa-xmark" /></button>
        <div className="pp__head">
          <img className="pp__avatar" src={avatar} alt="" onError={(e) => { e.currentTarget.style.visibility = 'hidden' }} />
          <div className="pp__id">
            <div className="pp__name">{profile?.name || user.name || username}{profile?.verified && <i className="fa-solid fa-circle-check pp__verified" title="Verified" />}</div>
            <div className="pp__handle">@{username} <CopyButton text={`@${username}`} label="Copy @handle" title="Copy @handle" /> <CopyButton text={username} label="Copy name" title="Copy handle without @" /></div>
          </div>
        </div>

        {profile ? (
          <>
            {profile.bio && <p className="pp__bio">{profile.bio}</p>}
            <div className="pp__stats">
              <div><b>{fmt(profile.followers)}</b><span>Followers</span></div>
              <div><b>{fmt(profile.following)}</b><span>Following</span></div>
              <div><b>{fmt(profile.posts_count)}</b><span>Posts</span></div>
            </div>
            <dl className="pp__meta">
              {profile.location && <><dt>Location</dt><dd>{profile.location}</dd></>}
              {profile.joined && <><dt>Joined</dt><dd>{profile.joined.substring(0, 10)}</dd></>}
              {profile.id && <><dt>User ID</dt><dd>{profile.id} <CopyButton text={profile.id} title="Copy user id" /></dd></>}
            </dl>
          </>
        ) : (
          <div className="pp__noprofile">
            <p>No stored profile for this account (it only appeared as an interactor).</p>
            <button className="pp__btn" onClick={load} disabled={busy}>
              <i className={busy ? 'fa-solid fa-spinner spin' : 'fa-solid fa-user'} /> {busy ? 'Loading...' : 'Load profile (1 X call, then cached)'}
            </button>
            {err && <p className="pp__err">{err}</p>}
          </div>
        )}

        <div className="pp__section">
          <div className="pp__section-title">Interactions in this result: {total}</div>
          {rows.length > 0 && (
            <ul className="pp__links">
              {rows.map(({ t, n }) => (
                <li key={t}>
                  <span>with <b>@{t}</b></span>
                  <button className="pp__link" onClick={() => onShowPair(username, t)}>{n} interaction{n > 1 ? 's' : ''} - explain</button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {!isTarget && (
          <div className="pp__add">
            <button className="pp__btn pp__btn--add" onClick={() => onAddHandle(username)} disabled={!!addBlocked}>
              <i className="fa-solid fa-user-plus" /> Analyze @{username} as a new handle
            </button>
            <small>{addBlocked || `Reads its newest ${itemsPerHandle} items with the same settings, adds it to the graph and keeps everything already collected.`}</small>
          </div>
        )}

        <div className="pp__actions">
          <button className="pp__btn" onClick={() => onShowInLogs([username])}><i className="fa-solid fa-table-list" /> Show only this account in logs</button>
          <a className="pp__btn pp__btn--ghost" href={`https://x.com/${username}`} target="_blank" rel="noopener noreferrer"><i className="fa-brands fa-x-twitter" /> Open on X</a>
        </div>
      </div>
    </div>
  )
}
