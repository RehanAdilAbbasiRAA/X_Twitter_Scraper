import { useCallback, useEffect, useState } from 'react'

/**
 * Full screen for the graph. Uses the whole document (so pop-ups and drawers still show) plus a CSS overlay,
 * so it also works where the browser has no Fullscreen API (iPhone). Esc leaves it.
 */
export default function useFullscreen() {
  const [full, setFull] = useState(false)

  const exit = useCallback(() => {
    setFull(false)
    document.body.classList.remove('no-scroll')
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
  }, [])

  const enter = useCallback(() => {
    setFull(true)
    document.body.classList.add('no-scroll')
    document.documentElement.requestFullscreen?.().catch(() => {})
  }, [])

  const toggle = useCallback(() => (full ? exit() : enter()), [full, enter, exit])

  useEffect(() => {
    const onChange = () => { if (!document.fullscreenElement) { setFull(false); document.body.classList.remove('no-scroll') } }
    const onKey = (e) => { if (e.key === 'Escape') exit() }
    document.addEventListener('fullscreenchange', onChange)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      window.removeEventListener('keydown', onKey)
      document.body.classList.remove('no-scroll')
    }
  }, [exit])

  return { full, enter, exit, toggle }
}
