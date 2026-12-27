import { useEffect, useRef, useState } from 'react'
import { cropBox } from '../photo.js'
import { ErrorBox } from './ui.jsx'
import { tx } from '../i18n.js'

const MAX_ZOOM = 4

/** Lets the member choose which part of the picture is used: drag, pinch, arrow keys and a zoom slider. */
export default function PhotoCropper({ picture, heading, aspect, round = false, onSave, onClose }) {
  const dialog = useRef(null)
  const frame = useRef(null)
  const fingers = useRef(new Map())
  const [view, setView] = useState({ x: 0.5, y: 0.5, zoom: 1 })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const W = picture.naturalWidth
  const H = picture.naturalHeight
  const box = cropBox(W, H, aspect, view)

  useEffect(() => {
    dialog.current.showModal()
    frame.current.focus()
  }, [])

  // Starts from the visible box, so that dragging back from an edge reacts at once.
  function change(dx, dy, zoomBy = 1) {
    setView((old) => {
      const b = cropBox(W, H, aspect, old)
      return {
        x: (b.left + b.w / 2 - dx * b.w) / W,
        y: (b.top + b.h / 2 - dy * b.h) / H,
        zoom: Math.min(Math.max(old.zoom * zoomBy, 1), MAX_ZOOM),
      }
    })
  }

  function down(e) {
    e.currentTarget.setPointerCapture(e.pointerId)
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }

  function move(e) {
    const all = fingers.current
    const before = all.get(e.pointerId)
    if (!before) return
    const now = { x: e.clientX, y: e.clientY }
    const other = [...all].find(([id]) => id !== e.pointerId)?.[1]
    const far = (p) => Math.max(Math.hypot(p.x - other.x, p.y - other.y), 1)
    const share = all.size > 1 ? 0.5 : 1 // with two fingers the picture follows the middle between them
    const { width, height } = frame.current.getBoundingClientRect()
    change((share * (now.x - before.x)) / width, (share * (now.y - before.y)) / height, other ? far(now) / far(before) : 1)
    all.set(e.pointerId, now)
  }

  const up = (e) => fingers.current.delete(e.pointerId)

  function key(e) {
    const step = { ArrowLeft: [0.04, 0], ArrowRight: [-0.04, 0], ArrowUp: [0, 0.04], ArrowDown: [0, -0.04] }[e.key]
    if (!step) return
    e.preventDefault()
    change(...step)
  }

  async function save() {
    setBusy(true)
    setError('')
    try {
      await onSave(box)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  const percent = (n) => `${n * 100}%`
  return (
    <dialog className="picker cropper" ref={dialog} onClose={onClose} aria-labelledby="cropper-title">
      <div className="picker-head"><h2 id="cropper-title">{heading}</h2></div>
      <div className={`crop-frame ${round ? 'round' : ''}`} style={{ aspectRatio: aspect }} ref={frame} tabIndex={0} role="group"
        aria-label={tx('Position of the picture. Use the arrow keys to move it.')}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}>
        <img src={picture.src} alt="" draggable={false}
          style={{ width: percent(W / box.w), height: percent(H / box.h), left: percent(-box.left / box.w), top: percent(-box.top / box.h) }} />
      </div>
      <label className="crop-zoom">
        <span>{tx('Zoom')}</span>
        <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={view.zoom} onChange={(e) => change(0, 0, Number(e.target.value) / view.zoom)} />
      </label>
      <p className="muted">{tx('Drag the picture to choose what is shown.')}</p>
      <ErrorBox message={error} />
      <div className="crop-actions">
        <button className="btn btn-ghost" disabled={busy} onClick={() => dialog.current.close()}>{tx('Cancel')}</button>
        <button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? tx('Please wait…') : tx('Save')}</button>
      </div>
    </dialog>
  )
}
