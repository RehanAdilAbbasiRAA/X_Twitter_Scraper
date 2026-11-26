import { useEffect, useRef } from 'react'
import { apiUrl } from '../../api/client.js'
import { CANVAS_HEIGHT } from '../../utils/constants.js'
import { drawGraph } from '../../utils/drawGraph.js'
import { buildNodes } from '../../utils/graph.js'
import './NetworkGraph.css'

export default function NetworkGraph({ data }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !data?.targets) return
    const ctx = canvas.getContext('2d')
    const width = (canvas.width = canvas.parentElement.clientWidth)
    const height = (canvas.height = CANVAS_HEIGHT)
    ctx.clearRect(0, 0, width, height)

    return drawGraph(ctx, {
      nodes: buildNodes(data.targets, width, height),
      interactions: data.interactions,
      avatars: data.avatars,
      resolveUrl: apiUrl,
    })
  }, [data])

  return (
    <section className="graph glass-card">
      <div className="graph__head">
        <div>
          <h3 className="graph__title"><i className="fa-solid fa-share-nodes" /> Multi-Node Target Network Graph</h3>
          <p className="graph__sub">Inter-account interaction topology and sentiment weighted links</p>
        </div>
        <span className="graph__tag">N-Node Polygon</span>
      </div>

      <div className="graph__canvas-wrap">
        <canvas ref={canvasRef} className="graph__canvas" />
      </div>

      <div className="graph__legend">
        <div><span className="graph__dot graph__dot--hostile" /> Dominant Hostile</div>
        <div><span className="graph__dot graph__dot--friendly" /> Dominant Friendly</div>
        <div><span className="graph__dot graph__dot--neutral" /> Neutral / Mixed</div>
      </div>
    </section>
  )
}
