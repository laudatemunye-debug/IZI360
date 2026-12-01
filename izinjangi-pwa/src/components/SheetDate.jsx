import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

const MOIS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre']
const JOURS = ['L','M','M','J','V','S','D']
const pad = (n) => String(n).padStart(2, '0')
const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`
const parse = (v) => { const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return r ? { y: +r[1], m: +r[2] - 1, d: +r[3] } : null }
const todayP = () => { const t = new Date(); return { y: t.getFullYear(), m: t.getMonth(), d: t.getDate() } }
const G = '#1D9E75', GD = '#085041', GL = '#E1F5EE', BR = '#D3D1C7', TX = '#2C2C2A', TX2 = '#6B6B66'

export default function SheetDate({ value, onChange, inp, title = 'Date', placeholder = 'Choisir une date', clearable = false }) {
  const [open, setOpen] = useState(false)
  const sel = parse(value)
  const t = todayP()
  const [view, setView] = useState({ y: (sel || t).y, m: (sel || t).m })
  const ovRef = useRef(null), listRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const ov = ovRef.current, li = listRef.current
    if (!ov || !li) return
    const onStart = () => { const max = li.scrollHeight - li.clientHeight; if (max <= 0) return; if (li.scrollTop <= 0) li.scrollTop = 1; else if (li.scrollTop >= max) li.scrollTop = max - 1 }
    const onMove = (e) => { if (!li.contains(e.target) || li.scrollHeight <= li.clientHeight) e.preventDefault() }
    li.addEventListener('touchstart', onStart, { passive: true })
    ov.addEventListener('touchmove', onMove, { passive: false })
    return () => { li.removeEventListener('touchstart', onStart); ov.removeEventListener('touchmove', onMove) }
  }, [open])

  useEffect(() => {
    if (!open) return
    const b = document.body
    const y = window.scrollY
    const prev = { pos: b.style.position, top: b.style.top, w: b.style.width }
    b.style.position = 'fixed'; b.style.top = `-${y}px`; b.style.width = '100%'
    return () => { b.style.position = prev.pos; b.style.top = prev.top; b.style.width = prev.w; window.scrollTo(0, y) }
  }, [open])

  const openIt = () => { const s = parse(value) || todayP(); setView({ y: s.y, m: s.m }); setOpen(true) }
  const go = (dm) => setView((v) => { let m = v.m + dm, y = v.y; while (m < 0) { m += 12; y-- } while (m > 11) { m -= 12; y++ } return { y, m } })
  const pick = (v) => { onChange(v); setOpen(false) }

  const offset = (new Date(view.y, view.m, 1).getDay() + 6) % 7
  const nb = new Date(view.y, view.m + 1, 0).getDate()
  const cells = []
  for (let i = 0; i < offset; i++) cells.push(null)
  for (let d = 1; d <= nb; d++) cells.push(d)

  const label = sel ? `${pad(sel.d)}/${pad(sel.m + 1)}/${sel.y}` : placeholder
  const nav = { background: '#F1EFE8', border: 'none', borderRadius: 8, width: 36, height: 36, fontSize: 15, color: TX, cursor: 'pointer', fontFamily: 'inherit' }

  return (
    <>
      <button type="button" onClick={openIt} style={{ ...inp, display: 'flex', alignItems: 'center', justifyContent: 'space-between', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', color: sel ? TX : TX2 }}>
        <span>{label}</span><span style={{ fontSize: 14 }}>📅</span>
      </button>
      {open && createPortal(
        <div ref={ovRef} onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)', zIndex: 1000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <style>{`@keyframes sheetUp{from{transform:translateY(100%)}to{transform:translateY(0)}}`}</style>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, backgroundColor: '#fff', borderRadius: '20px 20px 0 0', maxHeight: '85vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', animation: 'sheetUp .25s ease-out' }}>
            <div style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: BR, margin: '10px auto 4px' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 16px 10px' }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: TX }}>{title}</div>
              <button type="button" onClick={() => setOpen(false)} style={{ background: '#F1EFE8', border: 'none', borderRadius: 8, width: 30, height: 30, fontSize: 14, color: TX2, cursor: 'pointer' }}>✕</button>
            </div>
            <div ref={listRef} style={{ flex: '1 1 auto', minHeight: 0, maxHeight: 'calc(85vh - 64px)', overflowY: 'auto', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', touchAction: 'pan-y', padding: '0 16px calc(env(safe-area-inset-bottom) + 20px)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" style={nav} onClick={() => go(-12)}>«</button>
                  <button type="button" style={nav} onClick={() => go(-1)}>‹</button>
                </div>
                <div style={{ fontSize: 15, fontWeight: 700, color: GD }}>{MOIS[view.m]} {view.y}</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" style={nav} onClick={() => go(1)}>›</button>
                  <button type="button" style={nav} onClick={() => go(12)}>»</button>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4 }}>
                {JOURS.map((j, i) => <div key={i} style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: TX2, padding: '4px 0' }}>{j}</div>)}
                {cells.map((d, i) => {
                  if (d == null) return <div key={'e' + i} />
                  const isSel = sel && sel.y === view.y && sel.m === view.m && sel.d === d
                  const isToday = t.y === view.y && t.m === view.m && t.d === d
                  return (
                    <button type="button" key={d} onClick={() => pick(iso(view.y, view.m, d))} style={{ height: 40, borderRadius: 10, fontSize: 14, fontFamily: 'inherit', cursor: 'pointer', fontWeight: isSel || isToday ? 800 : 500, border: isToday && !isSel ? `1.5px solid ${G}` : '1px solid transparent', backgroundColor: isSel ? G : '#fff', color: isSel ? '#fff' : TX }}>{d}</button>
                  )
                })}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                <button type="button" onClick={() => pick(iso(t.y, t.m, t.d))} style={{ flex: 1, padding: 12, borderRadius: 10, border: `1px solid ${G}`, backgroundColor: GL, color: GD, fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}>Aujourd’hui</button>
                {clearable && value && <button type="button" onClick={() => pick('')} style={{ flex: 1, padding: 12, borderRadius: 10, border: `1px solid ${BR}`, backgroundColor: '#fff', color: TX2, fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>Effacer</button>}
              </div>
            </div>
          </div>
        </div>
      , document.body)}
    </>
  )
}
