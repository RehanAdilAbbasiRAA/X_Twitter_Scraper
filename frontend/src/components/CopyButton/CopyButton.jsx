import { useState } from 'react'
import './CopyButton.css'

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const t = document.createElement('textarea')
    t.value = text
    t.style.position = 'fixed'
    t.style.opacity = '0'
    document.body.appendChild(t)
    t.select()
    document.execCommand('copy')
    document.body.removeChild(t)
  }
}

export default function CopyButton({ text, label, title = 'Copy' }) {
  const [done, setDone] = useState(false)
  const onClick = async (e) => {
    e.stopPropagation()
    e.preventDefault()
    await copy(text)
    setDone(true)
    setTimeout(() => setDone(false), 1200)
  }
  return (
    <button type="button" className={`copy ${done ? 'copy--done' : ''}`} onClick={onClick} title={done ? 'Copied' : title}>
      <i className={`fa-solid ${done ? 'fa-check' : 'fa-copy'}`} />{label && <span>{done ? 'Copied' : label}</span>}
    </button>
  )
}
