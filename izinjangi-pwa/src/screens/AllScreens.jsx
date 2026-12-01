import SheetDate from '../components/SheetDate.jsx'
import { createPortal } from 'react-dom'
import { getCycleDueDate } from '../data/frequency'
import { newChallenge, recoveryRef, recoveryAvailable, verifyRecovery } from '../data/recovery'
import SuperAdmin from '../components/SuperAdmin'
import { elementToPDF } from '../data/pdfRender'
import { InboxSection, inboxHas } from '../components/LikelembaInbox'
import { unreadCount } from '../data/likelemba'
// ============================================================
// Likelemba — AllScreens.jsx
// Design cohérent, iconographie lucide-react uniquement (zéro emoji)
// ============================================================
import { useState, useRef, useEffect } from 'react'
import jsPDF from 'jspdf'
import html2canvas from 'html2canvas'
import tontineLogoDefault from '../assets/logo-likelemba.png'
import { getAppLogo, setAppLogo, resetAppLogo } from '../data/appIdentity'
import {
  ArrowLeft, Check, X, ChevronRight, Bell, Pencil, Coins, RotateCw,
  Crown, Printer, Share2, KeyRound, Lock, Package, TriangleAlert,
  Trash2, Save, Download, ClipboardList, Clock, Phone, Mail, Wallet,
  Users, BarChart3, Settings, Plus, CircleCheck, Banknote, UserPlus,
  UserMinus, Search, Repeat2, WalletCards, ReceiptText, ShieldCheck,
  CalendarClock, Percent, ImageUp, RotateCcw, Contact,
} from 'lucide-react'

import { FREQUENCY_UNITS, WEEKDAYS, buildFrequencyLabel, getNextDueDate, formatDueDate, resolveInputMode, clampFrequencyCount, MAX_MOIS_DAY } from '../data/frequency'
import { useGoogleDrive } from '../hooks/useGoogleDrive'
import GoogleSyncButton from '../components/GoogleSyncButton'

const C = {
  g:'#1D9E75', gd:'#085041', gl:'#E1F5EE', g2:'#0F6E56',
  amb:'#BA7517', ambl:'#FAEEDA', ambd:'#633806',
  rd:'#E24B4A', rdl:'#FCEBEB',
  bl:'#378ADD', bll:'#E6F1FB', bld:'#0C447C',
  gr:'#F1EFE8', grb:'#D3D1C7',
  bg:'#F4F4F0', white:'#FFFFFF', text:'#1A1A1A', text2:'#5F5E5A',
  pur:'#EEEDFE', purd:'#3C3489',
}

const fmt = (n,sym) => `${Number(n||0).toLocaleString('fr-FR')} ${sym}`
const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString('fr-FR',{day:'2-digit',month:'short',year:'numeric'}) : ''
function daysDiffFromToday(date){ if(!date) return null; const t=new Date(); t.setHours(0,0,0,0); const d=new Date(date); d.setHours(0,0,0,0); return Math.round((d-t)/86400000) }
function isDuePassed(date){ const diff=daysDiffFromToday(date); return diff!==null && diff<0 }
function isDueTomorrow(date){ return daysDiffFromToday(date)===1 }
function isDueOneDayPassed(date){ return daysDiffFromToday(date)===-1 }
const fmtDateTime = (iso) => iso ? new Date(iso).toLocaleString('fr-FR',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}) : ''
const initials = (name='') => name.trim().split(' ').slice(0,2).map(w=>w[0]?.toUpperCase()||'').join('')
const genId = () => Date.now().toString(36)+Math.random().toString(36).slice(2,6)
const genRec = () => 'REC-'+Date.now().toString().slice(-6)
const uid = () => Math.random().toString(36).slice(2,10).toUpperCase()
const nowISO = () => new Date().toISOString()

const TYPES_PAY = [
 {key:'cotisation', label:'Cotisation'},
 {key:'penalite', label:'Pénalité de retard'},
 {key:'frais', label:'Frais de gestion'},
 {key:'versement', label:'Versement cagnotte'},
]

const MODES = ['Espèces','M-Pesa','Airtel Money','Orange Money','Afrimoney','Virement bancaire','Autre']

const CURRENCIES = [
 {code:'FCFA',symbol:'FCFA',name:'Franc CFA BCEAO'},
 {code:'XAF', symbol:'XAF', name:'Franc CFA BEAC' },
 {code:'USD', symbol:'$', name:'Dollar américain'},
 {code:'EUR', symbol:'€', name:'Euro' },
 {code:'GBP', symbol:'£', name:'Livre sterling' },
 {code:'NGN', symbol:'₦', name:'Naira nigérian' },
 {code:'GHS', symbol:'₵', name:'Cedi ghanéen' },
 {code:'ZAR', symbol:'R', name:'Rand sud-africain'},
 {code:'CDF', symbol:'FC', name:'Franc congolais' },
 {code:'MAD', symbol:'DH', name:'Dirham marocain' },
]

const AV_COLORS = [
 {bg:C.gl, fg:C.gd },{bg:C.bll, fg:C.bld },{bg:C.ambl,fg:C.ambd},
 {bg:C.rdl, fg:'#791F1F'},{bg:C.pur, fg:C.purd},
]

const PAD_KEYS = [['1','2','3'],['4','5','6'],['7','8','9'],['','0','del']]

async function printPDFElement(el,opts) {
 try { const pdf = await elementToPDF(el,opts); pdf.autoPrint(); window.open(pdf.output('bloburl'),'_blank') }
 catch(e){ console.error('PDF error',e); window.print() }
}
async function shareViaPDF(el,receiptInfo,tontineName) {
 const msg = `Reçu N°${receiptInfo.receiptNum}\nTontine: ${tontineName}\nMembre: ${receiptInfo.memberName}\nMontant: ${receiptInfo.amount}\nDate: ${fmtDate(receiptInfo.date)}`
 try {
   const pdf = await elementToPDF(el)
   const blob = pdf.output('blob')
   const file = new File([blob],`recu-${receiptInfo.receiptNum}.pdf`,{type:'application/pdf'})
   if(navigator.share && navigator.canShare && navigator.canShare({files:[file]})){
     await navigator.share({files:[file],title:'Reçu Likelemba',text:msg}); return
   }
   const url = URL.createObjectURL(blob)
   const a = document.createElement('a'); a.href=url; a.download=`recu-${receiptInfo.receiptNum}.pdf`; a.click()
   setTimeout(()=>{ URL.revokeObjectURL(url); window.open('https://wa.me/?text='+encodeURIComponent(msg),'_blank') },800)
 } catch(e){ window.open('https://wa.me/?text='+encodeURIComponent(msg),'_blank') }
}
async function shareDocPDF(el,filename,phone,textMsg,opts) {
 const digits=(phone||'').replace(/[^0-9]/g,'')
 const waUrl = digits ? `https://wa.me/${digits}?text=${encodeURIComponent(textMsg)}` : `https://wa.me/?text=${encodeURIComponent(textMsg)}`
 try {
 const pdf = await elementToPDF(el,opts)
 const blob = pdf.output('blob')
 const file = new File([blob],filename,{type:'application/pdf'})
 if(navigator.share && navigator.canShare && navigator.canShare({files:[file]})){
 await navigator.share({files:[file],title:filename,text:textMsg}); return
 }
 const url = URL.createObjectURL(blob)
 const a = document.createElement('a'); a.href=url; a.download=filename; a.click()
 setTimeout(()=>{ URL.revokeObjectURL(url); window.open(waUrl,'_blank') },800)
 } catch(e){ window.open(waUrl,'_blank') }
}

/* ---------------------------- Composants partagés ---------------------------- */

const Avatar = ({name='',index=0,size=40}) => {
 const col = AV_COLORS[index%AV_COLORS.length]
 return <div style={{width:size,height:size,borderRadius:size/2,backgroundColor:col.bg,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}><span style={{color:col.fg,fontSize:size*0.32,fontWeight:700}}>{initials(name)}</span></div>
}
const ProgBar = ({pct,color=C.g}) => <div style={{height:5,backgroundColor:C.gr,borderRadius:3,overflow:'hidden'}}><div style={{height:'100%',width:`${Math.min(pct,100)}%`,backgroundColor:color,borderRadius:3}}/></div>
const Badge = ({label,type='ok',icon:Icon}) => {
 const cols={ok:{bg:C.gl,fg:C.gd},warn:{bg:C.ambl,fg:C.ambd},bad:{bg:C.rdl,fg:'#791F1F'},info:{bg:C.bll,fg:C.bld}}
 const col=cols[type]||cols.ok
 return <span style={{backgroundColor:col.bg,color:col.fg,fontSize:10,fontWeight:700,padding:'3px 9px',borderRadius:20,display:'inline-flex',alignItems:'center',gap:4}}>{Icon && <Icon size={11}/>}{label}</span>
}
const Toggle = ({on,onChange}) => (
 <div onClick={e=>{e.stopPropagation();onChange()}} style={{width:42,height:24,borderRadius:12,backgroundColor:on?C.g:C.grb,cursor:'pointer',position:'relative',flexShrink:0}}>
 <div style={{position:'absolute',top:3,left:on?21:3,width:18,height:18,borderRadius:9,backgroundColor:'#fff',transition:'left .15s'}}/>
 </div>
)
const IconCircle = ({icon:Icon, bg, fg, size=36, iconSize=17}) => (
  <div style={{width:size,height:size,borderRadius:size*0.28,backgroundColor:bg,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
    <Icon size={iconSize} color={fg} strokeWidth={2}/>
  </div>
)

// Logo de la tontine : image personnalisée si définie, sinon le symbole IZI360
const Logo = ({ src, size=36, bg='#fff', radius, border }) => (
  <div style={{width:size,height:size,borderRadius:radius??size*0.26,backgroundColor:bg,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,overflow:'hidden',border:border?`1px solid ${C.grb}`:'none'}}>
    {src
      ? <img src={src} alt="Logo" style={{width:'100%',height:'100%',objectFit:'cover'}}/>
      : <img src={getAppLogo() || tontineLogoDefault} alt="Likelemba" style={{width:'78%',height:'78%',objectFit:'contain'}}/>}
  </div>
)

// Redimensionne une image uploadée en carré (max 256px) pour rester léger en localStorage
function resizeImageFile(file, maxSize=256) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = reject
    reader.onload = () => {
      const img = new window.Image()
      img.onerror = reject
      img.onload = () => {
        const side = Math.min(img.width, img.height)
        const sx = (img.width - side) / 2
        const sy = (img.height - side) / 2
        const canvas = document.createElement('canvas')
        canvas.width = maxSize
        canvas.height = maxSize
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, sx, sy, side, side, 0, 0, maxSize, maxSize)
        resolve(canvas.toDataURL('image/png', 0.9))
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}
const BackBtn = ({onClick, dark}) => (
  <button onClick={onClick} style={{background:'rgba(255,255,255,0.16)',border:'none',borderRadius:9,width:32,height:32,display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',flexShrink:0}}>
    <ArrowLeft size={18} color={dark?C.text:'#fff'}/>
  </button>
)

const PinModal = ({title,sub,onConfirm,onCancel,error,onClearError}) => {
 const [pin,setPin] = useState('')
 const press = k => { if(error) onClearError(); if(pin.length<4) setPin(p=>p+k) }
 const del = () => { if(error) onClearError(); setPin(p=>p.slice(0,-1)) }
 const confirm = () => { if(pin.length<4) return; onConfirm(pin); setPin('') }
 return (
 <div style={{position:'fixed',inset:0,backgroundColor:'rgba(0,0,0,0.55)',zIndex:200,display:'flex',alignItems:'flex-end',justifyContent:'center'}}>
 <div style={{width:'100%',maxWidth:480,backgroundColor:C.gd,borderRadius:'20px 20px 0 0',padding:'24px 20px calc(env(safe-area-inset-bottom) + 24px)'}}>
 <div style={{textAlign:'center',marginBottom:20}}>
 <div style={{color:'#fff',fontSize:16,fontWeight:700}}>{title}</div>
 {sub&&<div style={{color:'rgba(255,255,255,0.7)',fontSize:12,marginTop:4}}>{sub}</div>}
 </div>
 <div style={{display:'flex',justifyContent:'center',gap:12,marginBottom:8}}>
 {[0,1,2,3].map(i=><div key={i} style={{width:14,height:14,borderRadius:7,backgroundColor:error?C.rd:pin.length>i?'#fff':'rgba(255,255,255,0.25)',transition:'background .2s'}}/>)}
 </div>
 {error&&<div style={{textAlign:'center',color:'#fff',fontSize:12,marginBottom:4,backgroundColor:'rgba(226,75,74,0.4)',borderRadius:6,padding:'6px 10px'}}>{error}</div>}
 <div style={{display:'flex',flexDirection:'column',gap:10,marginTop:16}}>
 {PAD_KEYS.map((row,ri)=>(
 <div key={ri} style={{display:'flex',justifyContent:'center',gap:16}}>
 {row.map((k,ki)=>(
 <button key={ki} onClick={()=>k==='del'?del():k&&press(k)} disabled={!k&&k!=='0'}
 style={{width:68,height:68,borderRadius:34,backgroundColor:k?'rgba(255,255,255,0.15)':'transparent',border:'none',color:'#fff',fontSize:20,fontWeight:600,cursor:k?'pointer':'default',opacity:k||k==='0'?1:0,fontFamily:'inherit',display:'flex',alignItems:'center',justifyContent:'center'}}>
   {k==='del' ? <X size={20}/> : k}
 </button>
 ))}
 </div>
 ))}
 </div>
 <div style={{display:'flex',gap:10,marginTop:20}}>
 <button onClick={onCancel} style={{flex:1,padding:12,backgroundColor:'rgba(255,255,255,0.1)',color:'#fff',border:'none',borderRadius:10,fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Annuler</button>
 <button onClick={confirm} disabled={pin.length<4}
 style={{flex:1,padding:12,backgroundColor:pin.length===4?C.g:'rgba(255,255,255,0.1)',color:'#fff',border:'none',borderRadius:10,fontSize:14,fontWeight:700,cursor:pin.length===4?'pointer':'default',fontFamily:'inherit'}}>
 Confirmer
 </button>
 </div>
 </div>
 </div>
 )
}

function ConfirmModal({title,message,confirmLabel='Confirmer',cancelLabel='Annuler',danger,onConfirm,onCancel}) {
 return (
 <div style={{position:'fixed',inset:0,backgroundColor:'rgba(0,0,0,0.55)',zIndex:220,display:'flex',alignItems:'center',justifyContent:'center',padding:20}}>
 <div style={{width:'100%',maxWidth:380,backgroundColor:C.white,borderRadius:16,padding:20}}>
 <div style={{fontSize:16,fontWeight:700,color:C.text,marginBottom:10}}>{title}</div>
 <div style={{fontSize:13,color:C.text2,lineHeight:1.5}}>{message}</div>
 <div style={{display:'flex',gap:10,marginTop:20}}>
 <button onClick={onCancel} style={{flex:1,padding:12,backgroundColor:C.gr,color:C.text2,border:'none',borderRadius:10,fontSize:14,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{cancelLabel}</button>
 <button onClick={onConfirm} style={{flex:1,padding:12,backgroundColor:danger?C.rd:C.g,color:'#fff',border:'none',borderRadius:10,fontSize:14,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>{confirmLabel}</button>
 </div>
 </div>
 </div>
 )
}

function SecurityQuestionModal({config,onSave,onCancel}) {
 const [pin,setPin]=useState('')
 const [q,setQ]=useState(config.securityQuestion||'')
 const [a,setA]=useState('')
 const [err,setErr]=useState('')
 const [busy,setBusy]=useState(false)
 const fld={width:'100%',padding:'10px 12px',fontSize:14,borderRadius:8,border:`1px solid ${C.grb}`,outline:'none',boxSizing:'border-box',marginTop:4,fontFamily:'inherit',backgroundColor:C.white}
 const submit=async()=>{
 if(pin!==config.pin) return setErr('PIN actuel incorrect.')
 if(!q) return setErr('Choisissez une question.')
 if(normAnswer(a).length<3) return setErr('La réponse doit contenir au moins 3 caractères.')
 setBusy(true)
 const h=await hashAnswer(a)
 onSave(q,h)
 }
 return (
 <div style={{position:'fixed',inset:0,backgroundColor:'rgba(0,0,0,0.55)',zIndex:200,display:'flex',alignItems:'flex-end',justifyContent:'center'}}>
 <div style={{width:'100%',maxWidth:480,maxHeight:'92dvh',overflowY:'auto',backgroundColor:C.white,borderRadius:'20px 20px 0 0',padding:'20px 20px calc(env(safe-area-inset-bottom) + 20px)',boxSizing:'border-box'}}>
 <div style={{fontSize:16,fontWeight:700,color:C.text,marginBottom:14}}>Question de sécurité</div>
 <label style={{fontSize:12,fontWeight:600,color:C.text2}}>PIN actuel *</label>
 <input type="password" inputMode="numeric" maxLength={4} value={pin} onChange={e=>{setPin(e.target.value);setErr('')}} placeholder="••••" style={fld}/>
 <div style={{height:12}}/>
 <label style={{fontSize:12,fontWeight:600,color:C.text2}}>Question *</label>
 <SheetSelect inp={fld} title="Question de sécurité" placeholder="— Choisir une question —" value={q} onChange={v=>{setQ(v);setErr('')}} options={SECURITY_QUESTIONS.map(x=>({value:x,label:x}))}/>
 <div style={{height:12}}/>
 <label style={{fontSize:12,fontWeight:600,color:C.text2}}>Réponse *</label>
 <input type="text" value={a} onChange={e=>{setA(e.target.value);setErr('')}} placeholder="Votre réponse secrète" style={fld}/>
 {err&&<p style={{color:C.rd,fontSize:12,margin:'10px 0 0'}}>{err}</p>}
 <div style={{display:'flex',gap:10,marginTop:18}}>
 <button onClick={onCancel} style={{flex:1,padding:12,backgroundColor:C.gr,color:C.text2,border:'none',borderRadius:10,fontSize:14,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Annuler</button>
 <button onClick={submit} disabled={busy} style={{flex:1,padding:12,backgroundColor:C.g,color:'#fff',border:'none',borderRadius:10,fontSize:14,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>Enregistrer</button>
 </div>
 </div>
 </div>
 )
}

function EditFieldModal({title,placeholder,initialValue,multiline,type='text',onSave,onCancel}) {
 const [val,setVal]=useState(initialValue??'')
 return (
 <div style={{position:'fixed',inset:0,backgroundColor:'rgba(0,0,0,0.55)',zIndex:200,display:'flex',alignItems:'flex-end',justifyContent:'center'}}>
 <div style={{width:'100%',maxWidth:480,backgroundColor:C.white,borderRadius:'20px 20px 0 0',padding:'20px 20px calc(env(safe-area-inset-bottom) + 20px)'}}>
 <div style={{fontSize:16,fontWeight:700,color:C.text,marginBottom:14}}>{title}</div>
 {multiline ? (
 <textarea autoFocus value={val} onChange={e=>setVal(e.target.value)} placeholder={placeholder} rows={4}
 style={{width:'100%',padding:'10px 12px',fontSize:14,borderRadius:8,border:`1px solid ${C.grb}`,outline:'none',fontFamily:'inherit',resize:'none',boxSizing:'border-box'}}/>
 ) : (
 <input autoFocus type={type} value={val} onChange={e=>setVal(e.target.value)} placeholder={placeholder}
 style={{width:'100%',padding:'10px 12px',fontSize:14,borderRadius:8,border:`1px solid ${C.grb}`,outline:'none',boxSizing:'border-box'}}/>
 )}
 <div style={{display:'flex',gap:10,marginTop:18}}>
 <button onClick={onCancel} style={{flex:1,padding:12,backgroundColor:C.gr,color:C.text2,border:'none',borderRadius:10,fontSize:14,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Annuler</button>
 <button onClick={()=>onSave(val)} style={{flex:1,padding:12,backgroundColor:C.g,color:'#fff',border:'none',borderRadius:10,fontSize:14,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>Enregistrer</button>
 </div>
 </div>
 </div>
 )
}

function CyclesModal({config,members,payments,payouts,onClose}) {
 const sym=config.currency?.symbol||config.currency?.code||'F'
 const nbSlots=config.nbSlots||config.nbMembers||members.length||1
 const servedSet=new Set(payouts.map(p=>p.slotOrder!=null?Number(p.slotOrder):Number(p.cycle)))
 const nextFree=Array.from({length:nbSlots},(_,i)=>i+1).find(o=>!servedSet.has(o))
 const slots=Array.from({length:nbSlots},(_,i)=>{
 const order=i+1
 const member=members.find(m=>m.slots?m.slots.some(s=>s.order===order):m.order===order)
 const payout=payouts.find(p=>p.slotOrder!=null?Number(p.slotOrder)===order:p.cycle===order)
 const status=payout?'cloture':order===nextFree?'encours':'futur'
 return {order,member,payout,status}
 })
 return (
 <div style={{position:'fixed',inset:0,backgroundColor:'rgba(0,0,0,0.55)',zIndex:150,display:'flex',alignItems:'flex-end',justifyContent:'center'}}>
 <div style={{width:'100%',maxWidth:480,backgroundColor:C.bg,borderRadius:'20px 20px 0 0',maxHeight:'80vh',display:'flex',flexDirection:'column'}}>
 <div style={{backgroundColor:C.g,padding:'16px 16px 14px',borderRadius:'20px 20px 0 0',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
 <div>
 <div style={{color:'#fff',fontSize:16,fontWeight:700}}>Tableau des tours</div>
 <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginTop:2}}>{nbSlots} tours · {config.tontineName}</div>
 </div>
 <button onClick={onClose} style={{background:'rgba(255,255,255,0.16)',border:'none',borderRadius:8,width:30,height:30,display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer'}}><X size={16} color="#fff"/></button>
 </div>
 <div style={{overflowY:'auto',padding:'12px 14px',display:'flex',flexDirection:'column',gap:8,paddingBottom:30}}>
 {slots.map(({order,member,payout,status})=>{
 const statusLabel=status==='cloture'?'Versé':status==='encours'?'En cours':status==='passe'?'Passé':'À venir'
 const statusType=status==='cloture'?'ok':status==='encours'?'warn':status==='passe'?'bad':'info'
 return (
 <div key={order} style={{backgroundColor:C.white,borderRadius:12,border:`1px solid ${status==='encours'?C.g:C.grb}`,padding:12,borderLeftWidth:status==='encours'?3:1,borderLeftColor:status==='encours'?C.g:C.grb}}>
 <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
 <div style={{display:'flex',alignItems:'center',gap:10}}>
 <div style={{width:32,height:32,borderRadius:16,backgroundColor:status==='cloture'?C.gl:status==='encours'?C.g:C.gr,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
 <span style={{color:status==='encours'?'#fff':status==='cloture'?C.gd:C.text2,fontSize:13,fontWeight:700}}>#{order}</span>
 </div>
 <div>
 <div style={{fontSize:13,fontWeight:600,color:C.text}}>{member?member.name:'— Non attribué —'}</div>
 {member?.slots?.length>1&&<div style={{fontSize:10,color:C.text2,marginTop:1}}>Place {member.slots.find(s=>s.order===order)?.slotNum||1}/{member.slots.length}</div>}
 {payout&&<div style={{fontSize:11,color:C.g2,marginTop:1}}>Versé le {fmtDate(payout.date)} · {fmt(payout.amount,sym)}</div>}
 </div>
 </div>
 <Badge label={statusLabel} type={statusType}/>
 </div>
 </div>
 )
 })}
 </div>
 </div>
 </div>
 )
}

const SetupHeader = ({title,sub,step,onBack}) => (
 <div style={{backgroundColor:C.g,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px'}}>
 <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:6}}>
 {step>0&&<BackBtn onClick={onBack}/>}
 <div>
 <h2 style={{color:'#fff',fontSize:17,fontWeight:700,margin:0}}>{title}</h2>
 {sub&&<p style={{color:'rgba(255,255,255,0.8)',fontSize:11,margin:'2px 0 0'}}>{sub}</p>}
 </div>
 </div>
 </div>
)

/* ---------------------------- Sélection de tontine ---------------------------- */

export function TontineSelectScreen({tontines, onSelect, onNew, onExit}) {
 return (
 <div style={{height:'var(--app-h, 100dvh)',maxWidth:480,margin:'0 auto',backgroundColor:C.g,display:'flex',flexDirection:'column'}}>
 <div style={{padding:'calc(env(safe-area-inset-top) + 14px) 24px 18px',textAlign:'center'}}>
 {onExit && (
   <div style={{textAlign:'left',marginBottom:6}}>
     <BackBtn onClick={onExit}/>
   </div>
 )}
 <div style={{width:56,height:56,backgroundColor:'rgba(255,255,255,0.2)',borderRadius:16,display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 10px'}}>
 <img src={getAppLogo() || tontineLogoDefault} alt="Logo" onError={(e)=>{e.currentTarget.onerror=null;e.currentTarget.src=tontineLogoDefault}} style={{width:'70%',height:'70%',objectFit:'contain',borderRadius:8}}/>
 </div>
 <h1 style={{color:'#fff',fontSize:22,fontWeight:800,letterSpacing:0.5,margin:0}}>Likelemba</h1>
 <p style={{color:'rgba(255,255,255,0.75)',fontSize:12,marginTop:4}}>Sélectionnez votre tontine</p>
 </div>
 <div style={{flex:1,backgroundColor:C.bg,borderRadius:'24px 24px 0 0',padding:'20px 16px',overflowY:'auto'}}>
 <div style={{display:'flex',flexDirection:'column',gap:10,marginBottom:16}}>
 {tontines.map((t,i)=>(
 <button key={t.id} onClick={()=>onSelect(t.id)}
 style={{width:'100%',padding:'14px 16px',backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:14,cursor:'pointer',textAlign:'left',display:'flex',alignItems:'center',gap:12}}>
 <div style={{width:44,height:44,borderRadius:12,backgroundColor:[C.gl,C.bll,C.ambl,C.pur,C.rdl][i%5],display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
 <span style={{fontSize:18,fontWeight:800,color:[C.gd,C.bld,C.ambd,C.purd,'#791F1F'][i%5]}}>{t.tontineName?.[0]?.toUpperCase()||'T'}</span>
 </div>
 <div style={{flex:1}}>
 <div style={{fontSize:15,fontWeight:700,color:C.text}}>{t.tontineName}</div>
 <div style={{fontSize:11,color:C.text2,marginTop:2}}>Utilisateur : {t.username} · Créée le {fmtDate(t.createdAt)}</div>
 </div>
 <ChevronRight size={18} color={C.g}/>
 </button>
 ))}
 </div>
 <button onClick={onNew} style={{width:'100%',padding:14,backgroundColor:C.g,color:'#fff',border:'none',borderRadius:14,fontSize:15,fontWeight:700,cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',gap:8}}>
 <Plus size={18}/> Créer une nouvelle tontine
 </button>
 <p style={{textAlign:'center',fontSize:11,color:C.text2,marginTop:16}}>Powered by IZIsoft</p>
 </div>
 </div>
 )
}

/* ---------------------------- Setup (création) ---------------------------- */

export function SetupScreen({onDone, existingUsernames=[], onBack=null}) {
 const [step,setStep]=useState(0)
 const [form,setForm]=useState({tontineName:'',adminName:'',phone:'',cotisation:'',frequencyUnit:'mois',frequencyCount:1,cotisationDates:[],cotisationDays:[],currency:null,nbSlots:'',username:'',pin:'',pinConfirm:'',securityQuestion:'',securityAnswer:''})
 const [currSearch,setCurrSearch]=useState('')
 const [pinError,setPinError]=useState('')
 const filteredCurr=CURRENCIES.filter(c=>c.name.toLowerCase().includes(currSearch.toLowerCase())||c.code.toLowerCase().includes(currSearch.toLowerCase()))
 const back=()=>setStep(s=>s-1)
 const next=()=>{
 if(step===1){
 if(!form.tontineName.trim()) return alert('Nom de la tontine obligatoire.')
 if(!form.adminName.trim()) return alert('Votre nom est obligatoire.')
 if(!form.cotisation||isNaN(Number(form.cotisation))) return alert('Montant de cotisation invalide.')
 if(FREQUENCY_UNITS[form.frequencyUnit]?.needsCount){
 const {mode,effectiveCount}=resolveInputMode(form.frequencyUnit,form.frequencyCount)
 const vals=mode==='dates'?form.cotisationDates:form.cotisationDays
 if(vals.filter(Boolean).length<effectiveCount) return alert("Renseignez toutes les valeurs demandées, dans l'ordre.")
 }
 }
 if(step===2&&!form.currency) return alert('Veuillez choisir une devise.')
 if(step===3){
 if(!form.username.trim()) return alert("Nom d'utilisateur obligatoire.")
 if(form.pin.length!==4) return alert('Le PIN doit contenir 4 chiffres.')
 if(form.pin!==form.pinConfirm){setPinError('Les PINs ne correspondent pas.');return}
 if(!form.securityQuestion){setPinError('Choisissez une question de sécurité.');return}
 if(normAnswer(form.securityAnswer).length<3){setPinError('La réponse doit contenir au moins 3 caractères.');return}
 handleCreate();return
 }
 setStep(s=>s+1)
 }
 const handleCreate=async()=>{
 const ansHash=await hashAnswer(form.securityAnswer)
 const config={tontineName:form.tontineName,adminName:form.adminName,phone:form.phone,cotisation:Number(form.cotisation),frequency:buildFrequencyLabel(form.frequencyUnit,form.frequencyCount),frequencyUnit:form.frequencyUnit,frequencyCount:form.frequencyCount,cotisationDates:form.cotisationDates,cotisationDays:form.cotisationDays,currency:form.currency,username:form.username.trim().toLowerCase(),pin:form.pin,securityQuestion:form.securityQuestion,securityAnswerHash:ansHash,createdAt:nowISO(),currentCycle:1,nbSlots:Number(form.nbSlots)||0,nbMembers:Number(form.nbSlots)||0,penaltyRate:0}
 onDone(config)
 }
 const inp={backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:8,padding:'10px 12px',fontSize:14,width:'100%',color:C.text,outline:'none',marginTop:4,boxSizing:'border-box',maxWidth:'100%'}
 const lbl={fontSize:12,color:C.text2,fontWeight:600}
 const btn={backgroundColor:C.g,color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:15,fontWeight:700,cursor:'pointer',marginTop:8,width:'100%'}

 if(step===0) return (
 <div style={{height:'var(--app-h, 100dvh)',maxWidth:480,margin:'0 auto',backgroundColor:C.bg,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:'24px'}}>
 <div style={{width:96,height:96,borderRadius:26,backgroundColor:C.white,border:`1px solid ${C.grb}`,boxShadow:'0 8px 24px rgba(8,80,65,0.14)',display:'flex',alignItems:'center',justifyContent:'center'}}>
 <img src={getAppLogo() || tontineLogoDefault} alt="Logo" style={{width:'70%',height:'70%',objectFit:'contain',borderRadius:12}}/>
 </div>
 <h1 style={{color:C.gd,fontSize:34,fontWeight:800,margin:'22px 0 0',letterSpacing:-0.5}}>Likelemba</h1>
 <p style={{color:C.text2,fontSize:15,margin:'6px 0 0'}}>Gestion de tontine</p>
 <button onClick={()=>setStep(1)} style={{backgroundColor:C.g,color:'#fff',border:'none',borderRadius:14,padding:'15px 40px',marginTop:44,fontSize:16,fontWeight:800,cursor:'pointer',minWidth:240}}>Créer ma tontine</button>
 {onBack&&<button onClick={onBack} style={{background:'none',border:'none',color:C.gd,fontSize:14,fontWeight:600,cursor:'pointer',marginTop:14,padding:8}}>Retour à mes tontines</button>}
 </div>
 )
 if(step===1) return (
 <div style={{height:'var(--app-h, 100dvh)',maxWidth:480,margin:'0 auto',display:'flex',flexDirection:'column',backgroundColor:C.bg}}>
 <SetupHeader title="Nouvelle tontine" sub="Étape 1 / 3 — Informations" step={step} onBack={back}/>
 <div style={{flex:1,overflowY:'auto',padding:16,display:'flex',flexDirection:'column',gap:12}}>
 {[
 {label:'Nom de la tontine *', key:'tontineName',placeholder:'Ex: Tontine Espoir 2026'},
 {label:'Votre nom (administrateur) *', key:'adminName', placeholder:'Ex: Mamadou Koné'},
 {label:'Votre téléphone', key:'phone', placeholder:'+243 8XX XXX XXX'},
 {label:'Montant de cotisation *', key:'cotisation', placeholder:'Ex: 65000',type:'number'},
 ].map(f=>(
 <div key={f.key}>
 <label style={lbl}>{f.label}</label>
 <input style={inp} type={f.type||'text'} placeholder={f.placeholder} value={form[f.key]} onChange={e=>setForm(p=>({...p,[f.key]:e.target.value}))}/>
 </div>
 ))}
 <div style={{backgroundColor:C.gl,border:'1px solid #5DCAA5',borderRadius:8,padding:'10px 12px',display:'flex',gap:8,alignItems:'flex-start'}}>
 <CalendarClock size={15} color={C.gd} style={{marginTop:1,flexShrink:0}}/>
 <div>
   <div style={{fontSize:12,color:C.gd,fontWeight:600}}>Nombre de tours</div>
   <div style={{fontSize:12,color:C.g2,marginTop:2}}>Défini automatiquement selon les places attribuées aux membres.</div>
 </div>
 </div>
 <div>
 <label style={lbl}>Unité de cotisation</label>
 <div style={{display:'flex',gap:8,marginTop:6}}>
 {Object.values(FREQUENCY_UNITS).map(u=>(
 <button key={u.key} onClick={()=>setForm(p=>({...p,frequencyUnit:u.key,frequencyCount:1,cotisationDates:[],cotisationDays:[]}))}
 style={{flex:1,padding:'8px 0',borderRadius:8,border:`2px solid ${form.frequencyUnit===u.key?C.g:C.grb}`,backgroundColor:form.frequencyUnit===u.key?C.gl:C.white,color:form.frequencyUnit===u.key?C.gd:C.text2,fontSize:13,fontWeight:700,cursor:'pointer'}}>{u.label}</button>
 ))}
 </div>
 </div>
 {FREQUENCY_UNITS[form.frequencyUnit]?.needsCount && (()=>{
 const unitDef=FREQUENCY_UNITS[form.frequencyUnit]
 const {mode,effectiveCount}=resolveInputMode(form.frequencyUnit,form.frequencyCount)
 return (
 <>
 <div>
 <label style={lbl}>Nombre de fois par {form.frequencyUnit} <span style={{color:C.text2,fontWeight:400}}>(max {unitDef.maxCount})</span></label>
 <input style={inp} type="number" min="1" max={unitDef.maxCount} placeholder="Ex: 2" value={form.frequencyCount}
 onChange={e=>{
 const n=clampFrequencyCount(form.frequencyUnit,e.target.value)
 setForm(p=>({...p,frequencyCount:n,cotisationDates:[],cotisationDays:[]}))
 }}/>
 {form.frequencyUnit==='mois' && form.frequencyCount>0 && form.frequencyCount%4===0 && (
 <div style={{marginTop:6,backgroundColor:C.pur,borderRadius:6,padding:'6px 10px',fontSize:11,color:C.purd}}>
 {form.frequencyCount}x/mois équivaut à {effectiveCount>1?`${effectiveCount} jours`:'1 jour'} fixe{effectiveCount>1?'s':''} par semaine — choisissez {effectiveCount>1?'les jours':'le jour'} ci-dessous.
 </div>
 )}
 </div>
 {mode==='dates' && (
 <div>
 <label style={lbl}>Date{effectiveCount>1?'s':''} exacte{effectiveCount>1?'s':''} (jour du mois, max {MAX_MOIS_DAY})</label>
 <div style={{display:'flex',gap:8,marginTop:4,flexWrap:'wrap'}}>
 {Array.from({length:effectiveCount},(_,i)=>i).map(i=>{
 const prevVal=i>0?form.cotisationDates[i-1]:null
 const disabled=i>0 && !prevVal
 const options=Array.from({length:MAX_MOIS_DAY},(_,d)=>d+1).filter(d=>!prevVal||d>prevVal)
 return (
 <SheetSelect key={i} disabled={disabled} inp={{...inp,cursor:disabled?'not-allowed':'pointer',flex:'1 1 90px',opacity:disabled?0.5:1}} title={`Date ${i+1}`} placeholder={`Date ${i+1}`} value={form.cotisationDates[i]||''} onChange={v0=>{const v=Number(v0);setForm(p=>{ const arr=[...p.cotisationDates]; arr[i]=v; for(let j=i+1;j<arr.length;j++) arr[j]=''; return {...p,cotisationDates:arr} })}} options={options.map(d=>({value:d,label:String(d)}))}/>
 )
 })}
 </div>
 </div>
 )}
 {mode==='days' && (
 <div>
 <label style={lbl}>Jour{effectiveCount>1?'s':''} exact{effectiveCount>1?'s':''} de la semaine</label>
 <div style={{display:'flex',gap:8,marginTop:4,flexWrap:'wrap'}}>
 {Array.from({length:effectiveCount},(_,i)=>i).map(i=>{
 const prevVal=i>0?form.cotisationDays[i-1]:null
 const prevIdx=prevVal?WEEKDAYS.indexOf(prevVal):-1
 const disabled=i>0 && !prevVal
 const options=WEEKDAYS.filter((_,idx)=>idx>prevIdx)
 return (
 <SheetSelect key={i} disabled={disabled} inp={{...inp,cursor:disabled?'not-allowed':'pointer',flex:'1 1 140px',opacity:disabled?0.5:1}} title={`Jour ${i+1}`} placeholder={`Jour ${i+1}`} value={form.cotisationDays[i]||''} onChange={v=>{setForm(p=>{ const arr=[...p.cotisationDays]; arr[i]=v; for(let j=i+1;j<arr.length;j++) arr[j]=''; return {...p,cotisationDays:arr} })}} options={options.map(d=>({value:d,label:String(d)}))}/>
 )
 })}
 </div>
 </div>
 )}
 </>
 )
 })()}
 <button onClick={next} style={btn}>Suivant — Choisir la devise</button>
 </div>
 </div>
 )
 if(step===2) return (
 <div style={{height:'var(--app-h, 100dvh)',maxWidth:480,margin:'0 auto',display:'flex',flexDirection:'column',backgroundColor:C.bg}}>
 <SetupHeader title="Devise" sub="Étape 2 / 3 — Sélectionnez votre devise" step={step} onBack={back}/>
 <div style={{padding:'12px 16px 8px'}}>
 <input style={inp} placeholder="Rechercher..." value={currSearch} onChange={e=>setCurrSearch(e.target.value)}/>
 </div>
 <div style={{flex:1,overflowY:'auto',padding:'0 16px',display:'flex',flexDirection:'column',gap:6}}>
 {filteredCurr.map(item=>(
 <div key={item.code} onClick={()=>setForm(p=>({...p,currency:item}))}
 style={{display:'flex',justifyContent:'space-between',alignItems:'center',backgroundColor:form.currency?.code===item.code?C.gl:C.white,border:`1px solid ${form.currency?.code===item.code?C.g:C.grb}`,borderRadius:10,padding:12,cursor:'pointer'}}>
 <div>
 <div style={{fontSize:14,fontWeight:700,color:C.text}}>{item.code} — {item.symbol}</div>
 <div style={{fontSize:12,color:C.text2,marginTop:2}}>{item.name}</div>
 </div>
 {form.currency?.code===item.code&&<Check size={20} color={C.g}/>}
 </div>
 ))}
 </div>
 <div style={{padding:16}}>
 <button onClick={next} style={{...btn,marginTop:0}}>Suivant — Identifiants</button>
 </div>
 </div>
 )
 if(step===3) return (
 <div style={{height:'var(--app-h, 100dvh)',maxWidth:480,margin:'0 auto',display:'flex',flexDirection:'column',backgroundColor:C.bg}}>
 <SetupHeader title="Identifiants de connexion" sub="Étape 3 / 3 — Sécurisez l'accès" step={step} onBack={back}/>
 <div style={{flex:1,overflowY:'auto',padding:16,display:'flex',flexDirection:'column',gap:12}}>
 <p style={{fontSize:14,color:C.text2,margin:0}}>Ces identifiants protègent l'accès à votre tontine</p>
 {[
 {label:"Nom d'utilisateur *", key:'username', type:'text', placeholder:'Ex: admin', pw:false},
 {label:'Code PIN (4 chiffres) *',key:'pin', type:'password',placeholder:'••••', pw:true },
 {label:'Confirmer le PIN *', key:'pinConfirm', type:'password',placeholder:'••••', pw:true },
 ].map(f=>(
 <div key={f.key}>
 <label style={lbl}>{f.label}</label>
 <input style={inp} type={f.type} inputMode={f.pw?'numeric':undefined} maxLength={f.pw?4:undefined} placeholder={f.placeholder}
 value={form[f.key]} onChange={e=>{setForm(p=>({...p,[f.key]:e.target.value}));setPinError('')}}/>
 </div>
 ))}
 <div>
 <label style={lbl}>Question de sécurité *</label>
 <SheetSelect inp={{...inp,cursor:'pointer'}} title="Question de sécurité" placeholder="— Choisir une question —" value={form.securityQuestion} onChange={v=>{setForm(p=>({...p,securityQuestion:v}));setPinError('')}} options={SECURITY_QUESTIONS.map(q=>({value:q,label:q}))}/>
 </div>
 <div>
 <label style={lbl}>Réponse *</label>
 <input style={inp} type="text" placeholder="Votre réponse secrète" value={form.securityAnswer} onChange={e=>{setForm(p=>({...p,securityAnswer:e.target.value}));setPinError('')}}/>
 </div>
 {pinError&&<p style={{color:C.rd,fontSize:12,margin:0}}>{pinError}</p>}
 <div style={{backgroundColor:C.ambl,border:`1px solid #FAC775`,borderRadius:8,padding:10,display:'flex',gap:8}}>
   <TriangleAlert size={15} color={C.ambd} style={{marginTop:1,flexShrink:0}}/>
   <p style={{fontSize:12,color:C.ambd,margin:0}}>Notez bien vos identifiants et la réponse secrète : en cas d'oubli du PIN, la question de sécurité permet de le réinitialiser.</p>
 </div>
 <button onClick={next} style={btn}>Créer ma tontine</button>
 </div>
 </div>
 )
 return null
}

const SECURITY_QUESTIONS=["Quel est le nom de votre école primaire ?","Quel est le prénom de votre meilleur ami d'enfance ?","Dans quelle ville êtes-vous né(e) ?","Quel était le nom de votre premier animal ?","Quel est votre plat préféré ?","Quel est le nom de votre mère avant son mariage ?"]
const normAnswer=(t)=>String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'')
const hashAnswer=async(t)=>{const n=normAnswer(t);try{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('likelemba:'+n));return Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('')}catch{return 'plain:'+n}}

/* ---------------------------- Verrouillage ---------------------------- */

function RecoveryPanel({config,onResetPin}) {
 const [code,setCode]=useState('')
 const [resp,setResp]=useState('')
 const [ok,setOk]=useState(false)
 const [pin1,setPin1]=useState('')
 const [pin2,setPin2]=useState('')
 const [err,setErr]=useState('')
 const [copied,setCopied]=useState(false)
 if(!recoveryAvailable()) return null
 const box={width:'100%',backgroundColor:'rgba(255,255,255,0.12)',border:'1px solid rgba(255,255,255,0.3)',borderRadius:8,padding:'10px 12px',fontSize:13,color:'#fff',outline:'none',boxSizing:'border-box'}
 const wbtn={width:'100%',marginTop:10,padding:12,backgroundColor:'transparent',color:'#fff',border:'1px solid rgba(255,255,255,0.5)',borderRadius:12,fontSize:13,fontWeight:700,cursor:'pointer'}
 if(!code) return <button onClick={()=>setCode(newChallenge()+'-'+recoveryRef(config))} style={{...wbtn,maxWidth:300,marginTop:14}}>Récupération par le support Likelemba</button>
 return (
 <div style={{width:'100%',maxWidth:300,marginTop:14,backgroundColor:'rgba(255,255,255,0.08)',borderRadius:12,padding:14,boxSizing:'border-box'}}>
 {!ok?(<>
 <div style={{color:'rgba(255,255,255,0.75)',fontSize:12,marginBottom:6}}>Envoyez ce code au support Likelemba :</div>
 <div style={{color:'#fff',fontFamily:'monospace',fontSize:15,fontWeight:700,wordBreak:'break-all',marginBottom:8}}>{code}</div>
 <button onClick={async()=>{try{await navigator.clipboard.writeText(code);setCopied(true)}catch{}}} style={{...wbtn,marginTop:0,padding:8}}>{copied?'Copié':'Copier le code'}</button>
 <div style={{color:'rgba(255,255,255,0.75)',fontSize:12,margin:'14px 0 6px'}}>Collez ici le code de réponse reçu :</div>
 <input value={resp} onChange={e=>{setResp(e.target.value);setErr('')}} placeholder="Code de réponse" style={box}/>
 <button onClick={async()=>{try{setResp(await navigator.clipboard.readText());setErr('')}catch{setErr('Collez le code manuellement (appui long dans le champ).')}}} style={{...wbtn,marginTop:8,padding:8}}>Coller</button>
 {err&&<p style={{color:'#FFB4B4',fontSize:12,margin:'8px 0 0'}}>{err}</p>}
 <button onClick={async()=>{if(await verifyRecovery(code,resp)){setOk(true);setErr('')}else setErr('Code de réponse incorrect.')}} style={{...wbtn,backgroundColor:'#fff',color:C.gd,border:'none'}}>Vérifier</button>
 </>):(<>
 <div style={{color:'rgba(255,255,255,0.85)',fontSize:13,marginBottom:10}}>Code accepté. Choisissez un nouveau PIN.</div>
 <input type="password" inputMode="numeric" maxLength={4} value={pin1} onChange={e=>{setPin1(e.target.value);setErr('')}} placeholder="Nouveau PIN (4 chiffres)" style={{...box,marginBottom:10}}/>
 <input type="password" inputMode="numeric" maxLength={4} value={pin2} onChange={e=>{setPin2(e.target.value);setErr('')}} placeholder="Confirmer le PIN" style={box}/>
 {err&&<p style={{color:'#FFB4B4',fontSize:12,margin:'8px 0 0'}}>{err}</p>}
 <button onClick={()=>{
 if(!/^\d{4}$/.test(pin1)) return setErr('Le PIN doit contenir 4 chiffres.')
 if(pin1!==pin2) return setErr('Les PIN ne correspondent pas.')
 onResetPin(pin1)
 }} style={{...wbtn,backgroundColor:'#fff',color:C.gd,border:'none'}}>Enregistrer le nouveau PIN</button>
 </>)}
 </div>
 )
}

export function LockScreen({config,onUnlock,onForgotPin,onResetPin}) {
 const [username,setUsername]=useState('')
 const [pin,setPin]=useState('')
 const [err,setErr]=useState('')
 const [forgot,setForgot]=useState(false)
 const [confirmName,setConfirmName]=useState('')
 const [showWipe,setShowWipe]=useState(false)
 const [ans,setAns]=useState('')
 const [answerOk,setAnswerOk]=useState(false)
 const [newPin,setNewPin]=useState('')
 const [newPin2,setNewPin2]=useState('')
 const [fErr,setFErr]=useState('')
 const [tries,setTries]=useState(0)
 const press=d=>{
 const np=pin+d; setPin(np); setErr('')
 if(np.length===4){
 if(username.trim().toLowerCase()!==config.username.trim().toLowerCase()){setErr("Nom d'utilisateur incorrect");setPin('');return}
 if(np!==config.pin){setErr('PIN incorrect');setPin('')}
 else onUnlock()
 }
 }
 const del=()=>setPin(p=>p.slice(0,-1))

 if(forgot&&config.securityQuestion&&!showWipe) return (
 <div style={{position:'fixed',inset:0,height:'var(--app-h, 100dvh)',maxWidth:480,margin:'0 auto',backgroundColor:C.gd,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:24,overflowY:'auto',boxSizing:'border-box'}}>
 <IconCircle icon={ShieldCheck} bg="rgba(255,255,255,0.15)" fg="#fff" size={64} iconSize={30}/>
 <h1 style={{color:'#fff',fontSize:19,fontWeight:800,marginTop:16,textAlign:'center'}}>Réinitialiser le PIN</h1>
 <div style={{width:'100%',maxWidth:300,marginTop:18}}>
 {!answerOk?(<>
 <p style={{color:'rgba(255,255,255,0.85)',fontSize:14,lineHeight:'20px',margin:'0 0 10px',textAlign:'center'}}>{config.securityQuestion}</p>
 <input value={ans} onChange={e=>{setAns(e.target.value);setFErr('')}} placeholder="Votre réponse" style={{width:'100%',backgroundColor:'rgba(255,255,255,0.12)',border:'1px solid rgba(255,255,255,0.3)',borderRadius:8,padding:'10px 12px',fontSize:14,color:'#fff',outline:'none',boxSizing:'border-box'}}/>
 {fErr&&<p style={{color:'#FFB4B4',fontSize:12,margin:'8px 0 0',textAlign:'center'}}>{fErr}</p>}
 <button onClick={async()=>{const h=await hashAnswer(ans);if(h===config.securityAnswerHash){setAnswerOk(true);setFErr('')}else{const t=tries+1;setTries(t);if(t>=3)setShowWipe(true);else setFErr('Réponse incorrecte. '+(3-t)+' essai(s) restant(s).')}}} style={{width:'100%',marginTop:14,padding:13,backgroundColor:'#fff',color:C.gd,border:'none',borderRadius:12,fontSize:14,fontWeight:800,cursor:'pointer'}}>Vérifier</button>
 </>):(<>
 <p style={{color:'rgba(255,255,255,0.85)',fontSize:14,margin:'0 0 10px',textAlign:'center'}}>Réponse correcte. Choisissez un nouveau PIN.</p>
 <input type="password" inputMode="numeric" maxLength={4} value={newPin} onChange={e=>{setNewPin(e.target.value);setFErr('')}} placeholder="Nouveau PIN (4 chiffres)" style={{width:'100%',backgroundColor:'rgba(255,255,255,0.12)',border:'1px solid rgba(255,255,255,0.3)',borderRadius:8,padding:'10px 12px',fontSize:14,color:'#fff',outline:'none',boxSizing:'border-box',marginBottom:10}}/>
 <input type="password" inputMode="numeric" maxLength={4} value={newPin2} onChange={e=>{setNewPin2(e.target.value);setFErr('')}} placeholder="Confirmer le PIN" style={{width:'100%',backgroundColor:'rgba(255,255,255,0.12)',border:'1px solid rgba(255,255,255,0.3)',borderRadius:8,padding:'10px 12px',fontSize:14,color:'#fff',outline:'none',boxSizing:'border-box'}}/>
 {fErr&&<p style={{color:'#FFB4B4',fontSize:12,margin:'8px 0 0',textAlign:'center'}}>{fErr}</p>}
 <button onClick={()=>{
 if(!/^\d{4}$/.test(newPin)) return setFErr('Le PIN doit contenir 4 chiffres.')
 if(newPin!==newPin2) return setFErr('Les PIN ne correspondent pas.')
 onResetPin?.(newPin)
 setForgot(false);setAnswerOk(false);setAns('');setNewPin('');setNewPin2('');setFErr('');setPin('');setErr('PIN modifié. Connectez-vous.')
 }} style={{width:'100%',marginTop:14,padding:13,backgroundColor:'#fff',color:C.gd,border:'none',borderRadius:12,fontSize:14,fontWeight:800,cursor:'pointer'}}>Enregistrer le nouveau PIN</button>
 </>)}
 </div>
 <button onClick={()=>setShowWipe(true)} style={{background:'none',border:'none',color:'rgba(255,255,255,0.6)',fontSize:12,cursor:'pointer',padding:10,marginTop:10,textDecoration:'underline'}}>Je ne connais pas la réponse</button>
 <button onClick={()=>{setForgot(false);setAnswerOk(false);setAns('');setFErr('');setTries(0)}} style={{background:'none',border:'none',color:'rgba(255,255,255,0.75)',fontSize:13,cursor:'pointer',padding:6}}>Annuler, retour à la connexion</button>
 </div>
 )
 if(forgot&&(showWipe||!config.securityQuestion)) return (
 <div style={{position:'fixed',inset:0,height:'var(--app-h, 100dvh)',maxWidth:480,margin:'0 auto',backgroundColor:C.gd,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:24,overflowY:'auto',boxSizing:'border-box'}}>
 <IconCircle icon={ShieldCheck} bg="rgba(255,255,255,0.15)" fg="#fff" size={64} iconSize={30}/>
 <h1 style={{color:'#fff',fontSize:19,fontWeight:800,marginTop:16,textAlign:'center'}}>Accès protégé</h1>
 <p style={{color:'rgba(255,255,255,0.8)',fontSize:14,textAlign:'center',marginTop:10,lineHeight:'20px',maxWidth:320}}>
 {config.securityQuestion?'La réponse à la question de sécurité est inconnue ou incorrecte. ':''}Le PIN de <strong>{config.tontineName}</strong> ne peut pas être réinitialisé ici. Contactez l'administrateur de la tontine.
 </p>
 {(config.adminName||config.phone)&&(
 <div style={{width:'100%',maxWidth:300,marginTop:18,backgroundColor:'rgba(255,255,255,0.12)',borderRadius:12,padding:14,display:'flex',flexDirection:'column',gap:6}}>
 {config.adminName&&<div style={{color:'#fff',fontSize:14}}>Administrateur : <strong>{config.adminName}</strong></div>}
 {config.phone&&<div style={{color:'#fff',fontSize:14}}>Téléphone : <a href={'tel:'+config.phone} style={{color:'#fff',fontWeight:700}}>{config.phone}</a></div>}
 </div>
 )}
 <RecoveryPanel config={config} onResetPin={(np)=>{onResetPin?.(np);setForgot(false);setShowWipe(false);setAnswerOk(false);setAns('');setTries(0);setFErr('');setPin('');setErr('PIN modifié. Connectez-vous.')}}/>
 <button onClick={()=>{setForgot(false);setShowWipe(false);setAnswerOk(false);setAns('');setTries(0);setFErr('')}} style={{width:'100%',maxWidth:300,marginTop:20,padding:13,backgroundColor:'#fff',color:C.gd,border:'none',borderRadius:12,fontSize:14,fontWeight:800,cursor:'pointer'}}>
 Retour à la connexion
 </button>
 </div>
 )
 if(forgot) return (
 <div style={{position:'fixed',inset:0,height:'var(--app-h, 100dvh)',maxWidth:480,margin:'0 auto',backgroundColor:C.gd,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:24,overflowY:'auto',boxSizing:'border-box'}}>
   <IconCircle icon={TriangleAlert} bg="rgba(255,255,255,0.15)" fg="#fff" size={64} iconSize={30}/>
   <h1 style={{color:'#fff',fontSize:19,fontWeight:800,marginTop:16,textAlign:'center'}}>PIN oublié</h1>
   <p style={{color:'rgba(255,255,255,0.75)',fontSize:13,textAlign:'center',marginTop:10,lineHeight:'19px',maxWidth:320}}>
     Cette tontine n'est stockée que sur cet appareil, hors ligne. Il n'existe aucun moyen de récupérer le PIN à distance.
     La seule option est de réinitialiser <strong>{config.tontineName}</strong> : membres, paiements et historique seront <strong>définitivement supprimés</strong>.
   </p>
   <div style={{width:'100%',maxWidth:300,marginTop:20}}>
     <label style={{fontSize:12,color:'rgba(255,255,255,0.7)',fontWeight:600}}>Tapez « {config.tontineName} » pour confirmer</label>
     <input value={confirmName} onChange={e=>setConfirmName(e.target.value)}
       style={{width:'100%',backgroundColor:'rgba(255,255,255,0.12)',border:'1px solid rgba(255,255,255,0.3)',borderRadius:8,padding:'10px 12px',fontSize:14,color:'#fff',outline:'none',marginTop:6,boxSizing:'border-box'}}/>
   </div>
   <button
     disabled={confirmName.trim()!==config.tontineName.trim()}
     onClick={()=>onForgotPin?.()}
     style={{width:'100%',maxWidth:300,marginTop:14,padding:13,backgroundColor:confirmName.trim()===config.tontineName.trim()?C.rd:'rgba(255,255,255,0.12)',color:'#fff',border:'none',borderRadius:12,fontSize:14,fontWeight:700,cursor:confirmName.trim()===config.tontineName.trim()?'pointer':'default'}}>
     Réinitialiser définitivement
   </button>
   <button onClick={()=>{setForgot(false);setConfirmName('');setShowWipe(false)}} style={{background:'none',border:'none',color:'rgba(255,255,255,0.75)',fontSize:13,cursor:'pointer',padding:10,marginTop:6}}>
     Annuler, retour à la connexion
   </button>
 </div>
 )

 return (
 <div style={{position:'fixed',inset:0,height:'var(--app-h, 100dvh)',maxWidth:480,margin:'0 auto',backgroundColor:C.g,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:'calc(env(safe-area-inset-top) + 20px) 24px calc(env(safe-area-inset-bottom) + 20px)',overflowY:'auto',boxSizing:'border-box'}}>
 <div style={{width:64,height:64,backgroundColor:'rgba(255,255,255,0.2)',borderRadius:16,display:'flex',alignItems:'center',justifyContent:'center',marginBottom:12,flexShrink:0}}>
   <Lock size={30} color="#fff"/>
 </div>
 <h1 style={{color:'#fff',fontSize:24,fontWeight:800,letterSpacing:1,margin:0}}>Likelemba</h1>
 <p style={{color:'rgba(255,255,255,0.75)',fontSize:13,marginBottom:24}}>{config.tontineName}</p>
 <input type="text" placeholder="Nom d'utilisateur" value={username} onChange={e=>{setUsername(e.target.value);setErr('')}}
 style={{width:'100%',maxWidth:280,backgroundColor:'rgba(255,255,255,0.15)',border:'1px solid rgba(255,255,255,0.3)',borderRadius:8,padding:'10px 14px',fontSize:14,color:'#fff',outline:'none',marginBottom:20,textAlign:'center'}}/>
 <div style={{display:'flex',gap:14,marginBottom:8}}>
 {[0,1,2,3].map(i=><div key={i} style={{width:16,height:16,borderRadius:8,border:'2px solid rgba(255,255,255,0.6)',backgroundColor:pin.length>i?'#fff':'transparent'}}/>)}
 </div>
 {err?<p style={{color:'#FFB4B4',fontSize:13,marginBottom:8}}>{err}</p>:<div style={{height:21}}/>}
 <div style={{display:'flex',flexDirection:'column',gap:'min(12px,1.4vh)',marginTop:8}}>
 {PAD_KEYS.map((row,ri)=>(
 <div key={ri} style={{display:'flex',gap:'min(16px,2.2vw)'}}>
 {row.map((k,ki)=>(
 <button key={ki} onClick={()=>k==='del'?del():k&&press(k)} disabled={!k}
 style={{width:'min(72px,9vh)',height:'min(72px,9vh)',borderRadius:'50%',backgroundColor:k?'rgba(255,255,255,0.15)':'transparent',border:'none',color:'#fff',fontSize:22,fontWeight:600,cursor:k?'pointer':'default',opacity:k?1:0,display:'flex',alignItems:'center',justifyContent:'center'}}>
   {k==='del' ? <X size={22}/> : k}
 </button>
 ))}
 </div>
 ))}
 </div>
 <button onClick={()=>setForgot(true)} style={{background:'none',border:'none',color:'rgba(255,255,255,0.75)',fontSize:13,fontWeight:600,cursor:'pointer',padding:12,marginTop:8,textDecoration:'underline'}}>
   PIN oublié ?
 </button>
 </div>
 )
}

const payBase=(p)=>Number(p.baseAmount!=null?p.baseAmount:p.amount)||0
const slotPaidAmount=(payments,order,cycle)=>payments.filter(p=>p.type==='cotisation'&&p.slotOrder===order&&p.cycle===cycle).reduce((t,p)=>t+payBase(p),0)
const isSlotComplete=(payments,order,cycle,cot)=>{const need=Number(cot||0);const got=slotPaidAmount(payments,order,cycle);return need>0?got>=need:got>0}
const slotRemaining=(payments,order,cycle,cot)=>Math.max(0,Number(cot||0)-slotPaidAmount(payments,order,cycle))
const completeSlots=(payments,cycle,cot)=>{const out=new Set();const orders=new Set(payments.filter(p=>p.type==='cotisation'&&p.cycle===cycle).map(p=>p.slotOrder));orders.forEach(o=>{if(isSlotComplete(payments,o,cycle,cot)) out.add(o)});return out}
const slotCompletePay=(payments,order,cycle,cot)=>{
 if(!isSlotComplete(payments,order,cycle,cot)) return undefined
 const list=payments.filter(p=>p.type==='cotisation'&&p.slotOrder===order&&p.cycle===cycle)
 return [...list].sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))).pop()
}

const effCycleOf=(config)=>{
 const cur=config.currentCycle||1
 if(!config.startDate||tontineNotStarted(config)) return cur
 const nb=Math.max(Number(config.nbSlots||config.nbMembers||0),cur)
 const end=new Date(); end.setHours(23,59,59,999)
 let n=0
 for(let c=1;c<=nb;c++){ const d=getCycleDueDate(config,c); if(!d||d>end) break; n=c }
 return Math.max(cur,n)
}
const tontineNotStarted=(config)=>!!config?.startDate&&config.startDate>new Date().toLocaleDateString('en-CA')

const memberCredibility=(m,config,payments,currentCycle)=>{
 const orders=m.slots?m.slots.map(x=>x.order):[m.order].filter(Boolean)
 const today=new Date(); today.setHours(0,0,0,0)
 let onTime=0,late=0,missed=0,lateDays=0
 orders.forEach(o=>{
 for(let c=1;c<=currentCycle;c++){
 const due=getCycleDueDate(config,c)
 if(!due) continue
 const special=payments.some(p=>p.type==='cotisation'&&p.slotOrder===o&&p.cycle===c&&(p.lateJoin||p.mode==='Rattrapage'||String(p.id).startsWith('ext_')))
 if(special) continue
 const pay=slotCompletePay(payments,o,c,config.cotisation)
 const dueStr=due.toLocaleDateString('en-CA')
 if(pay){
 if(!pay.date||pay.date<=dueStr) onTime++
 else { late++; lateDays+=Math.max(1,Math.round((new Date(pay.date)-due)/86400000)) }
 } else if(due<today) missed++
 }
 })
 const total=onTime+late+missed
 const score=total>=3?Math.round(onTime/total*100):null
 return {onTime,late,missed,total,score,lateDays}
}

/* ---------------------------- Accueil ---------------------------- */

export function HomeScreen({config,members,payments,payouts,cycles,forcedAdvances=[],nav,inbox=null}) {
 const sym=config.currency?.symbol||config.currency?.code||'F'
 const currentCycle=config.currentCycle||1
 const nbSlots=config.nbSlots||config.nbMembers||members.length||1
 const [showCycles,setShowCycles]=useState(false)

 const cyclePayments=payments.filter(p=>p.cycle===currentCycle&&p.type==='cotisation')
 const totalCollected=cyclePayments.reduce((s,p)=>s+(p.amount||0),0)
 const paidSlotOrders=completeSlots(payments,currentCycle,config.cotisation)
 const closedSlots=new Set(payouts.map(p=>p.slotOrder||p.cycle))
 const activeSlots=Array.from({length:nbSlots},(_,i)=>i+1).filter(o=>!closedSlots.has(o))
 const unpaidSlots=tontineNotStarted(config)?[]:activeSlots.filter(o=>!paidSlotOrders.has(o))
 const unpaidMemberIds=[...new Set(unpaidSlots.map(order=>{
 const m=members.find(m=>m.slots?m.slots.some(s=>s.order===order):m.order===order)
 return m?.id
 }).filter(Boolean))]
 const recentPay=[...payments,...payouts].sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,4)
 const pct=activeSlots.length>0?(activeSlots.filter(o=>paidSlotOrders.has(o)).length/activeSlots.length)*100:0

 const dueDate=config.frequencyUnit?getNextDueDate(config):null
 const unpaidMembersList=unpaidMemberIds.map(id=>members.find(m=>m.id===id)).filter(Boolean)
 const lateMembers=buildReport(config,members,payments).rows.filter(r=>r.lateCount>0).map(r=>r.m)
 const notifications=[]
 if(lateMembers.length>0){
 notifications.push({id:'retard',type:'retard',title:'Retard de cotisation',sub:`${lateMembers.map(m=>m.name).join(', ')} — en retard`,icon:TriangleAlert,bg:C.rdl,fg:C.rd,members:lateMembers,cycle:currentCycle})
 }
 if(dueDate&&isDueTomorrow(dueDate)&&unpaidMembersList.length>0){
 notifications.push({id:'rappel',type:'rappel',title:'Rappel : demain dernier jour de paie',sub:`${unpaidMembersList.map(m=>m.name).join(', ')} n'ont pas encore payé`,icon:CalendarClock,bg:C.ambl,fg:C.ambd,members:unpaidMembersList,cycle:currentCycle})
 }
 const cycleVerse=payouts.some(p=>p.cycle===currentCycle)
 if(!tontineNotStarted(config)&&dueDate&&isDueOneDayPassed(dueDate)&&!cycleVerse){
 notifications.push({id:'attente',type:'attente',title:'Versement en attente',sub:`La cagnotte du cycle ${currentCycle} n'a pas encore été versée`,icon:Banknote,bg:C.pur,fg:C.purd,cycle:currentCycle})
 }
 forcedAdvances.forEach(f=>{
 const fm=members.find(m=>m.id===f.memberId)
 notifications.push({id:'forced-'+f.id,type:'forced',title:'Versement en retard',sub:`Faute de cotisation de ${f.memberName} — Cycle ${f.cycle}`,icon:TriangleAlert,bg:C.rdl,fg:C.rd,members:fm?[fm]:[],cycle:f.cycle})
 })

 const inboxUnread=unreadCount(inbox)
 if(inboxUnread>0) notifications.push({id:'likelemba-inbox',type:'likelemba',title:'Annonces Likelemba',sub:`${inboxUnread} nouveau${inboxUnread>1?'x':''}`,icon:Bell,bg:C.gl,fg:C.gd})

 const quickActions = [
   { Icon:Wallet,      label:'Enregistrer\npaiement', color:C.gl,  fg:C.gd,  screen:'paiement'  },
   { Icon:Banknote,    label:'Verser\ncagnotte',      color:C.pur, fg:C.purd,screen:'versement' },
   { Icon:Users,       label:'Membres',               color:C.bll, fg:C.bld, screen:'membres'   },
   { Icon:BarChart3,   label:'Rapports',              color:C.ambl,fg:C.ambd,screen:'rapport'   },
 ]

 return (
 <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
 {showCycles&&<CyclesModal config={config} members={members} payments={payments} payouts={payouts} onClose={()=>setShowCycles(false)}/>}
 <div style={{backgroundColor:C.g,padding:'calc(env(safe-area-inset-top) + 14px) 16px 14px',flexShrink:0,display:'flex',justifyContent:'space-between',alignItems:'center'}}>
 <div style={{display:'flex',alignItems:'center',gap:9,minWidth:0}}>
 <Logo src={config.logo} size={34} bg="#fff" radius={9}/>
 <div style={{minWidth:0}}>
 <div style={{color:'#fff',fontSize:16,fontWeight:700,letterSpacing:0.2,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{config.tontineName}</div>
 </div>
 </div>
 <button onClick={()=>nav('notifications')} style={{width:36,height:36,borderRadius:18,backgroundColor:'rgba(255,255,255,0.18)',border:'none',cursor:'pointer',position:'relative',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
 <Bell size={17} color="#fff"/>
 {notifications.length>0&&<span style={{position:'absolute',top:-2,right:-2,backgroundColor:C.rd,color:'#fff',fontSize:9,fontWeight:700,borderRadius:8,minWidth:16,height:16,display:'flex',alignItems:'center',justifyContent:'center',padding:'0 3px'}}>{notifications.length}</span>}
 </button>
 </div>
 <div style={{flex:1,overflowY:'auto',paddingBottom:70}}>
 <div style={{backgroundColor:C.g,margin:'0 0 0',padding:'0 16px 20px'}}>
 <div style={{backgroundColor:'rgba(255,255,255,0.13)',borderRadius:12,padding:12}}>
 <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginBottom:3}}>Cagnotte du cycle en cours</div>
 <div style={{color:'#fff',fontSize:26,fontWeight:700,letterSpacing:-1}}>{fmt(totalCollected,sym)}</div>
 <div style={{display:'flex',gap:8,marginTop:8}}>
 {[
 {l:'Slots payés', v:`${activeSlots.filter(o=>paidSlotOrders.has(o)).length}/${activeSlots.length}`},
 {l:'Cycle actuel', v:`Cycle ${currentCycle}/${nbSlots}`},
 {l:'Cotisation', v:fmt(config.cotisation,sym)},
 ].map(({l,v})=>(
 <div key={l} style={{flex:1,backgroundColor:'rgba(255,255,255,0.1)',borderRadius:8,padding:6}}>
 <div style={{color:'rgba(255,255,255,0.75)',fontSize:9}}>{l}</div>
 <div style={{color:'#fff',fontSize:11,fontWeight:600,marginTop:1}}>{v}</div>
 </div>
 ))}
 </div>
 </div>
 </div>
 {config.frequencyUnit && (()=>{
   const due=getNextDueDate(config)
   return (
     <div style={{display:'flex',alignItems:'center',gap:10,backgroundColor:C.bll,border:`1px solid ${C.bl}`,borderRadius:8,margin:'8px 14px 0',padding:10}}>
       <IconCircle icon={CalendarClock} bg={C.bl} fg="#fff" size={30} iconSize={14}/>
       <div>
         <div style={{fontSize:12,color:C.bld,fontWeight:600}}>{config.frequency}</div>
         <div style={{fontSize:11,color:C.bld,marginTop:1}}>{config.frequencyUnit==='jour'?'Cotisation attendue chaque jour':due?`Prochaine échéance : ${formatDueDate(due)}`:'Configurez les dates/jours dans les paramètres'}</div>
       </div>
     </div>
   )
 })()}

 <div style={{display:'flex',gap:8,padding:12}}>
 {quickActions.map(q=>(
 <button key={q.screen} onClick={()=>nav(q.screen)}
 style={{flex:1,backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:12,padding:10,cursor:'pointer',display:'flex',flexDirection:'column',alignItems:'center',gap:6}}>
 <IconCircle icon={q.Icon} bg={q.color} fg={q.fg} size={36} iconSize={17}/>
 <span style={{fontSize:10,color:C.text2,fontWeight:500,textAlign:'center',lineHeight:'13px',whiteSpace:'pre-line'}}>{q.label}</span>
 </button>
 ))}
 </div>

 {unpaidSlots.length>0&&(
 <button onClick={()=>nav('impayes')} style={{display:'flex',alignItems:'center',gap:10,backgroundColor:C.ambl,border:`1px solid #FAC775`,borderRadius:8,margin:'0 14px 8px',padding:10,cursor:'pointer',width:'calc(100% - 28px)',textAlign:'left'}}>
 <IconCircle icon={TriangleAlert} bg="#FAC775" fg={C.ambd} size={26} iconSize={13}/>
 <span style={{fontSize:12,color:C.ambd,fontWeight:500}}>
 {unpaidSlots.length} place{unpaidSlots.length>1?'s':''} impayée{unpaidSlots.length>1?'s':''} — Cycle {currentCycle}
 <span style={{color:C.g}}> · Voir liste</span>
 </span>
 </button>
 )}

 <div style={{display:'flex',flexWrap:'wrap',gap:8,padding:'8px 14px'}}>
 {[
 {l:'Total collecté', v:totalCollected.toLocaleString('fr-FR'),sub:`${sym} ce cycle`,c:C.g },
 {l:'Slots impayés', v:unpaidSlots.length, sub:'ce cycle', c:C.amb },
 {l:'Tours clôturés', v:payouts.length, sub:`sur ${nbSlots}`, c:C.bl },
 {l:'Membres actifs', v:members.filter(m=>m.status!=='sorti').length,sub:'enregistrés',c:C.g},
 ].map(({l,v,sub,c})=>(
 <div key={l} style={{flex:'1 1 45%',backgroundColor:C.white,borderRadius:8,border:`1px solid ${C.grb}`,padding:10}}>
 <div style={{fontSize:11,color:C.text2,marginBottom:3}}>{l}</div>
 <div style={{fontSize:18,fontWeight:700,color:c}}>{v}</div>
 <div style={{fontSize:10,color:C.text2,marginTop:2}}>{sub}</div>
 </div>
 ))}
 </div>

 <div style={{padding:'0 14px 8px'}}>
 <button onClick={()=>setShowCycles(true)} style={{backgroundColor:C.white,borderRadius:12,border:`1px solid ${C.g}`,padding:12,width:'100%',textAlign:'left',cursor:'pointer'}}>
 <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:10}}>
 <div>
 <div style={{fontSize:15,fontWeight:700,color:C.text}}>{config.tontineName}</div>
 <div style={{fontSize:11,color:C.text2,marginTop:2}}>{config.frequency} · {fmt(config.cotisation,sym)}</div>
 </div>
 <div style={{display:'flex',alignItems:'center',gap:6}}>
 <Badge label="Actif" type="ok" icon={CircleCheck}/>
 <span style={{fontSize:11,color:C.g,fontWeight:600}}>Voir tours</span>
 </div>
 </div>
 <div style={{display:'flex',justifyContent:'space-between',marginBottom:4}}>
 <span style={{fontSize:11,color:C.text2}}>Progression cycle {currentCycle}</span>
 <span style={{fontSize:11,color:C.text2}}>{activeSlots.filter(o=>paidSlotOrders.has(o)).length}/{activeSlots.length}</span>
 </div>
 <ProgBar pct={pct}/>
 <div style={{display:'flex',gap:6,marginTop:10}}>
 {[
 {v:activeSlots.filter(o=>paidSlotOrders.has(o)).length,l:'Payés', c:C.gd},
 {v:unpaidSlots.length, l:'Impayés', c:C.amb},
 {v:`${(totalCollected/1000).toFixed(0)}K`, l:'Collecté',c:C.gd},
 ].map(({v,l,c})=>(
 <div key={l} style={{flex:1,backgroundColor:C.gr,borderRadius:8,padding:8,textAlign:'center'}}>
 <div style={{fontSize:15,fontWeight:700,color:c}}>{v}</div>
 <div style={{fontSize:10,color:C.text2,marginTop:1}}>{l}</div>
 </div>
 ))}
 </div>
 </button>
 </div>

 <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'10px 14px'}}>
 <span style={{fontSize:11,fontWeight:700,color:C.text2,textTransform:'uppercase',letterSpacing:0.5}}>Derniers paiements</span>
 <button onClick={()=>nav('paiements')} style={{background:'none',border:'none',color:C.g,fontSize:12,fontWeight:500,cursor:'pointer'}}>Tout voir</button>
 </div>
 <div style={{padding:'0 14px',display:'flex',flexDirection:'column',gap:8,paddingBottom:20}}>
 {recentPay.length===0&&<div style={{backgroundColor:C.white,borderRadius:12,border:`1px solid ${C.grb}`,padding:16,textAlign:'center',color:C.text2,fontSize:13}}>Aucun paiement enregistré</div>}
 {recentPay.map(p=>(
 <div key={p.id} style={{backgroundColor:C.white,borderRadius:12,border:`1px solid ${C.grb}`,padding:12,display:'flex',alignItems:'center',gap:10}}>
 <IconCircle icon={p.type==='versement'?Banknote:Wallet} bg={p.type==='versement'?C.rdl:C.gl} fg={p.type==='versement'?C.rd:C.g} size={32} iconSize={15}/>
 <div style={{flex:1}}>
 <div style={{fontSize:13,fontWeight:500,color:C.text}}>
 {p.memberName}{p.type==='versement'?' — Versement':p.slotOrder?` · Tour #${p.slotOrder} · Cycle ${p.cycle}`:`· Cycle ${p.cycle}`}
 </div>
 <div style={{fontSize:11,color:C.text2,marginTop:1}}>{fmtDate(p.date)} · {p.mode}</div>
 </div>
 <span style={{fontSize:14,fontWeight:700,color:p.type==='versement'?C.rd:C.g}}>{p.type==='versement'?'-':'+'}{fmt(p.amount,sym)}</span>
 </div>
 ))}
 </div>
 <div style={{textAlign:'center',padding:16,fontSize:10,color:C.text2}}>Powered by IZIsoft</div>
 </div>
 </div>
 )
}

/* ---------------------------- Membres ---------------------------- */

export function MembresScreen({members,payments,config,onAddMember,onSelectMember}) {
 const [search,setSearch]=useState('')
 const [filter,setFilter]=useState('tous')
 const cycle=config.currentCycle||1
 const paidIds=new Set(members.filter(m=>(m.slots||[{order:m.order}]).every(sl=>isSlotComplete(payments,sl.order,cycle,config.cotisation))).map(m=>m.id))
 const getStatus=m=>{
 if(m.status==='sorti') return 'sorti'
 if(tontineNotStarted(config)) return 'attente'
 if(paidIds.has(m.id)) return 'actif'
 return 'impaye'
 }
 const filtered=members.filter(m=>m.name.toLowerCase().includes(search.toLowerCase())).filter(m=>filter==='tous'||getStatus(m)===filter)
 const counts={tous:members.length,actif:members.filter(m=>paidIds.has(m.id)).length,impaye:tontineNotStarted(config)?0:members.filter(m=>!paidIds.has(m.id)&&m.status!=='sorti').length,sorti:members.filter(m=>m.status==='sorti').length}
 return (
 <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
 <div style={{backgroundColor:C.g,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px'}}>
 <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Membres</div>
 <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginTop:2}}>{members.length} membre{members.length>1?'s':''} · {members.reduce((s,m)=>s+(m.slots?.length||1),0)} places</div>
 </div>
 <div style={{padding:'12px 14px 8px',display:'flex',gap:8}}>
 <div style={{flex:1,position:'relative'}}>
   <Search size={15} color={C.text2} style={{position:'absolute',left:10,top:'50%',transform:'translateY(-50%)'}}/>
   <input style={{width:'100%',backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:8,padding:'8px 12px 8px 32px',fontSize:13,color:C.text,outline:'none',boxSizing:'border-box'}} placeholder="Rechercher..." value={search} onChange={e=>setSearch(e.target.value)}/>
 </div>
 <button onClick={onAddMember} style={{backgroundColor:C.g,color:'#fff',border:'none',borderRadius:8,padding:'8px 14px',fontSize:13,fontWeight:700,cursor:'pointer',display:'flex',alignItems:'center',gap:6}}><Plus size={15}/> Ajouter</button>
 </div>
 <div style={{display:'flex',gap:6,padding:'0 14px 10px',flexWrap:'wrap'}}>
 {[{key:'tous',label:`Tous (${counts.tous})`},{key:'actif',label:`Payés (${counts.actif})`},{key:'impaye',label:`En retard (${counts.impaye})`},{key:'sorti',label:`Anciens (${counts.sorti})`}].map(ch=>(
 <button key={ch.key} onClick={()=>setFilter(ch.key)} style={{padding:'5px 12px',borderRadius:20,border:`1px solid ${filter===ch.key?C.g:C.grb}`,backgroundColor:filter===ch.key?C.gl:C.white,color:filter===ch.key?C.gd:C.text2,fontSize:12,cursor:'pointer',fontWeight:500}}>{ch.label}</button>
 ))}
 </div>
 <div style={{flex:1,overflowY:'auto',padding:'0 14px',paddingBottom:80,display:'flex',flexDirection:'column',gap:8}}>
 {filtered.length===0&&<div style={{backgroundColor:C.white,borderRadius:12,border:`1px solid ${C.grb}`,padding:16,textAlign:'center',color:C.text2}}>Aucun membre trouvé</div>}
 {filtered.map((item,index)=>{
 const st=getStatus(item)
 const nbSlotsMember=item.slots?.length||1
 const memberPay=payments.filter(p=>p.memberId===item.id&&p.type==='cotisation')
 const pct=cycle>0?(memberPay.length/(cycle*nbSlotsMember))*100:0
 return (
 <button key={item.id} onClick={()=>onSelectMember(item)} style={{backgroundColor:C.white,borderRadius:12,border:`1px solid ${C.grb}`,padding:12,cursor:'pointer',textAlign:'left',width:'100%'}}>
 <div style={{display:'flex',alignItems:'center',gap:10}}>
 <Avatar name={item.name} index={index}/>
 <div style={{flex:1}}>
 <div style={{fontSize:14,fontWeight:500,color:C.text}}>{item.name}</div>
 <div style={{fontSize:11,color:C.text2,marginTop:2}}>
 {nbSlotsMember>1
 ?`${nbSlotsMember} places : Tours #${item.slots.map(s=>s.order).join(', #')}`
 :`Tour #${item.slots?.[0]?.order||item.order} · ${item.phone||'Sans tél.'}`}
 </div>
 </div>
 <div style={{display:'flex',flexDirection:'column',alignItems:'flex-end',gap:4}}>
 <Badge label={st==='actif'?'Payé':st==='impaye'?'Retard':st==='attente'?'En attente':'Sorti'} type={st==='actif'?'ok':st==='impaye'?'warn':st==='attente'?'info':'bad'}/>
 {nbSlotsMember>1&&<span style={{fontSize:10,backgroundColor:C.pur,color:C.purd,padding:'2px 6px',borderRadius:10,fontWeight:700}}>{nbSlotsMember} places</span>}
 </div>
 </div>
 <div style={{marginTop:8}}>
 <div style={{display:'flex',justifyContent:'space-between',marginBottom:3}}>
 <span style={{fontSize:10,color:C.text2}}>Cotisations payées</span>
 <span style={{fontSize:10,color:C.text2}}>{memberPay.length}/{cycle*nbSlotsMember}</span>
 </div>
 <ProgBar pct={pct} color={st==='actif'?C.g:st==='impaye'?C.amb:st==='attente'?C.bl:C.rd}/>
 </div>
 </button>
 )
 })}
 </div>
 </div>
 )
}

/* ---------------------------- Ajout membre ---------------------------- */

export function AddMembreScreen({members,config,payouts=[],onBack,onSave}) {
 const sym=config.currency?.symbol||config.currency?.code||'F'
 const usedOrders=members.flatMap(m=>m.slots?m.slots.map(s=>s.order):[m.order]).filter(Boolean)
 const maxUsed=usedOrders.length?Math.max(...usedOrders):0
 const freeOrders=Array.from({length:100},(_,i)=>maxUsed+i+1)
 const versedCycles=payouts.length
 const catchupTotal=(config?.cotisation||0)*versedCycles
 const [catchupStep,setCatchupStep]=useState(false)
 const [form,setForm]=useState({name:'',phone:'',email:'',address:'',travail:'',photo:'',joinDate:new Date().toISOString().split('T')[0],contactName:'',contactPhone:'',contactEmail:'',contactAddress:'',contactTravail:'',contactPhoto:'',photoName:'',contactPhotoName:'',contactRelation:''})
 const [nbP,setNbP]=useState(1)
 const [step,setStep]=useState(1)
 const [errors,setErrors]=useState({})
 const memberPhotoRef=useRef(null)
 const contactPhotoRef=useRef(null)
 const [photoBusy,setPhotoBusy]=useState('')
 const [savedMember,setSavedMember]=useState(null)
 const [catchupReceipt,setCatchupReceipt]=useState(null)
 const [postStage,setPostStage]=useState(null)
 const reglementRef=useRef(null)
 const catchupRef=useRef(null)
 const pickPhoto=(field)=>{ if(field==='photo') memberPhotoRef.current?.click(); else contactPhotoRef.current?.click() }
 const handlePhotoFile=(field)=>{
 return async(e)=>{
 const file=e.target.files?.[0]
 e.target.value=''
 if(!file) return
 if(!file.type.startsWith('image/')) return alert('Choisissez un fichier image.')
 setPhotoBusy(field)
 const nameField=field==='photo'?'photoName':'contactPhotoName'
 try{ const dataUrl=await resizeImageFile(file); setForm(p=>({...p,[field]:dataUrl,[nameField]:file.name})) }
 catch{ alert("Impossible de charger l'image.") }
 finally{ setPhotoBusy('') }
 }
 }

 const contactPickSupported = typeof navigator!=='undefined' && 'contacts' in navigator && typeof navigator.contacts?.select==='function'
 const [pickError,setPickError]=useState('')
 const pickContact=async(target)=>{
 if(!contactPickSupported){ setPickError("Sélection de contact non disponible sur cet appareil."); return }
 try{
 const results=await navigator.contacts.select(['name','tel'],{multiple:false})
 if(!results||!results.length) return
 const c=results[0]
 const name=(c.name&&c.name[0])||''
 const tel=(c.tel&&c.tel[0])||''
 if(target==='member') setForm(p=>({...p,name:p.name||name,phone:tel||p.phone}))
 else setForm(p=>({...p,contactName:p.contactName||name,contactPhone:tel||p.contactPhone}))
 setPickError('')
 }catch(err){ setPickError("Impossible d'accéder aux contacts.") }
 }


 const lbl={fontSize:12,fontWeight:600,color:C.text2,marginBottom:3,display:'block'}
 const inp={backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:8,padding:'10px 12px',fontSize:14,width:'100%',color:C.text,outline:'none',marginTop:4,boxSizing:'border-box',maxWidth:'100%'}

 const validate=()=>{
 const e={}
 if(!form.name.trim()) e.name='Le nom est obligatoire.'
 else if(members.some(m=>m.name.toLowerCase()===form.name.trim().toLowerCase())) e.name=`"${form.name.trim()}" existe déjà.`
 if(!form.phone.trim()) e.phone='Le téléphone est obligatoire.'
 setErrors(e)
 return Object.keys(e).length===0
 }

 const goNext=()=>{ if(validate()) setStep(2) }

 const buildMember=()=>{
 const assigned=Array.from({length:nbP},(_,i)=>({slotId:genId(),order:maxUsed+i+1,slotNum:i+1}))
 return {id:Date.now().toString(),name:form.name.trim(),phone:form.phone.trim(),email:form.email.trim(),address:form.address.trim(),travail:form.travail.trim(),photo:form.photo,joinDate:form.joinDate,status:'actif',slots:assigned,order:assigned[0]?.order,
   contact:(form.contactName.trim()||form.contactPhone.trim())?{name:form.contactName.trim(),phone:form.contactPhone.trim(),email:form.contactEmail.trim(),address:form.contactAddress.trim(),travail:form.contactTravail.trim(),photo:form.contactPhoto,relation:form.contactRelation}:null}
 }
 const buildCatchupPayments=(member)=>{
 const list=[]
 member.slots.forEach(s=>{
 for(let c=1;c<=versedCycles;c++){
 list.push({id:'ctp_'+genId(),memberId:member.id,memberName:member.name,slotOrder:s.order,cycle:c,type:'cotisation',amount:config.cotisation||0,mode:'Rattrapage',date:new Date().toISOString().slice(0,10),note:'Cotisation de rattrapage (adhésion tardive)',receiptNum:genRec(),lateJoin:true})
 }
 })
 return list
 }
 const save=()=>{
 if(versedCycles>0){ setCatchupStep(true); return }
 const newMember=buildMember()
 onSave(newMember,[])
 setSavedMember(newMember)
 setPostStage('reglement')
 }
 const payCatchupAndSave=()=>{
 const newMember=buildMember()
 const catchupPayments=buildCatchupPayments(newMember)
 onSave(newMember,catchupPayments)
 setSavedMember(newMember)
 setCatchupStep(false)
 setCatchupReceipt({memberName:newMember.name,total:catchupTotal*nbP,versedCycles,nbP,receiptNum:genRec(),date:new Date().toISOString()})
 setPostStage('catchup')
 }
 const catchupWhatsapp=async()=>{
 if(!catchupReceipt||!catchupRef.current) return
 await shareDocPDF(catchupRef.current,`facture-rattrapage-${catchupReceipt.receiptNum}.pdf`,form.phone,`Facture de rattrapage — ${catchupReceipt.memberName} — ${fmt(catchupReceipt.total,sym)}`)
 }
 const catchupImprimer=async()=>{ if(catchupRef.current) await printPDFElement(catchupRef.current) }

 if(catchupStep) return (
 <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
 <div style={{backgroundColor:C.amb,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px',display:'flex',alignItems:'center',gap:10}}>
 <BackBtn onClick={()=>setCatchupStep(false)}/>
 <div>
 <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Cotisation de rattrapage</div>
 <div style={{color:'rgba(255,255,255,0.85)',fontSize:11,marginTop:2}}>{versedCycles} tour{versedCycles>1?'s':''} déjà versé{versedCycles>1?'s':''}</div>
 </div>
 </div>
 <div style={{flex:1,overflowY:'auto',padding:16,display:'flex',flexDirection:'column',gap:14}}>
 <div style={{backgroundColor:C.ambl,borderRadius:12,padding:14,fontSize:13,color:C.ambd,lineHeight:1.5}}>
 La tontine a déjà versé {versedCycles} tour{versedCycles>1?'s':''}. Pour rejoindre maintenant, {form.name.trim()||'ce membre'} doit d'abord cotiser le montant des tours déjà passés, pour {nbP} place{nbP>1?'s':''}.
 </div>
 <div style={{backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:12,padding:16}}>
 {Array.from({length:versedCycles},(_,i)=>i+1).map(c=>(
 <div key={c} style={{display:'flex',justifyContent:'space-between',padding:'8px 0',borderBottom:`1px solid ${C.gr}`,fontSize:13}}>
 <span style={{color:C.text2}}>Tour {c}{nbP>1?` × ${nbP} places`:''}</span>
 <span style={{fontWeight:600,color:C.text}}>{fmt((config.cotisation||0)*nbP,sym)}</span>
 </div>
 ))}
 <div style={{display:'flex',justifyContent:'space-between',padding:'12px 0 0',fontSize:14}}>
 <span style={{fontWeight:700,color:C.text}}>Total à payer</span>
 <span style={{fontWeight:800,color:C.amb,fontSize:18}}>{fmt(catchupTotal*nbP,sym)}</span>
 </div>
 </div>
 <button onClick={payCatchupAndSave} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:C.g,color:'#fff',border:'none',borderRadius:12,padding:14,fontSize:15,fontWeight:700,cursor:'pointer'}}>
 <Banknote size={16}/> Payer et confirmer le membre
 </button>
 <button onClick={()=>setCatchupStep(false)} style={{backgroundColor:C.gr,color:C.text2,border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:600,cursor:'pointer'}}>Annuler</button>
 </div>
 </div>
 )

 const welcomeMsg=savedMember?[
 `Bienvenue dans la tontine "${config.tontineName}" !`,
 config.description?`\n${config.description}`:'',
 config.reglement?`\nRèglement : ${config.reglement}`:'',
 `\nCotisation : ${config.cotisation} ${sym}${config.frequency?' ('+config.frequency+')':''}`,
 config.penaltyRate?`Pénalité de retard : ${config.penaltyRate}%`:'',
 config.fraisDeuil?`Autres frais : ${config.fraisDeuil} ${sym}`:'',
 config.fraisCaisse?`Frais de caisse : ${config.fraisCaisse} ${sym}`:'',
 `\nVotre/vos tour(s) : #${(savedMember.slots||[]).map(s=>s.order).join(', #')}`,
 ].filter(Boolean).join('\n'):''
 const sendWelcome=()=>{
 const digits=(savedMember.phone||'').replace(/[^0-9]/g,'')
 const url=digits?`https://wa.me/${digits}?text=${encodeURIComponent(welcomeMsg)}`:`https://wa.me/?text=${encodeURIComponent(welcomeMsg)}`
 window.open(url,'_blank')
 }
 const sendReglementPdf=async()=>{
 if(reglementRef.current) await shareDocPDF(reglementRef.current,`reglement-${config.tontineName||'tontine'}.pdf`,savedMember.phone,`Règlement de la tontine "${config.tontineName}" pour ${savedMember.name}`)
 }

 if(postStage==='catchup'&&catchupReceipt) return (
 <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
 <div style={{backgroundColor:C.amb,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px'}}>
 <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Facture de rattrapage</div>
 <div style={{color:'rgba(255,255,255,0.85)',fontSize:11,marginTop:2}}>{catchupReceipt.memberName}</div>
 </div>
 <div style={{flex:1,overflowY:'auto',padding:16,display:'flex',flexDirection:'column',gap:14}}>
 <div ref={catchupRef} style={{backgroundColor:C.white,borderRadius:16,overflow:'hidden',border:`1px solid ${C.grb}`}}>
 <div style={{backgroundColor:C.amb,padding:'20px 16px',textAlign:'center'}}>
 <div style={{margin:'0 auto',width:56}}><Logo src={config.logo} size={56} bg="#fff" radius={28} border/></div>
 <div style={{color:'#fff',fontSize:15,fontWeight:700,marginTop:10}}>{config.tontineName}</div>
 <div style={{color:'rgba(255,255,255,0.9)',fontSize:11,marginTop:4,letterSpacing:0.5}}>COTISATION DE RATTRAPAGE</div>
 </div>
 <div style={{textAlign:'center',padding:'20px 16px 12px',borderBottom:'1px dashed '+C.grb}}>
 <div style={{fontSize:11,color:C.text2,marginBottom:4}}>Montant payé</div>
 <div style={{fontSize:32,fontWeight:800,color:C.amb,letterSpacing:-1}}>{fmt(catchupReceipt.total,sym)}</div>
 </div>
 <div style={{padding:'12px 16px',display:'flex',flexDirection:'column',gap:10}}>
 {[
 {l:'N° Facture', v:catchupReceipt.receiptNum},
 {l:'Membre', v:catchupReceipt.memberName},
 {l:'Tours rattrapés', v:`${catchupReceipt.versedCycles}`},
 {l:'Places', v:`${catchupReceipt.nbP}`},
 {l:'Date', v:fmtDateTime(catchupReceipt.date)},
 ].map(({l,v})=>(
 <div key={l} style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
 <span style={{fontSize:12,color:C.text2}}>{l}</span>
 <span style={{fontSize:13,fontWeight:600,color:C.text}}>{v}</span>
 </div>
 ))}
 </div>
 <div style={{margin:'0 16px',height:1,backgroundColor:C.grb}}/>
 <div style={{padding:'10px 16px 16px',textAlign:'center'}}>
 <div style={{fontSize:10,color:C.text2,letterSpacing:0.4}}>Powered by IZIsoft — Likelemba v1.0</div>
 </div>
 </div>
 <button onClick={catchupImprimer} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:C.bl,color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:700,cursor:'pointer'}}><Printer size={16}/> Imprimer la facture</button>
 <button onClick={catchupWhatsapp} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:'#25D366',color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:700,cursor:'pointer'}}><Share2 size={16}/> Envoyer la facture (WhatsApp)</button>
 <button onClick={()=>setPostStage('reglement')} style={{backgroundColor:C.g,color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:15,fontWeight:700,cursor:'pointer',marginTop:4}}>Continuer</button>
 </div>
 </div>
 )

 if(postStage==='reglement') return (
 <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
 <div style={{backgroundColor:C.g,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px'}}>
 <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Règlement de la tontine</div>
 <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginTop:2}}>{savedMember?.name}</div>
 </div>
 <div style={{flex:1,overflowY:'auto',padding:16,display:'flex',flexDirection:'column',gap:14}}>
 <div style={{backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:12,padding:18}}>
 <div style={{fontSize:13,fontWeight:700,color:C.text,marginBottom:2}}>{config.tontineName}</div>
 <div style={{fontSize:11,color:C.text2,marginBottom:12}}>Règlement de la tontine</div>
 <div style={{fontSize:13,color:C.text,whiteSpace:'pre-wrap',lineHeight:1.6}}>{config.reglement||'Aucun règlement défini.'}</div>
 </div>
 <button onClick={sendReglementPdf} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:C.bl,color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:700,cursor:'pointer'}}>
 <ReceiptText size={16}/> Envoyer le règlement (PDF)
 </button>
 <button onClick={()=>setPostStage('final')} style={{backgroundColor:C.g,color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:15,fontWeight:700,cursor:'pointer',marginTop:4}}>Continuer</button>
 </div>
 <div ref={reglementRef} style={{position:'fixed',top:-9999,left:-9999,width:380,padding:24,backgroundColor:'#fff',color:'#111',fontFamily:'inherit'}}>
 <div style={{fontSize:18,fontWeight:700,marginBottom:12}}>{config.tontineName}</div>
 <div style={{fontSize:13,fontWeight:600,marginBottom:6}}>Règlement de la tontine</div>
 <div style={{fontSize:12,whiteSpace:'pre-wrap',lineHeight:1.5}}>{config.reglement||'Aucun règlement défini.'}</div>
 </div>
 </div>
 )

 if(postStage==='final') return (
 <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
 <div style={{backgroundColor:C.g,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px'}}>
 <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Membre enregistré</div>
 <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginTop:2}}>{savedMember?.name}</div>
 </div>
 <div style={{flex:1,overflowY:'auto',padding:16,display:'flex',flexDirection:'column',gap:14}}>
 <div style={{backgroundColor:C.gl,borderRadius:12,padding:14,fontSize:13,color:C.gd,display:'flex',alignItems:'center',gap:8}}>
 <CircleCheck size={18}/> {savedMember?.name} a bien été ajouté(e) à la tontine.
 </div>
 <button onClick={sendWelcome} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:'#25D366',color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:700,cursor:'pointer'}}>
 <Share2 size={16}/> Envoyer message de bienvenue (WhatsApp)
 </button>
 <button onClick={onBack} style={{backgroundColor:C.gr,color:C.text2,border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:600,cursor:'pointer',marginTop:4}}>
 Terminer
 </button>
 </div>
 </div>
 )

 return (
 <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
 <div style={{backgroundColor:C.g,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px',display:'flex',alignItems:'center',gap:10}}>
 <BackBtn onClick={()=>step===2?setStep(1):onBack()}/>
 <div>
 <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Nouveau membre</div>
 <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginTop:2}}>{step===1?'Étape 1/2 · Informations du membre':"Étape 2/2 · Contact d'urgence"}</div>
 </div>
 </div>
 <div style={{flex:1,overflowY:'auto',padding:16,display:'flex',flexDirection:'column',gap:14}}>
 {step===1 && (<>
 <div style={{display:'flex',alignItems:'center',gap:12}}>
 <div onClick={()=>pickPhoto('photo')} style={{width:64,height:64,borderRadius:12,border:`1px dashed ${C.grb}`,backgroundColor:C.gr,display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',overflow:'hidden',flexShrink:0}}>
 {photoBusy==='photo' ? <span style={{fontSize:10,color:C.text2}}>…</span> : form.photo ? <img src={form.photo} alt="Photo" style={{width:'100%',height:'100%',objectFit:'cover'}}/> : <span style={{fontSize:10,color:C.text2,textAlign:'center'}}>Photo</span>}
 </div>
 <input ref={memberPhotoRef} type="file" accept="image/*" onChange={handlePhotoFile('photo')} style={{display:'none'}}/>
 <div>
 <div style={{fontSize:12,color:C.text2}}>Photo passeport (optionnel)</div>
 {form.photoName&&<div style={{fontSize:11,color:C.text,fontWeight:600,marginTop:2}}>{form.photoName}</div>}
 </div>
 </div>
 <div>
 <label style={lbl}>Nom complet *</label>
 <input style={errors.name?{...inp,border:`1px solid ${C.rd}`}:inp} type="text" placeholder="Ex: Marie Dupont"
 value={form.name} onChange={e=>{setForm(p=>({...p,name:e.target.value}));setErrors(p=>({...p,name:''}))}}/>
 {errors.name&&<p style={{color:C.rd,fontSize:12,marginTop:4}}>{errors.name}</p>}
 </div>
 <div>
 <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
 <label style={lbl}>Téléphone *</label>
 {contactPickSupported && <button type="button" onClick={()=>pickContact('member')} title="Importer depuis les contacts" style={{background:C.gl,border:'none',borderRadius:7,width:26,height:26,display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',marginBottom:3}}><Contact size={14} color={C.gd}/></button>}
 </div>
 <input style={errors.phone?{...inp,border:`1px solid ${C.rd}`}:inp} type="tel" placeholder="+243 8XX XXX XXX" value={form.phone} onChange={e=>{setForm(p=>({...p,phone:e.target.value}));setErrors(p=>({...p,phone:''}))}}/>
 {errors.phone&&<p style={{color:C.rd,fontSize:12,marginTop:4}}>{errors.phone}</p>}
 {pickError&&<p style={{color:C.rd,fontSize:12,marginTop:4}}>{pickError}</p>}
 </div>
 <div>
 <label style={lbl}>Adresse</label>
 <input style={inp} type="text" placeholder="Ex: Q. Kamwesha, Butembo" value={form.address} onChange={e=>setForm(p=>({...p,address:e.target.value}))}/>
 </div>
 <div>
 <label style={lbl}>Travail</label>
 <input style={inp} type="text" placeholder="Ex: Commerçante" value={form.travail} onChange={e=>setForm(p=>({...p,travail:e.target.value}))}/>
 </div>
 <div style={{display:'flex',gap:8}}>
 <div style={{flex:1}}>
 <label style={lbl}>Email (optionnel)</label>
 <input style={inp} type="email" placeholder="marie@email.com" value={form.email} onChange={e=>setForm(p=>({...p,email:e.target.value}))}/>
 </div>
 <div style={{flex:1}}>
 <label style={lbl}>Date d'adhésion</label>
 <SheetDate inp={inp} title="Date d'adhésion" value={form.joinDate} onChange={v=>setForm(p=>({...p,joinDate:v}))}/>
 </div>
 </div>
 <div>
 <label style={lbl}>Nombre de places *</label>
 <input style={{...inp,marginTop:4}} type="number" min="1" max={config?.maxSlotsPerMember||undefined} placeholder="Ex: 1"
 value={nbP} onChange={e=>{
 let n=parseInt(e.target.value,10)
 if(isNaN(n)||n<1) n=1
 if(config?.maxSlotsPerMember&&n>config.maxSlotsPerMember) n=config.maxSlotsPerMember
 setNbP(n)
 }}/>
 {nbP>1&&<div style={{marginTop:6,backgroundColor:C.pur,borderRadius:6,padding:'6px 10px',fontSize:11,color:C.purd}}>
 Ce membre paiera {fmt(config?.cotisation*nbP||0,config?.currency?.symbol||'F')} par cycle ({nbP}× cotisation)
 </div>}
 <div style={{marginTop:6,fontSize:11,color:C.text2}}>Tour{nbP>1?'s':''} attribué{nbP>1?'s':''} automatiquement : #{Array.from({length:nbP},(_,i)=>maxUsed+i+1).join(', #')}</div>
 {errors.nbP&&<p style={{color:C.rd,fontSize:12,marginTop:4}}>{errors.nbP}</p>}
 </div>
 <button onClick={goNext} style={{backgroundColor:C.g,color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:15,fontWeight:700,cursor:'pointer',marginTop:4}}>
 Suivant
 </button>
 </>)}
 {step===2 && (<>
 <div>
 <div style={{fontSize:13,fontWeight:700,color:C.text,marginBottom:10}}>Personne à contacter si introuvable</div>
 <div style={{display:'flex',flexDirection:'column',gap:14}}>
 <div style={{display:'flex',alignItems:'center',gap:12}}>
 <div onClick={()=>pickPhoto('contactPhoto')} style={{width:64,height:64,borderRadius:12,border:`1px dashed ${C.grb}`,backgroundColor:C.gr,display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',overflow:'hidden',flexShrink:0}}>
 {photoBusy==='contactPhoto' ? <span style={{fontSize:10,color:C.text2}}>…</span> : form.contactPhoto ? <img src={form.contactPhoto} alt="Photo" style={{width:'100%',height:'100%',objectFit:'cover'}}/> : <span style={{fontSize:10,color:C.text2,textAlign:'center'}}>Photo</span>}
 </div>
 <input ref={contactPhotoRef} type="file" accept="image/*" onChange={handlePhotoFile('contactPhoto')} style={{display:'none'}}/>
 <div>
 <div style={{fontSize:12,color:C.text2}}>Photo passeport (optionnel)</div>
 {form.contactPhotoName&&<div style={{fontSize:11,color:C.text,fontWeight:600,marginTop:2}}>{form.contactPhotoName}</div>}
 </div>
 </div>
 <div>
 <label style={lbl}>Lien de parenté</label>
 <SheetSelect inp={inp} title="Relation du contact" placeholder="Sélectionner..." value={form.contactRelation} onChange={v=>setForm(p=>({...p,contactRelation:v}))} options={RELATIONS.map(r=>({value:r,label:r}))}/>
 </div>
 <div>
 <label style={lbl}>Nom complet</label>
 <input style={inp} type="text" placeholder="Nom du contact" value={form.contactName} onChange={e=>setForm(p=>({...p,contactName:e.target.value}))}/>
 </div>
 <div>
 <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
 <label style={lbl}>Téléphone</label>
 {contactPickSupported && <button type="button" onClick={()=>pickContact('contact')} title="Importer depuis les contacts" style={{background:C.gl,border:'none',borderRadius:7,width:26,height:26,display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',marginBottom:3}}><Contact size={14} color={C.gd}/></button>}
 </div>
 <input style={inp} type="tel" placeholder="+243 8XX XXX XXX" value={form.contactPhone} onChange={e=>setForm(p=>({...p,contactPhone:e.target.value}))}/>
 </div>
 <div>
 <label style={lbl}>Adresse</label>
 <input style={inp} type="text" placeholder="Adresse du contact" value={form.contactAddress} onChange={e=>setForm(p=>({...p,contactAddress:e.target.value}))}/>
 </div>
 <div>
 <label style={lbl}>Travail</label>
 <input style={inp} type="text" placeholder="Travail du contact" value={form.contactTravail} onChange={e=>setForm(p=>({...p,contactTravail:e.target.value}))}/>
 </div>
 <div>
 <label style={lbl}>Email (optionnel)</label>
 <input style={inp} type="email" placeholder="contact@email.com" value={form.contactEmail} onChange={e=>setForm(p=>({...p,contactEmail:e.target.value}))}/>
 </div>
 </div>
 </div>
 <button onClick={save} style={{backgroundColor:C.g,color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:15,fontWeight:700,cursor:'pointer',marginTop:4}}>
 Enregistrer le membre
 </button>
 </>)}
 </div>
 </div>
 )
}

/* ---------------------------- Fiche membre ---------------------------- */

export function FicheMembreScreen({member, members, payments, payouts=[], config, onBack, onUpdate, onDelete, onAddSlot, onRemoveSlot, onExit, onDeletePayment}) {
 const sym=config.currency?.symbol||config.currency?.code||'F'
 const versedCycles=payouts.length
 const catchupAmount=(config.cotisation||0)*versedCycles
 const [catchupPlaceConfirm,setCatchupPlaceConfirm]=useState(false)
 const [addSlotReceipt,setAddSlotReceipt]=useState(null)
 const addSlotReceiptRef=useRef(null)
 const [edit,setEdit]=useState(false)
 const [form,setForm]=useState({name:member.name, phone:member.phone||'', email:member.email||'', address:member.address||'', travail:member.travail||'', joinDate:member.joinDate||'', contactName:member.contact?.name||'', contactPhone:member.contact?.phone||'', contactEmail:member.contact?.email||'', contactAddress:member.contact?.address||'', contactTravail:member.contact?.travail||'', contactRelation:member.contact?.relation||''})
 const slots = member.slots || [{slotId:'single', order:member.order||1, slotNum:1}]
 const history = payments.filter(p=>p.memberId===member.id).sort((a,b)=>new Date(b.date)-new Date(a.date))
 const isSorti = member.status==='sorti'
 const [pendingSlotAction,setPendingSlotAction]=useState(null)
 const [selectedPayment,setSelectedPayment]=useState(null)
 const [slotPinError,setSlotPinError]=useState('')
 const hasReceivedPayout=payouts.some(p=>p.memberId===member.id)
 const nbSlotsTotal=config.nbSlots||config.nbMembers||members.length||1
 const currentCycle=config.currentCycle||1
 const remainingCycles=Math.max(0,nbSlotsTotal-currentCycle+1)
 const nbMemberSlots=slots.length
 const debtAmount=(config.cotisation||0)*remainingCycles*nbMemberSlots
 const alreadyPaid=history.filter(p=>p.type==='cotisation').reduce((s,p)=>s+(p.amount||0),0)
 const [sortDebtConfirm,setSortDebtConfirm]=useState(false)
 const [sortRefundConfirm,setSortRefundConfirm]=useState(false)
 const [removeDebtConfirm,setRemoveDebtConfirm]=useState(false)
 const [exitReceipt,setExitReceipt]=useState(null)
 const exitReceiptRef=useRef(null)

 const doAddSlot=()=>{
   if(versedCycles>0){ setCatchupPlaceConfirm(true); return }
   config.pin ? setPendingSlotAction({type:'add'}) : onAddSlot(member.id)
 }
 const proceedAddSlotAfterCatchup=()=>{
   setCatchupPlaceConfirm(false)
   if(config.pin){ setPendingSlotAction({type:'add'}) } else { finalizeAddSlotWithCatchup() }
 }
 const finalizeAddSlotWithCatchup=()=>{
   onAddSlot(member.id, versedCycles)
   setAddSlotReceipt({memberName:member.name,versedCycles,amount:catchupAmount,receiptNum:'REC-'+Date.now().toString().slice(-6),date:new Date().toISOString()})
 }
 const doRemoveSlot=(slotId)=>{ if(slots.length<=1) return; config.pin ? setPendingSlotAction({type:'remove',slotId}) : onRemoveSlot(member.id,slotId) }
 const confirmSlotAction=(pin)=>{
   if(config.pin && pin!==config.pin){ setSlotPinError('PIN incorrect.'); return }
   if(pendingSlotAction.type==='add'){
     onAddSlot(member.id, versedCycles)
     if(versedCycles>0) setAddSlotReceipt({memberName:member.name,versedCycles,amount:catchupAmount,receiptNum:'REC-'+Date.now().toString().slice(-6),date:new Date().toISOString()})
   }
   else onRemoveSlot(member.id,pendingSlotAction.slotId)
   setPendingSlotAction(null); setSlotPinError('')
 }
 const cancelSlotAction=()=>{ setPendingSlotAction(null); setSlotPinError('') }

 const lbl={fontSize:12,fontWeight:600,color:C.text2,marginBottom:3,display:'block'}
 const inp={backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:8,padding:'10px 12px',fontSize:14,width:'100%',color:C.text,outline:'none',marginTop:4,boxSizing:'border-box'}

 const saveEdit=()=>{
   if(!form.name.trim()) return alert('Le nom est obligatoire.')
   onUpdate({...member, name:form.name.trim(), phone:form.phone.trim(), email:form.email.trim(), address:form.address.trim(), travail:form.travail.trim(), joinDate:form.joinDate,
     contact:(form.contactName.trim()||form.contactPhone.trim())?{name:form.contactName.trim(),phone:form.contactPhone.trim(),email:form.contactEmail.trim(),address:form.contactAddress.trim(),travail:form.contactTravail.trim(),relation:form.contactRelation,photo:member.contact?.photo||''}:null})
   setEdit(false)
 }

 const toggleSortie=()=>{
   if(isSorti){ onUpdate({...member, status:'actif'}); return }
   if(hasReceivedPayout){ setSortDebtConfirm(true); return }
   if(alreadyPaid>0){ setSortRefundConfirm(true); return }
   if(!window.confirm(`Marquer ${member.name} comme sorti de la tontine ?`)) return
   onUpdate({...member, status:'sorti'})
 }
 const confirmSortWithDebt=()=>{
   const exitPayments=[]
   const receiptNum=genRec()
   for(let c=currentCycle;c<currentCycle+remainingCycles;c++){
     slots.forEach(s=>{
       exitPayments.push({id:'ext_'+genId(),memberId:member.id,memberName:member.name,slotOrder:s.order,cycle:c,type:'cotisation',amount:config.cotisation||0,mode:'Solde de sortie',date:new Date().toISOString().slice(0,10),note:'Solde restant payé à la sortie (versement déjà reçu)',receiptNum})
     })
   }
   onExit && onExit(member.id, exitPayments, null)
   setSortDebtConfirm(false)
   setExitReceipt({memberName:member.name,amount:debtAmount,remainingCycles,receiptNum,date:new Date().toISOString()})
 }
 const confirmSortWithRefund=()=>{
   const minOrder=Math.min(...slots.map(s=>s.order))
   onExit && onExit(member.id, [], {amount:alreadyPaid, order:minOrder})
   setSortRefundConfirm(false)
 }

 const remove=()=>{
   if(hasReceivedPayout){ setRemoveDebtConfirm(true); return }
   if(!window.confirm(`Supprimer définitivement ${member.name} ? Cette action est irréversible.`)) return
   onDelete(member.id)
   onBack()
 }
 const proceedRemoveToDebt=()=>{ setRemoveDebtConfirm(false); setSortDebtConfirm(true) }

 if(exitReceipt) return (
   <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
     <div style={{backgroundColor:C.g,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px'}}>
       <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Sortie confirmée</div>
       <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginTop:2}}>{exitReceipt.memberName}</div>
     </div>
     <div style={{flex:1,overflowY:'auto',padding:16,display:'flex',flexDirection:'column',gap:14}}>
       <div style={{backgroundColor:C.gl,borderRadius:12,padding:14,fontSize:13,color:C.gd,display:'flex',alignItems:'center',gap:8}}>
         <CircleCheck size={18}/> Solde payé, {exitReceipt.memberName} est sorti(e) de la tontine.
       </div>
       <div ref={exitReceiptRef} style={{backgroundColor:C.white,borderRadius:16,overflow:'hidden',border:`1px solid ${C.grb}`}}>
         <div style={{backgroundColor:C.amb,padding:'20px 16px',textAlign:'center'}}>
           <div style={{margin:'0 auto',width:56}}><Logo src={config.logo} size={56} bg="#fff" radius={28} border/></div>
           <div style={{color:'#fff',fontSize:15,fontWeight:700,marginTop:10}}>{config.tontineName}</div>
           <div style={{color:'rgba(255,255,255,0.9)',fontSize:11,marginTop:4,letterSpacing:0.5}}>SOLDE DE SORTIE</div>
         </div>
         <div style={{textAlign:'center',padding:'20px 16px 12px',borderBottom:'1px dashed '+C.grb}}>
           <div style={{fontSize:11,color:C.text2,marginBottom:4}}>Montant payé</div>
           <div style={{fontSize:32,fontWeight:800,color:C.amb,letterSpacing:-1}}>{fmt(exitReceipt.amount,sym)}</div>
         </div>
         <div style={{padding:'12px 16px',display:'flex',flexDirection:'column',gap:10}}>
           {[
             {l:'N° Facture', v:exitReceipt.receiptNum},
             {l:'Type', v:'Solde de sortie'},
             {l:'Membre', v:exitReceipt.memberName},
             {l:'Cycles soldés', v:`${exitReceipt.remainingCycles}`},
             {l:'Mode', v:'Solde de sortie'},
             {l:'Date', v:new Date(exitReceipt.date).toLocaleString('fr-FR',{day:'2-digit',month:'short',year:'numeric'})},
             {l:'Émis le', v:new Date(exitReceipt.date).toLocaleString('fr-FR',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'})},
           ].map(({l,v})=>(
             <div key={l} style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
               <span style={{fontSize:12,color:C.text2}}>{l}</span>
               <span style={{fontSize:13,fontWeight:600,color:C.text}}>{v}</span>
             </div>
           ))}
         </div>
         <div style={{margin:'0 16px',height:1,backgroundColor:C.grb}}/>
         <div style={{padding:'10px 16px 16px',textAlign:'center'}}>
           <div style={{fontSize:10,color:C.text2,letterSpacing:0.4}}>Powered by IZIsoft — Likelemba v1.0</div>
         </div>
       </div>
       <button onClick={async()=>{ if(exitReceiptRef.current) await printPDFElement(exitReceiptRef.current) }} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:C.bl,color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:700,cursor:'pointer'}}><Printer size={16}/> Imprimer la facture</button>
       <button onClick={async()=>{ if(exitReceiptRef.current) await shareDocPDF(exitReceiptRef.current,`facture-sortie-${exitReceipt.receiptNum}.pdf`,member.phone,`Facture de solde de sortie — ${exitReceipt.memberName} — ${fmt(exitReceipt.amount,sym)}`) }} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:'#25D366',color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:700,cursor:'pointer'}}><Share2 size={16}/> Envoyer la facture (WhatsApp)</button>
       <button onClick={onBack} style={{backgroundColor:C.gr,color:C.text2,border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:600,cursor:'pointer'}}>Terminer</button>
     </div>
   </div>
 )

 if(addSlotReceipt) return (
   <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
     <div style={{backgroundColor:C.g,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px'}}>
       <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Place ajoutée</div>
       <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginTop:2}}>{addSlotReceipt.memberName}</div>
     </div>
     <div style={{flex:1,overflowY:'auto',padding:16,display:'flex',flexDirection:'column',gap:14}}>
       <div style={{backgroundColor:C.gl,borderRadius:12,padding:14,fontSize:13,color:C.gd,display:'flex',alignItems:'center',gap:8}}>
         <CircleCheck size={18}/> Nouvelle place ajoutée pour {addSlotReceipt.memberName}.
       </div>
       <div ref={addSlotReceiptRef} style={{backgroundColor:C.white,borderRadius:16,overflow:'hidden',border:`1px solid ${C.grb}`}}>
         <div style={{backgroundColor:C.amb,padding:'20px 16px',textAlign:'center'}}>
           <div style={{margin:'0 auto',width:56}}><Logo src={config.logo} size={56} bg="#fff" radius={28} border/></div>
           <div style={{color:'#fff',fontSize:15,fontWeight:700,marginTop:10}}>{config.tontineName}</div>
           <div style={{color:'rgba(255,255,255,0.9)',fontSize:11,marginTop:4,letterSpacing:0.5}}>COTISATION DE RATTRAPAGE</div>
         </div>
         <div style={{textAlign:'center',padding:'20px 16px 12px',borderBottom:'1px dashed '+C.grb}}>
           <div style={{fontSize:11,color:C.text2,marginBottom:4}}>Montant payé</div>
           <div style={{fontSize:32,fontWeight:800,color:C.amb,letterSpacing:-1}}>{fmt(addSlotReceipt.amount,sym)}</div>
         </div>
         <div style={{padding:'12px 16px',display:'flex',flexDirection:'column',gap:10}}>
           {[
             {l:'N° Facture', v:addSlotReceipt.receiptNum},
             {l:'Membre', v:addSlotReceipt.memberName},
             {l:'Tours rattrapés', v:`${addSlotReceipt.versedCycles}`},
             {l:'Date', v:new Date(addSlotReceipt.date).toLocaleString('fr-FR',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'})},
           ].map(({l,v})=>(
             <div key={l} style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
               <span style={{fontSize:12,color:C.text2}}>{l}</span>
               <span style={{fontSize:13,fontWeight:600,color:C.text}}>{v}</span>
             </div>
           ))}
         </div>
         <div style={{margin:'0 16px',height:1,backgroundColor:C.grb}}/>
         <div style={{padding:'10px 16px 16px',textAlign:'center'}}>
           <div style={{fontSize:10,color:C.text2,letterSpacing:0.4}}>Powered by IZIsoft — Likelemba v1.0</div>
         </div>
       </div>
       <button onClick={async()=>{ if(addSlotReceiptRef.current) await printPDFElement(addSlotReceiptRef.current) }} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:C.bl,color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:700,cursor:'pointer'}}><Printer size={16}/> Imprimer la facture</button>
       <button onClick={async()=>{ if(addSlotReceiptRef.current) await shareDocPDF(addSlotReceiptRef.current,`facture-rattrapage-${addSlotReceipt.receiptNum}.pdf`,member.phone,`Facture de rattrapage — ${addSlotReceipt.memberName} — ${fmt(addSlotReceipt.amount,sym)}`) }} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:'#25D366',color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:700,cursor:'pointer'}}><Share2 size={16}/> Envoyer la facture (WhatsApp)</button>
       <button onClick={()=>setAddSlotReceipt(null)} style={{backgroundColor:C.gr,color:C.text2,border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:600,cursor:'pointer'}}>Terminer</button>
     </div>
   </div>
 )

 if(selectedPayment) return (
   <Recu receipt={selectedPayment} config={config} onBack={()=>setSelectedPayment(null)} onNew={()=>setSelectedPayment(null)} onDelete={onDeletePayment}/>
 )

 return (
 <>
 <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
   <div style={{backgroundColor:C.g,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px',display:'flex',alignItems:'center',gap:10}}>
     <BackBtn onClick={onBack}/>
     <div style={{flex:1}}>
       <div style={{color:'#fff',fontSize:17,fontWeight:700}}>{member.name}</div>
       <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginTop:2}}>{slots.length} place{slots.length>1?'s':''} · Tour{slots.length>1?'s':''} #{slots.map(s=>s.order).join(', #')}</div>
     </div>
     {!edit && <button onClick={()=>setEdit(true)} style={{background:'rgba(255,255,255,0.16)',border:'none',borderRadius:9,width:34,height:34,display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer'}}><Pencil size={15} color="#fff"/></button>}
   </div>

   <div style={{flex:1,overflowY:'auto',padding:16,paddingBottom:40,display:'flex',flexDirection:'column',gap:14}}>

     <div style={{backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:12,padding:14}}>
       <div style={{display:'flex',alignItems:'center',gap:12,marginBottom:edit?14:0}}>
         <Avatar name={member.name} size={48}/>
         {!edit && (
           <div style={{flex:1}}>
             <div style={{fontSize:15,fontWeight:700,color:C.text}}>{member.name}</div>
             <div style={{fontSize:12,color:C.text2,marginTop:2,display:'flex',alignItems:'center',gap:4}}>
               {member.phone ? <><Phone size={12}/> {member.phone}</> : 'Sans téléphone'}
             </div>
             {member.email && <div style={{fontSize:12,color:C.text2,marginTop:2,display:'flex',alignItems:'center',gap:4}}><Mail size={12}/> {member.email}</div>}
             {member.address && <div style={{fontSize:12,color:C.text2,marginTop:2}}>📍 {member.address}</div>}
             {member.travail && <div style={{fontSize:12,color:C.text2,marginTop:2}}>💼 {member.travail}</div>}
             {member.joinDate && <div style={{fontSize:12,color:C.text2,marginTop:2}}>📅 Adhésion : {fmtDate(member.joinDate)}</div>}
           </div>
         )}
         {!edit && <Badge label={isSorti?'Sorti':'Actif'} type={isSorti?'bad':'ok'}/>}
       </div>
       {edit && (
         <div style={{display:'flex',flexDirection:'column',gap:10}}>
           <div><label style={lbl}>Nom complet</label><input style={inp} value={form.name} onChange={e=>setForm(p=>({...p,name:e.target.value}))}/></div>
           <div><label style={lbl}>Téléphone</label><input style={inp} value={form.phone} onChange={e=>setForm(p=>({...p,phone:e.target.value}))}/></div>
           <div><label style={lbl}>Email</label><input style={inp} value={form.email} onChange={e=>setForm(p=>({...p,email:e.target.value}))}/></div>
           <div><label style={lbl}>Adresse</label><input style={inp} value={form.address} onChange={e=>setForm(p=>({...p,address:e.target.value}))}/></div>
           <div><label style={lbl}>Travail</label><input style={inp} value={form.travail} onChange={e=>setForm(p=>({...p,travail:e.target.value}))}/></div>
           <div><label style={lbl}>Date d'adhésion</label><SheetDate inp={inp} title="Date d'adhésion" value={form.joinDate} onChange={v=>setForm(p=>({...p,joinDate:v}))}/></div>
           <div style={{borderTop:`1px solid ${C.grb}`,marginTop:6,paddingTop:12,fontSize:13,fontWeight:700,color:C.text}}>Personne à contacter si introuvable</div>
           <div><label style={lbl}>Lien de parenté</label>
             <SheetSelect inp={inp} title="Relation du contact" placeholder="Sélectionner..." value={form.contactRelation} onChange={v=>setForm(p=>({...p,contactRelation:v}))} options={RELATIONS.map(r=>({value:r,label:r}))}/>
           </div>
           <div><label style={lbl}>Nom du contact</label><input style={inp} value={form.contactName} onChange={e=>setForm(p=>({...p,contactName:e.target.value}))}/></div>
           <div><label style={lbl}>Téléphone du contact</label><input style={inp} value={form.contactPhone} onChange={e=>setForm(p=>({...p,contactPhone:e.target.value}))}/></div>
           <div><label style={lbl}>Adresse du contact</label><input style={inp} value={form.contactAddress} onChange={e=>setForm(p=>({...p,contactAddress:e.target.value}))}/></div>
           <div><label style={lbl}>Travail du contact</label><input style={inp} value={form.contactTravail} onChange={e=>setForm(p=>({...p,contactTravail:e.target.value}))}/></div>
           <div><label style={lbl}>Email du contact</label><input style={inp} value={form.contactEmail} onChange={e=>setForm(p=>({...p,contactEmail:e.target.value}))}/></div>
           <div style={{display:'flex',gap:8,marginTop:4}}>
             <button onClick={()=>{setEdit(false);setForm({name:member.name,phone:member.phone||'',email:member.email||'',address:member.address||'',travail:member.travail||'',joinDate:member.joinDate||'',contactName:member.contact?.name||'',contactPhone:member.contact?.phone||'',contactEmail:member.contact?.email||'',contactAddress:member.contact?.address||'',contactTravail:member.contact?.travail||'',contactRelation:member.contact?.relation||''})}} style={{flex:1,padding:11,backgroundColor:C.gr,color:C.text2,border:'none',borderRadius:9,fontSize:13,fontWeight:600,cursor:'pointer'}}>Annuler</button>
             <button onClick={saveEdit} style={{flex:1,padding:11,backgroundColor:C.g,color:'#fff',border:'none',borderRadius:9,fontSize:13,fontWeight:700,cursor:'pointer'}}>Enregistrer</button>
           </div>
         </div>
       )}
     </div>

     <div>
       <div style={{fontSize:11,fontWeight:700,color:C.text2,textTransform:'uppercase',letterSpacing:0.5,marginBottom:8}}>Places dans la tontine</div>
       <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
         {slots.map(s=>(
           <div key={s.slotId||s.order} style={{backgroundColor:C.gl,borderRadius:8,padding:'8px 12px',display:'flex',alignItems:'center',gap:8}}>
             <div style={{fontSize:13,fontWeight:700,color:C.gd}}>Tour #{s.order}</div>
             {slots.length>1 && <button onClick={()=>doRemoveSlot(s.slotId)} style={{background:'none',border:'none',cursor:'pointer',display:'flex',alignItems:'center',padding:0}}><X size={13} color={C.gd}/></button>}
           </div>
         ))}
         <button onClick={doAddSlot} style={{backgroundColor:C.white,border:`1px dashed ${C.grb}`,borderRadius:8,padding:'8px 12px',display:'flex',alignItems:'center',gap:5,color:C.text2,fontSize:12,fontWeight:600,cursor:'pointer'}}>
           <Plus size={13}/> Place
         </button>
       </div>
     </div>

     {!edit && member.contact && (member.contact.name||member.contact.phone) && (
     <div>
       <div style={{fontSize:11,fontWeight:700,color:C.text2,textTransform:'uppercase',letterSpacing:0.5,marginBottom:8}}>Personne à contacter si introuvable</div>
       <div style={{backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:12,padding:14,display:'flex',flexDirection:'column',gap:4}}>
         <div style={{fontSize:14,fontWeight:700,color:C.text}}>{member.contact.name||'—'}{member.contact.relation&&<span style={{fontSize:11,fontWeight:600,color:C.gd,backgroundColor:C.gl,borderRadius:8,padding:'2px 8px',marginLeft:8}}>{member.contact.relation}</span>}</div>
         {member.contact.phone && <div style={{fontSize:12,color:C.text2,display:'flex',alignItems:'center',gap:4}}><Phone size={12}/> {member.contact.phone}</div>}
         {member.contact.email && <div style={{fontSize:12,color:C.text2,display:'flex',alignItems:'center',gap:4}}><Mail size={12}/> {member.contact.email}</div>}
         {member.contact.address && <div style={{fontSize:12,color:C.text2}}>📍 {member.contact.address}</div>}
         {member.contact.travail && <div style={{fontSize:12,color:C.text2}}>💼 {member.contact.travail}</div>}
       </div>
     </div>
     )}

     <div>
       <div style={{fontSize:11,fontWeight:700,color:C.text2,textTransform:'uppercase',letterSpacing:0.5,marginBottom:8}}>Historique des paiements</div>
       {history.length===0 && <div style={{backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:12,padding:16,textAlign:'center',color:C.text2,fontSize:12}}>Aucun paiement enregistré</div>}
       <div style={{display:'flex',flexDirection:'column',gap:6}}>
         {history.map(p=>(
           <div key={p.id} onClick={()=>setSelectedPayment(p)} style={{backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:10,padding:10,display:'flex',alignItems:'center',gap:8,cursor:'pointer'}}>
             <IconCircle icon={ReceiptText} bg={C.gl} fg={C.gd} size={28} iconSize={13}/>
             <div style={{flex:1}}>
               <div style={{fontSize:12.5,fontWeight:500,color:C.text}}>{TYPES_PAY.find(t=>t.key===p.type)?.label||p.type} · Cycle {p.cycle}</div>
               <div style={{fontSize:11,color:C.text2,marginTop:1}}>{fmtDate(p.date)} · {p.mode}</div>
             </div>
             <span style={{fontSize:13,fontWeight:700,color:C.g}}>{fmt(p.amount,sym)}</span>
           </div>
         ))}
       </div>
     </div>

     <div style={{display:'flex',flexDirection:'column',gap:8,marginTop:6}}>
       <button onClick={toggleSortie} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:isSorti?C.gl:C.ambl,color:isSorti?C.gd:C.ambd,border:'none',borderRadius:10,padding:12,fontSize:13,fontWeight:700,cursor:'pointer'}}>
         {isSorti ? <><UserPlus size={15}/> Réactiver ce membre</> : <><UserMinus size={15}/> Marquer comme sorti</>}
       </button>
       <button onClick={remove} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:C.rdl,color:C.rd,border:'none',borderRadius:10,padding:12,fontSize:13,fontWeight:700,cursor:'pointer'}}>
         <Trash2 size={15}/> Supprimer le membre
       </button>
     </div>
   </div>
 </div>
 {pendingSlotAction && <PinModal title={pendingSlotAction.type==='add'?"Confirmer l'ajout de place":"Confirmer la suppression de place"} sub="Entrez le PIN de la tontine" error={slotPinError} onClearError={()=>setSlotPinError('')} onConfirm={confirmSlotAction} onCancel={cancelSlotAction}/>}
 {catchupPlaceConfirm && <ConfirmModal title="Cotisation de rattrapage requise" message={`La tontine a déjà versé ${versedCycles} tour${versedCycles>1?'s':''}. Pour ajouter une place à ${member.name} maintenant, il/elle doit d'abord cotiser ${fmt(catchupAmount,sym)} (rattrapage des tours déjà passés).`} confirmLabel="Payer et ajouter la place" onConfirm={proceedAddSlotAfterCatchup} onCancel={()=>setCatchupPlaceConfirm(false)}/>}
 {removeDebtConfirm && <ConfirmModal title="Impossible de supprimer" message={`${member.name} a déjà reçu sa cagnotte : impossible de le supprimer. Il doit d'abord payer le solde restant (${fmt(debtAmount,sym)}) pour sortir de la tontine.`} confirmLabel="Continuer vers le paiement" danger onConfirm={proceedRemoveToDebt} onCancel={()=>setRemoveDebtConfirm(false)}/>}
 {sortDebtConfirm && <ConfirmModal title="Solde restant à payer" message={`${member.name} a déjà reçu sa cagnotte. Pour quitter la tontine, il/elle doit d'abord payer le solde des cotisations restantes : ${fmt(debtAmount,sym)} (${remainingCycles} cycle${remainingCycles>1?'s':''} restant${remainingCycles>1?'s':''}).`} confirmLabel="Payer et confirmer la sortie" danger onConfirm={confirmSortWithDebt} onCancel={()=>setSortDebtConfirm(false)}/>}
 {sortRefundConfirm && <ConfirmModal title="Remboursement à prévoir" message={`${member.name} n'a pas encore reçu sa cagnotte mais a déjà cotisé ${fmt(alreadyPaid,sym)}. Cet argent devra lui être remboursé par la tontine avant son tour normal. Confirmer la sortie ?`} confirmLabel="Confirmer la sortie" danger onConfirm={confirmSortWithRefund} onCancel={()=>setSortRefundConfirm(false)}/>}
 </>
 )
}

/* ---------------------------- Reçu ---------------------------- */

function Recu({receipt,config,onBack,onNew,onDelete}) {
 const sym=config.currency?.symbol||config.currency?.code||'F'
 const typeLabel=TYPES_PAY.find(t=>t.key===receipt.type)?.label||receipt.type
 const recuRef=useRef(null)
 const handlePrint=async()=>{ if(recuRef.current) await printPDFElement(recuRef.current) }
 const handleWhatsApp=async()=>{ if(recuRef.current) await shareViaPDF(recuRef.current,receipt,config.tontineName) }
 const [deleteConfirm,setDeleteConfirm]=useState(false)
 const [deletePinStep,setDeletePinStep]=useState(false)
 const [deletePinError,setDeletePinError]=useState('')
 const askDelete=()=>setDeleteConfirm(true)
 const proceedDelete=()=>{
 setDeleteConfirm(false)
 if(config.pin){ setDeletePinStep(true) } else { onDelete(receipt.id); onBack() }
 }
 const verifyDeletePin=(pin)=>{
 if(pin!==config.pin){ setDeletePinError('PIN incorrect'); return }
 setDeletePinStep(false)
 onDelete(receipt.id)
 onBack()
 }

 return (
 <div style={{flex:1,display:'flex',flexDirection:'column',backgroundColor:C.g}}>
 <div style={{padding:'calc(env(safe-area-inset-top) + 20px) 16px 12px',display:'flex',alignItems:'center',gap:10}}>
 <BackBtn onClick={onBack}/>
 <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Reçu de paiement</div>
 </div>
 <div style={{flex:1,overflowY:'auto',padding:'0 16px 96px'}}>
 <div ref={recuRef} style={{backgroundColor:C.white,borderRadius:16,overflow:'hidden'}}>
 <div style={{backgroundColor:C.g,padding:'20px 16px',textAlign:'center'}}>
 <div style={{margin:'0 auto',width:56}}><Logo src={config.logo} size={56} bg="#fff" radius={28} border/></div>
 <div style={{color:'#fff',fontSize:15,fontWeight:700,marginTop:10}}>{config.tontineName}</div>
 <div style={{color:'rgba(255,255,255,0.85)',fontSize:11,marginTop:4,letterSpacing:0.5}}>PAIEMENT ENREGISTRÉ</div>
 </div>
 <div style={{textAlign:'center',padding:'20px 16px 12px',borderBottom:'1px dashed '+C.grb}}>
 <div style={{fontSize:11,color:C.text2,marginBottom:4}}>Montant total</div>
 <div style={{fontSize:32,fontWeight:800,color:C.g,letterSpacing:-1}}>{fmt(receipt.amount,sym)}</div>
 {receipt.penalty>0&&<div style={{fontSize:11,color:C.amb,marginTop:4}}>dont {fmt(receipt.penalty,sym)} de pénalité</div>}
 </div>
 <div style={{padding:'12px 16px',display:'flex',flexDirection:'column',gap:10}}>
 {[
 {l:'N° Reçu', v:receipt.receiptNum},
 {l:'Type', v:typeLabel},
 {l:'Membre', v:receipt.memberName},
 ...(receipt.slotOrders&&receipt.slotOrders.length?[{l:"Tour(s)",v:receipt.slotOrders.map(o=>`#${o}`).join(', ')}]:receipt.slotOrder?[{l:'Tour',v:`#${receipt.slotOrder}`}]:[]),
 ...(receipt.cycle?[{l:'Cycle',v:`Cycle ${receipt.cycle}`}]:[]),
 {l:'Mode', v:receipt.mode},
 {l:'Date', v:fmtDate(receipt.date)},
 ...(receipt.createdAt?[{l:'Émis le',v:fmtDateTime(receipt.createdAt)}]:[]),
 ...(receipt.note?[{l:'Note',v:receipt.note}]:[]),
 ].map(({l,v})=>(
 <div key={l} style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
 <span style={{fontSize:12,color:C.text2}}>{l}</span>
 <span style={{fontSize:13,fontWeight:600,color:C.text,maxWidth:'60%',textAlign:'right'}}>{v}</span>
 </div>
 ))}
 </div>
 {receipt.lines&&receipt.lines.length>0&&(()=>{
 const th={padding:'8px 6px',color:C.gd,fontWeight:700,fontSize:11,textTransform:'uppercase',letterSpacing:0.4}
 const td={padding:'9px 6px',fontSize:13,color:C.text}
 return (
 <div style={{padding:'4px 16px 14px'}}>
 <table style={{width:'100%',borderCollapse:'collapse'}}>
 <thead>
 <tr style={{backgroundColor:C.gl}}>
 <th style={{...th,textAlign:'left',borderRadius:'8px 0 0 8px'}}>Cycle</th>
 {receipt.multiSlot&&<th style={{...th,textAlign:'left'}}>Tour</th>}
 <th style={{...th,textAlign:'center'}}>Statut</th>
 <th style={{...th,textAlign:'right',borderRadius:'0 8px 8px 0'}}>Montant</th>
 </tr>
 </thead>
 <tbody>
 {receipt.lines.map(l=>(
 <tr key={l.cycle+'-'+l.slotOrder} style={{borderBottom:`1px solid ${C.gr}`}}>
 <td style={{...td,fontWeight:700}}>{l.cycle}</td>
 {receipt.multiSlot&&<td style={td}>#{l.slotOrder}</td>}
 <td style={{...td,textAlign:'center'}}><span style={{fontSize:11,fontWeight:700,padding:'2px 8px',borderRadius:10,backgroundColor:l.full?C.gl:C.ambl,color:l.full?C.gd:C.ambd}}>{l.full?'Payé':'Partiel'}</span></td>
 <td style={{...td,textAlign:'right',fontWeight:700,whiteSpace:'nowrap'}}>{fmt(l.amount+(l.penalty||0),sym)}</td>
 </tr>
 ))}
 {(receipt.after||[]).map(a=>(
 <tr key={'r'+a.cycle+'-'+a.slotOrder} style={{borderBottom:`1px solid ${C.gr}`,backgroundColor:C.rdl}}>
 <td style={{...td,fontWeight:700,color:C.rd}}>{a.cycle}</td>
 {receipt.multiSlot&&<td style={{...td,color:C.rd}}>#{a.slotOrder}</td>}
 <td style={{...td,textAlign:'center'}}><span style={{fontSize:11,fontWeight:700,color:C.rd}}>Reste à payer</span></td>
 <td style={{...td,textAlign:'right',fontWeight:700,color:C.rd,whiteSpace:'nowrap'}}>{fmt(a.amount,sym)}</td>
 </tr>
 ))}
 </tbody>
 <tfoot>
 <tr style={{backgroundColor:C.gl}}>
 <td colSpan={receipt.multiSlot?3:2} style={{...td,fontWeight:800,color:C.gd,borderRadius:'8px 0 0 8px'}}>Total payé</td>
 <td style={{...td,textAlign:'right',fontWeight:800,color:C.g,fontSize:15,whiteSpace:'nowrap',borderRadius:'0 8px 8px 0'}}>{fmt(receipt.amount,sym)}</td>
 </tr>
 </tfoot>
 </table>
 </div>
 )
 })()}
 <div style={{margin:'0 16px',height:1,backgroundColor:C.grb}}/>
 <div style={{padding:'10px 16px 16px',textAlign:'center'}}>
 <div style={{fontSize:10,color:C.text2,letterSpacing:0.4}}>Powered by IZIsoft — Likelemba v1.0</div>
 </div>
 </div>
 <div style={{display:'flex',flexDirection:'column',gap:10,marginTop:16}}>
 <button onClick={handlePrint} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:C.white,color:C.g,border:'2px solid '+C.g,borderRadius:12,padding:13,fontSize:14,fontWeight:700,cursor:'pointer'}}><Printer size={16}/> Imprimer le reçu (PDF)</button>
 <button onClick={handleWhatsApp} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:'#25D366',color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:700,cursor:'pointer'}}><Share2 size={16}/> Envoyer sur WhatsApp</button>
 <button onClick={onNew} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:C.white,color:C.text2,border:'1px solid '+C.grb,borderRadius:12,padding:13,fontSize:14,fontWeight:600,cursor:'pointer'}}><Plus size={15}/> Nouveau paiement</button>
 {onDelete&&receipt.id&&(
 <button onClick={askDelete} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:'rgba(226,75,74,0.15)',color:'#fff',border:'1px solid rgba(255,255,255,0.4)',borderRadius:12,padding:13,fontSize:14,fontWeight:600,cursor:'pointer'}}><Trash2 size={15}/> Corriger / Supprimer ce paiement</button>
 )}
 <button onClick={onBack} style={{background:'none',border:'none',color:'rgba(255,255,255,0.8)',fontSize:13,cursor:'pointer',padding:8}}>Retour</button>
 </div>
 {deleteConfirm&&<ConfirmModal title="Supprimer ce paiement ?" message="Ce paiement sera retiré définitivement de l'historique et des cotisations du cycle. Cette action est irréversible." confirmLabel="Supprimer" danger onConfirm={proceedDelete} onCancel={()=>setDeleteConfirm(false)}/>}
 {deletePinStep&&<PinModal title="PIN requis" sub="Confirmez la suppression avec votre PIN" error={deletePinError} onClearError={()=>setDeletePinError('')} onConfirm={verifyDeletePin} onCancel={()=>{setDeletePinStep(false);setDeletePinError('')}}/>}
 </div>
 </div>
 )
}

/* ---------------------------- Paiement ---------------------------- */

function PayTable({lines,after,total,multi,sym}) {
 const th={padding:'8px 6px',color:C.gd,fontWeight:700,fontSize:11,textTransform:'uppercase',letterSpacing:0.4}
 const td={padding:'9px 6px',fontSize:13,color:C.text}
 return (
 <div style={{backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:10,overflow:'hidden'}}>
 <table style={{width:'100%',borderCollapse:'collapse'}}>
 <thead>
 <tr style={{backgroundColor:C.gl}}>
 <th style={{...th,textAlign:'left',paddingLeft:12}}>Cycle</th>
 {multi&&<th style={{...th,textAlign:'left'}}>Tour</th>}
 <th style={{...th,textAlign:'center'}}>Statut</th>
 <th style={{...th,textAlign:'right',paddingRight:12}}>Montant</th>
 </tr>
 </thead>
 <tbody>
 {lines.map(l=>(
 <tr key={l.cycle+'-'+l.slotOrder} style={{borderBottom:`1px solid ${C.gr}`}}>
 <td style={{...td,paddingLeft:12,fontWeight:700}}>{l.cycle}</td>
 {multi&&<td style={td}>#{l.slotOrder}</td>}
 <td style={{...td,textAlign:'center'}}><span style={{fontSize:11,fontWeight:700,padding:'2px 8px',borderRadius:10,backgroundColor:l.full?C.gl:C.ambl,color:l.full?C.gd:C.ambd}}>{l.full?'Payé':'Partiel'}</span></td>
 <td style={{...td,paddingRight:12,textAlign:'right',fontWeight:700,whiteSpace:'nowrap'}}>{fmt(l.amount+(l.penalty||0),sym)}</td>
 </tr>
 ))}
 {(after||[]).map(a=>(
 <tr key={'r'+a.cycle+'-'+a.slotOrder} style={{borderBottom:`1px solid ${C.gr}`,backgroundColor:C.rdl}}>
 <td style={{...td,paddingLeft:12,fontWeight:700,color:C.rd}}>{a.cycle}</td>
 {multi&&<td style={{...td,color:C.rd}}>#{a.slotOrder}</td>}
 <td style={{...td,textAlign:'center'}}><span style={{fontSize:11,fontWeight:700,color:C.rd}}>Reste à payer</span></td>
 <td style={{...td,paddingRight:12,textAlign:'right',fontWeight:700,color:C.rd,whiteSpace:'nowrap'}}>{fmt(a.amount,sym)}</td>
 </tr>
 ))}
 </tbody>
 <tfoot>
 <tr style={{backgroundColor:C.gl}}>
 <td colSpan={multi?3:2} style={{...td,paddingLeft:12,fontWeight:800,color:C.gd}}>Total payé</td>
 <td style={{...td,paddingRight:12,textAlign:'right',fontWeight:800,color:C.g,fontSize:15,whiteSpace:'nowrap'}}>{fmt(total,sym)}</td>
 </tr>
 </tfoot>
 </table>
 </div>
 )
}

export function PaiementScreen({config,members,payments,onSave,onSaveBatch,onBack,preselectMemberId}) {
 const sym=config.currency?.symbol||config.currency?.code||'F'
 const base=Number(config.cotisation||0)
 const currentCycle=config.currentCycle||1
 const penaltyRate=config.penaltyRate||0
 const penaltyUnit=Math.round(base*penaltyRate/100)
 const effCycle=effCycleOf(config)
 const nbCycles=Math.max(Number(config.nbSlots||config.nbMembers||0),effCycle)

 const [view,setView]=useState('form')
 const [receipt,setReceipt]=useState(null)
 const [form,setForm]=useState({memberId:preselectMemberId||'',amount:'',mode:'Espèces',date:new Date().toISOString().split('T')[0],note:'',withPenalty:false})
 const [errors,setErrors]=useState({})
 const [confirmOpen,setConfirmOpen]=useState(false)
 const f=patch=>{setForm(p=>({...p,...patch}));setErrors({})}

 const slotsOf=(m)=>[...(m.slots||[{order:m.order||1}])].sort((a,b)=>a.order-b.order)
 const remainingOf=(m)=>{let t=0;slotsOf(m).forEach(s=>{for(let c=1;c<=nbCycles;c++) t+=slotRemaining(payments,s.order,c,base)});return t}
 const activeMembers=members.filter(m=>m.status!=='sorti'&&remainingOf(m)>0)
 const member=members.find(m=>m.id===form.memberId)
 const memberSlots=member?slotsOf(member):[]
 const multi=memberSlots.length>1
 const A=Math.max(0,Math.round(Number(form.amount)||0))

 const allocate=(amt)=>{
 let left=Math.round(amt)
 const out=[]
 for(let c=1;c<=nbCycles&&left>0;c++){
 for(const s of memberSlots){
 if(left<=0) break
 const rem=slotRemaining(payments,s.order,c,base)
 if(rem>0){ const take=Math.min(rem,left); out.push({cycle:c,slotOrder:s.order,amount:take,full:take>=rem}); left-=take }
 }
 }
 return {lines:out,left}
 }
 const lateOf=(al)=>al.lines.filter(l=>l.cycle<effCycle).length
 let nPen=0
 if(form.withPenalty&&penaltyUnit>0&&member&&A>0){
 const lateMax=lateOf(allocate(A))
 for(let t=0;t<=lateMax;t++){ if(lateOf(allocate(A-penaltyUnit*t))>=t) nPen=t }
 }
 const alloc=member?allocate(A-penaltyUnit*nPen):{lines:[],left:0}
 let penLeft=nPen
 const lines=alloc.lines.map(l=>{ let pen=0; if(l.cycle<effCycle&&penLeft>0){ pen=penaltyUnit; penLeft-- } return {...l,penalty:pen} })
 const totalPaid=lines.reduce((t,l)=>t+l.amount+l.penalty,0)
 const penTotal=lines.reduce((t,l)=>t+l.penalty,0)
 const tooHigh=alloc.left>0
 const maxOk=A-alloc.left
 const after=[]
 if(member){ for(let c=1;c<=effCycle;c++){ memberSlots.forEach(s=>{ const got=lines.filter(l=>l.cycle===c&&l.slotOrder===s.order).reduce((t,l)=>t+l.amount,0); const rem=slotRemaining(payments,s.order,c,base)-got; if(rem>0) after.push({cycle:c,slotOrder:s.order,amount:rem}) }) } }
 const dueNow=member?(()=>{let t=0;for(let c=1;c<=effCycle;c++) memberSlots.forEach(s=>{t+=slotRemaining(payments,s.order,c,base)});return t})():0

 const validate=()=>{
 const e={}
 if(!form.memberId) e.memberId='Sélectionnez un membre.'
 if(!(A>0)) e.amount='Saisissez le montant reçu.'
 else if(tooHigh) e.amount=`Montant trop élevé. Maximum : ${fmt(maxOk,sym)}.`
 else if(lines.length===0) e.amount="Ce membre n'a rien à payer."
 setErrors(e)
 return Object.keys(e).length===0
 }
 const requestSubmit=()=>{ if(validate()) setConfirmOpen(true) }

 const submit=()=>{
 const receiptNum=genRec()
 const createdAt=nowISO()
 const newPayments=lines.map(l=>({id:genId(),type:'cotisation',memberId:form.memberId,memberName:member?.name||'',memberPhone:member?.phone||'',slotOrder:l.slotOrder,cycle:l.cycle,amount:l.amount+l.penalty,baseAmount:l.amount,penalty:l.penalty,partial:!l.full,mode:form.mode,date:form.date,note:form.note,receiptNum,createdAt}))
 onSaveBatch(newPayments)
 setReceipt({receiptNum,memberName:member?.name||'',amount:totalPaid,baseAmount:totalPaid-penTotal,penalty:penTotal,mode:form.mode,date:form.date,note:form.note,createdAt,type:'cotisation',lines,after,multiSlot:multi})
 setConfirmOpen(false); setView('recu')
 }

 const reset=()=>{setView('form');setReceipt(null);setForm({memberId:'',amount:'',mode:'Espèces',date:new Date().toISOString().split('T')[0],note:'',withPenalty:false});setErrors({})}

 if(view==='recu') return <Recu receipt={receipt} config={config} onBack={onBack} onNew={reset}/>

 const lbl={fontSize:12,fontWeight:600,color:C.text2,marginBottom:3,display:'block'}
 const inp={backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:8,padding:'10px 12px',fontSize:14,width:'100%',color:C.text,outline:'none',marginTop:4,boxSizing:'border-box',maxWidth:'100%'}
 const lineLabel=(l)=>`Cycle ${l.cycle}${multi?` · Tour #${l.slotOrder}`:''}`

 return (
 <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
 <div style={{backgroundColor:C.g,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px',display:'flex',alignItems:'center',gap:10}}>
 <BackBtn onClick={onBack}/>
 <div>
 <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Enregistrer un paiement</div>
 <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginTop:2}}>Cycle {currentCycle} · {fmt(base,sym)} par tour</div>
 </div>
 </div>
 <div style={{flex:1,overflowY:'auto',padding:16,paddingBottom:100,display:'flex',flexDirection:'column',gap:14}}>
 <div>
 <label style={lbl}>Membre *</label>
 <SheetSelect inp={errors.memberId?{...inp,border:`1px solid ${C.rd}`}:inp} title="Membre" placeholder="— Sélectionner un membre —" value={form.memberId} onChange={v=>f({memberId:v})} options={[...activeMembers].sort((a,b)=>(a.slots?.[0]?.order||a.order||0)-(b.slots?.[0]?.order||b.order||0)).map(m=>({value:m.id,label:`${m.name}${m.slots?.length>1?` (${m.slots.length} places)`:''}`}))}/>
 {errors.memberId&&<p style={{color:C.rd,fontSize:12,marginTop:4}}>{errors.memberId}</p>}
 </div>

 {member&&(
 <div style={{backgroundColor:C.gl,borderRadius:8,padding:'10px 12px',fontSize:12,color:C.gd,lineHeight:1.6}}>
 {memberSlots.length} place{multi?'s':''} · cotisation {fmt(base,sym)} par tour et par cycle<br/>
 Dû à ce jour (cycles 1 à {effCycle}) : <strong>{fmt(dueNow,sym)}</strong>
 </div>
 )}

 <div>
 <label style={lbl}>Montant reçu *</label>
 <input style={errors.amount?{...inp,border:`1px solid ${C.rd}`}:inp} type="number" inputMode="numeric" min="0" placeholder={`Ex: ${base*2}`} value={form.amount} onChange={e=>f({amount:e.target.value})}/>
 {errors.amount&&<p style={{color:C.rd,fontSize:12,marginTop:4}}>{errors.amount}</p>}
 </div>

 {penaltyRate>0&&member&&(
 <div style={{backgroundColor:C.ambl,borderRadius:8,padding:'10px 12px',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
 <div>
 <div style={{fontSize:13,color:C.ambd,fontWeight:600,display:'flex',alignItems:'center',gap:5}}><Percent size={13}/> Pénalité de retard ({penaltyRate}%)</div>
 <div style={{fontSize:11,color:C.amb,marginTop:2}}>+ {fmt(penaltyUnit,sym)} par cycle passé payé, déduit du montant reçu</div>
 </div>
 <Toggle on={form.withPenalty} onChange={()=>f({withPenalty:!form.withPenalty})}/>
 </div>
 )}

 {member&&A>0&&(
 <div>
 <div style={{fontSize:11,fontWeight:700,color:C.text2,textTransform:'uppercase',letterSpacing:0.5,marginBottom:6}}>Répartition automatique</div>
 <PayTable lines={lines} after={after} total={totalPaid} multi={multi} sym={sym}/>
 </div>
 )}

 <div style={{display:'flex',gap:8}}>
 <div style={{flex:1,minWidth:0}}>
 <label style={lbl}>Mode de paiement</label>
 <SheetSelect inp={inp} title="Mode de paiement" value={form.mode} onChange={v=>f({mode:v})} options={MODES.map(m=>({value:m,label:m}))}/>
 </div>
 <div style={{flex:1,minWidth:0}}>
 <label style={lbl}>Date</label>
 <SheetDate inp={inp} title="Date du paiement" value={form.date} onChange={v=>f({date:v})}/>
 </div>
 </div>

 <div>
 <label style={lbl}>Note (optionnel)</label>
 <input style={inp} type="text" placeholder="Ex: Paiement anticipé..." value={form.note} onChange={e=>f({note:e.target.value})}/>
 </div>

 <button onClick={requestSubmit} disabled={!member||!(A>0)}
 style={{backgroundColor:(!member||!(A>0))?C.grb:C.g,color:'#fff',border:'none',borderRadius:12,padding:14,fontSize:15,fontWeight:700,cursor:(!member||!(A>0))?'not-allowed':'pointer',opacity:(!member||!(A>0))?0.6:1,marginBottom:16}}>
 Enregistrer
 </button>
 </div>
 {confirmOpen && (
 <div style={{position:'fixed',inset:0,backgroundColor:'rgba(0,0,0,0.55)',zIndex:200,display:'flex',alignItems:'flex-end',justifyContent:'center'}}>
 <div style={{width:'100%',maxWidth:480,maxHeight:'90dvh',overflowY:'auto',backgroundColor:C.white,borderRadius:'20px 20px 0 0',padding:'22px 20px calc(env(safe-area-inset-bottom) + 20px)',boxSizing:'border-box'}}>
 <div style={{fontSize:16,fontWeight:700,color:C.text,marginBottom:14}}>Confirmer le paiement</div>
 <div style={{backgroundColor:C.bg,borderRadius:12,padding:'12px 14px',display:'flex',flexDirection:'column',gap:6,marginBottom:12}}>
 {[{l:'Membre',v:member?.name||''},{l:'Mode',v:form.mode},{l:'Date',v:fmtDate(form.date)}].map(({l,v})=>(
 <div key={l} style={{display:'flex',justifyContent:'space-between'}}>
 <span style={{fontSize:12,color:C.text2}}>{l}</span>
 <span style={{fontSize:13,fontWeight:700,color:C.text}}>{v}</span>
 </div>
 ))}
 </div>
 <div style={{marginBottom:18}}><PayTable lines={lines} after={after} total={totalPaid} multi={multi} sym={sym}/></div>
 <div style={{display:'flex',gap:10}}>
 <button onClick={()=>setConfirmOpen(false)} style={{flex:1,padding:13,backgroundColor:C.gr,color:C.text2,border:'none',borderRadius:10,fontSize:14,fontWeight:600,cursor:'pointer'}}>Annuler</button>
 <button onClick={submit} style={{flex:1,padding:13,backgroundColor:C.g,color:'#fff',border:'none',borderRadius:10,fontSize:14,fontWeight:700,cursor:'pointer'}}>Confirmer</button>
 </div>
 </div>
 </div>
 )}
 </div>
 )
}

/* ---------------------------- Impayés ---------------------------- */

export function ImpayesScreen({config,members,payments,payouts,onBack,onPay}) {
 const sym=config.currency?.symbol||config.currency?.code||'F'
 const currentCycle=config.currentCycle||1
 const nbSlots=config.nbSlots||config.nbMembers||members.length||1
 const closedSlots=new Set(payouts.map(p=>p.slotOrder||p.cycle))
 const activeSlots=Array.from({length:nbSlots},(_,i)=>i+1).filter(o=>!closedSlots.has(o))
 const paidSlots=completeSlots(payments,currentCycle,config.cotisation)
 const rep=buildReport(config,members,payments)
 const unpaid=[]
 rep.rows.forEach(r=>{
 const byOrder=new Map()
 r.cycles.filter(x=>x.late).forEach(x=>byOrder.set(x.order,(byOrder.get(x.order)||0)+1))
 byOrder.forEach((n,order)=>unpaid.push({order,member:r.m,late:n}))
 })
 unpaid.sort((x,y)=>x.order-y.order)
 return (
 <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
 <div style={{backgroundColor:C.amb,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px',display:'flex',alignItems:'center',gap:10}}>
 <BackBtn onClick={onBack}/>
 <div>
 <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Impayés</div>
 <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginTop:2}}>Cycle {currentCycle} · {unpaid.length} slot{unpaid.length>1?'s':''} en retard</div>
 {config.frequencyUnit && (()=>{const due=getNextDueDate(config);return due?<div style={{color:'rgba(255,255,255,0.85)',fontSize:11,marginTop:2}}>Prochaine échéance : {formatDueDate(due)}</div>:null})()}
 </div>
 </div>
 <div style={{flex:1,overflowY:'auto',padding:'12px 14px',paddingBottom:80,display:'flex',flexDirection:'column',gap:8}}>
 {unpaid.length===0&&(
 <div style={{backgroundColor:C.gl,borderRadius:12,border:`1px solid ${C.g}`,padding:20,textAlign:'center'}}>
 <CircleCheck size={38} color={C.g} style={{marginBottom:8}}/>
 <div style={{fontSize:14,fontWeight:700,color:C.gd}}>Tous les slots sont payés !</div>
 <div style={{fontSize:12,color:C.g2,marginTop:4}}>Cycle {currentCycle} complet</div>
 </div>
 )}
 {unpaid.map(({order,member})=>(
 <div key={order} style={{backgroundColor:C.white,borderRadius:12,border:`1px solid ${C.grb}`,padding:12}}>
 <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
 <div style={{display:'flex',alignItems:'center',gap:10}}>
 <IconCircle icon={TriangleAlert} bg={C.ambl} fg={C.ambd} size={36} iconSize={17}/>
 <div>
 <div style={{fontSize:14,fontWeight:600,color:C.text}}>{member?member.name:'— Non attribué —'}</div>
 <div style={{fontSize:11,color:C.text2,marginTop:2}}>Tour #{order} · Cycle {currentCycle} · {fmt(config.cotisation,sym)}</div>
 {member?.phone&&<div style={{fontSize:11,color:C.bl,marginTop:1,display:'flex',alignItems:'center',gap:4}}><Phone size={11}/> {member.phone}</div>}
 </div>
 </div>
 {member&&(
 <button onClick={()=>onPay(member)} style={{backgroundColor:C.g,color:'#fff',border:'none',borderRadius:8,padding:'6px 12px',fontSize:12,fontWeight:700,cursor:'pointer',flexShrink:0,display:'flex',alignItems:'center',gap:5}}>
 Payer <ChevronRight size={14}/>
 </button>
 )}
 </div>
 </div>
 ))}
 </div>
 </div>
 )
}

/* ---------------------------- Rapport ---------------------------- */

export function NotificationsScreen({config,members,payments,payouts,forcedAdvances=[],onBack,onPay,onVerser,inbox=null,onVote,onRead}) {
 const sym=config.currency?.symbol||config.currency?.code||'F'
 const currentCycle=config.currentCycle||1
 const nbSlots=config.nbSlots||config.nbMembers||members.length||1
 const cyclePayments=payments.filter(p=>p.cycle===currentCycle&&p.type==='cotisation')
 const paidSlotOrders=completeSlots(payments,currentCycle,config.cotisation)
 const closedSlots=new Set(payouts.map(p=>p.slotOrder||p.cycle))
 const activeSlots=Array.from({length:nbSlots},(_,i)=>i+1).filter(o=>!closedSlots.has(o))
 const unpaidSlots=tontineNotStarted(config)?[]:activeSlots.filter(o=>!paidSlotOrders.has(o))
 const unpaidMembersList=[...new Set(unpaidSlots.map(order=>members.find(m=>m.slots?m.slots.some(s=>s.order===order):m.order===order)?.id))].map(id=>members.find(m=>m.id===id)).filter(Boolean)
 const dueDate=config.frequencyUnit?getNextDueDate(config):null
 const cycleVerse=payouts.some(p=>p.cycle===currentCycle)
 const lateMembers=buildReport(config,members,payments).rows.filter(r=>r.lateCount>0).map(r=>r.m)

 const notifications=[]
 if(lateMembers.length>0){
 notifications.push({id:'retard',type:'retard',title:'Retard de cotisation',sub:`${lateMembers.length} membre(s) en retard`,icon:TriangleAlert,bg:C.rdl,fg:C.rd,members:lateMembers,cycle:currentCycle})
 }
 if(dueDate&&isDueTomorrow(dueDate)&&unpaidMembersList.length>0){
 notifications.push({id:'rappel',type:'rappel',title:'Rappel : demain dernier jour de paie',sub:`Échéance le ${formatDueDate(dueDate)} — Cycle ${currentCycle}`,icon:CalendarClock,bg:C.ambl,fg:C.ambd,members:unpaidMembersList,cycle:currentCycle})
 }
 if(!tontineNotStarted(config)&&dueDate&&isDueOneDayPassed(dueDate)&&!cycleVerse){
 notifications.push({id:'attente',type:'attente',title:'Versement en attente',sub:`La cagnotte du cycle ${currentCycle} n'a pas encore été versée`,icon:Banknote,bg:C.pur,fg:C.purd,cycle:currentCycle})
 }
 forcedAdvances.forEach(f=>{
 const fm=members.find(m=>m.id===f.memberId)
 notifications.push({id:'forced-'+f.id,type:'forced',title:'Versement en retard',sub:`Faute de cotisation de ${f.memberName} — Cycle ${f.cycle}`,icon:TriangleAlert,bg:C.rdl,fg:C.rd,members:fm?[fm]:[],cycle:f.cycle})
 })

 const remind=(m)=>{
 if(!m) return
 const digits=(m.phone||'').replace(/[^0-9]/g,'')
 const msg=`Bonjour ${m.name}, ceci est un message de rappel : votre cotisation pour la tontine "${config.tontineName}" (Cycle ${currentCycle}) est attendue${dueDate?` le ${formatDueDate(dueDate)}`:''}. Merci de régulariser dès que possible.\n\n${config.adminName||config.tontineName}`
 const url=digits?`https://wa.me/${digits}?text=${encodeURIComponent(msg)}`:`https://wa.me/?text=${encodeURIComponent(msg)}`
 window.open(url,'_blank')
 }

 return (
 <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
 <div style={{backgroundColor:C.gd,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px',display:'flex',alignItems:'center',gap:10}}>
 <BackBtn onClick={onBack}/>
 <div>
 <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Notifications</div>
 <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginTop:2}}>{notifications.length} notification{notifications.length>1?'s':''}</div>
 </div>
 </div>
 <div style={{flex:1,overflowY:'auto',padding:16,display:'flex',flexDirection:'column',gap:12}}>
 <InboxSection inbox={inbox} onVote={onVote} onRead={onRead}/>
 {notifications.length===0&&!inboxHas(inbox)&&<div style={{backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:12,padding:24,textAlign:'center',color:C.text2,fontSize:13}}>Aucune notification pour le moment.</div>}
 {notifications.map(n=>(
 <div key={n.id} style={{backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:12,padding:14}}>
 <div style={{display:'flex',gap:10,alignItems:'flex-start'}}>
 <IconCircle icon={n.icon} bg={n.bg} fg={n.fg} size={34} iconSize={16}/>
 <div style={{flex:1}}>
 <div style={{fontSize:13,fontWeight:700,color:C.text}}>{n.title}</div>
 <div style={{fontSize:12,color:C.text2,marginTop:2}}>{n.sub}</div>
 </div>
 </div>
 <div style={{display:'flex',flexDirection:'column',gap:8,marginTop:12}}>
 {(n.type==='retard'||n.type==='rappel'||n.type==='forced')&&(n.members||[]).map(m=>(
 <div key={m.id} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,backgroundColor:C.gr,borderRadius:8,padding:'8px 10px',flexWrap:'wrap'}}>
 <span style={{fontSize:12,color:C.text,fontWeight:600}}>{m.name}</span>
 <div style={{display:'flex',gap:6}}>
 <button onClick={()=>remind(m)} style={{display:'flex',alignItems:'center',gap:4,backgroundColor:'#25D366',color:'#fff',border:'none',borderRadius:6,padding:'5px 8px',fontSize:11,fontWeight:700,cursor:'pointer'}}><Share2 size={11}/> Rappeler</button>
 <button onClick={()=>onPay&&onPay(m.id)} style={{backgroundColor:C.g,color:'#fff',border:'none',borderRadius:6,padding:'5px 8px',fontSize:11,fontWeight:700,cursor:'pointer'}}>Payer</button>
 </div>
 </div>
 ))}
 {n.type==='attente'&&(
 <button onClick={()=>onVerser&&onVerser()} style={{display:'flex',alignItems:'center',gap:6,backgroundColor:C.gd,color:'#fff',border:'none',borderRadius:8,padding:'8px 12px',fontSize:12,fontWeight:700,cursor:'pointer'}}><Banknote size={13}/> Verser la cagnotte</button>
 )}
 </div>
 </div>
 ))}
 </div>
 </div>
 )
}

const fdShort=(d)=>d?new Date(d).toLocaleDateString('fr-FR',{day:'2-digit',month:'short',year:'numeric'}):''
const safeName=(s)=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'').toLowerCase()||'membre'

function buildReport(config,members,payments){
 const cot=Number(config.cotisation||0)
 const currentCycle=config.currentCycle||1
 const effCycle=effCycleOf(config)
 const nbCycles=Math.max(Number(config.nbSlots||config.nbMembers||0),effCycle)
 const started=!tontineNotStarted(config)
 const today0=new Date(); today0.setHours(0,0,0,0)
 let calLate=0
 for(let c=1;c<=nbCycles;c++){ const d=getCycleDueDate(config,c); if(!d||d>=today0) break; calLate=c }
 const lateLimit=started?Math.max(calLate,currentCycle-1):0
 const rows=members.filter(m=>m.status!=='sorti').map(m=>{
 const slots=[...(m.slots||[{order:m.order||1}])].sort((a,b)=>a.order-b.order)
 const pays=payments.filter(p=>p.type==='cotisation'&&p.memberId===m.id)
 const received=pays.reduce((t,p)=>t+(Number(p.amount)||0),0)
 const cycles=[]
 let paid=0,rest=0,lateOwed=0,lateCount=0,futureRest=0
 for(let c=1;c<=nbCycles;c++){
 slots.forEach(s=>{
 const got=slotPaidAmount(payments,s.order,c)
 const rem=Math.max(0,cot-got)
 const late=started&&c<=lateLimit&&rem>0
 cycles.push({cycle:c,order:s.order,got,rem,late})
 paid+=got
 rest+=rem
 if(late){lateOwed+=rem;lateCount++}
 if(c>effCycle) futureRest+=rem
 })
 }
 const totalDue=nbCycles*slots.length*cot
 const nowDone=slots.every(s=>isSlotComplete(payments,s.order,currentCycle,config.cotisation))
 const nowAmount=slots.reduce((t,s)=>t+slotPaidAmount(payments,s.order,currentCycle),0)
 const groups=new Map()
 pays.forEach(p=>{
 const key=p.receiptNum||p.id
 if(!groups.has(key)) groups.set(key,{key,date:p.date,mode:p.mode,receiptNum:p.receiptNum,total:0,lines:[]})
 const g=groups.get(key)
 g.total+=Number(p.amount)||0
 g.lines.push({cycle:p.cycle,order:p.slotOrder,amount:payBase(p),penalty:Number(p.penalty)||0,partial:!!p.partial})
 })
 const tx=[...groups.values()].map(g=>({...g,lines:g.lines.sort((a,b)=>a.cycle-b.cycle||a.order-b.order)})).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')))
 return {m,slots,received,paid,rest,futureRest,totalDue,pct:totalDue>0?Math.min(100,paid*100/totalDue):0,lateOwed,lateCount,lateCycles:[...new Set(cycles.filter(x=>x.late).map(x=>x.cycle))],cycles,nowDone,nowAmount,tx}
 })
 return {cot,currentCycle,effCycle,nbCycles,started,rows}
}

const docTh={padding:'7px 8px',fontSize:11,fontWeight:700,color:C.gd,textTransform:'uppercase',letterSpacing:0.4,textAlign:'left',backgroundColor:C.gl}
const docTd={padding:'7px 8px',fontSize:12,color:C.text,borderBottom:`1px solid ${C.gr}`}

function DocShell({config,title,sub,width,innerRef,children}) {
 return (
 <div ref={innerRef} style={{width,backgroundColor:C.white,color:C.text}}>
 <div style={{backgroundColor:C.g,padding:'18px 16px',textAlign:'center'}}>
 <div style={{margin:'0 auto',width:48}}><Logo src={config.logo} size={48} bg="#fff" radius={24} border/></div>
 <div style={{color:'#fff',fontSize:15,fontWeight:700,marginTop:8}}>{config.tontineName}</div>
 <div style={{color:'rgba(255,255,255,0.85)',fontSize:11,marginTop:3,letterSpacing:0.5,textTransform:'uppercase'}}>{title}</div>
 </div>
 <div style={{padding:'12px 16px 0',fontSize:11,color:C.text2}}>{sub}</div>
 <div style={{padding:'10px 16px 16px'}}>{children}</div>
 <div style={{padding:'0 16px 14px',textAlign:'center',fontSize:10,color:C.text2}}>Powered by IZIsoft — Likelemba</div>
 </div>
 )
}

function DocListe({kind,data,config,sym,innerRef}) {
 const today=fdShort(new Date().toISOString())
 let title='',cols=[],body=[],total=null
 if(kind==='payes'){
 const list=data.rows.filter(r=>r.nowDone)
 title=`Membres à jour — Cycle ${data.currentCycle}`
 cols=['Membre','Places','Montant du cycle']
 body=list.map(r=>[r.m.name,String(r.slots.length),fmt(r.nowAmount,sym)])
 total=['Total',String(list.length)+' membre(s)',fmt(list.reduce((t,r)=>t+r.nowAmount,0),sym)]
 } else if(kind==='contrib'){
 title='Contributions par personne'
 cols=['Membre','Versé','Reste jusqu’à la fin']
 body=data.rows.map(r=>[r.m.name+(r.slots.length>1?` (${r.slots.length} places)`:''),fmt(r.paid,sym),fmt(r.rest,sym)])
 total=['Total',fmt(data.rows.reduce((t,r)=>t+r.paid,0),sym),fmt(data.rows.reduce((t,r)=>t+r.rest,0),sym)]
 } else {
 const list=data.rows.filter(r=>r.lateCount>0)
 title='Membres en retard'
 cols=['Membre','Cycles en retard','Montant dû']
 body=list.map(r=>[r.m.name,[...new Set(r.cycles.filter(x=>x.late).map(x=>x.cycle))].join(', '),fmt(r.lateOwed,sym)])
 total=['Total',String(list.length)+' membre(s)',fmt(list.reduce((t,r)=>t+r.lateOwed,0),sym)]
 }
 return (
 <DocShell config={config} title={title} sub={`Édité le ${today} · Cycle ${data.currentCycle}/${data.nbCycles}`} width={560} innerRef={innerRef}>
 <table style={{width:'100%',borderCollapse:'collapse'}}>
 <thead><tr>{cols.map((c,i)=><th key={c} style={{...docTh,textAlign:i===0?'left':'right'}}>{c}</th>)}</tr></thead>
 <tbody>
 {body.map((r,ri)=>(<tr key={ri}>{r.map((v,i)=><td key={i} style={{...docTd,textAlign:i===0?'left':'right',fontWeight:i===0?700:400}}>{v}</td>)}</tr>))}
 {body.length===0&&<tr><td colSpan={3} style={{...docTd,color:C.text2}}>Aucun membre.</td></tr>}
 </tbody>
 {total&&<tfoot><tr>{total.map((v,i)=><td key={i} style={{padding:'8px',fontSize:12,fontWeight:800,color:C.gd,backgroundColor:C.gl,textAlign:i===0?'left':'right'}}>{v}</td>)}</tr></tfoot>}
 </table>
 </DocShell>
 )
}


function DocMembre({r,data,config,sym,innerRef}) {
 const multi=r.slots.length>1
 const shown=r.cycles.filter(x=>x.got>0||x.late)
 const summary=[
 ['Membre',r.m.name],
 ['Places',String(r.slots.length)],
 ['Total versé',fmt(r.received,sym)],
 ['Reste à payer jusqu’à la fin',fmt(r.rest,sym)],
 ['Retard actuel',r.lateOwed>0?fmt(r.lateOwed,sym):'Aucun'],
 ]
 return (
 <DocShell config={config} title="Relevé de contributions" sub={`Édité le ${fdShort(new Date().toISOString())} · Cycle ${data.currentCycle}/${data.nbCycles}`} width={360} innerRef={innerRef}>
 <div style={{display:'flex',flexDirection:'column',gap:6,marginBottom:14}}>
 {summary.map(([k,v])=>(
 <div key={k} style={{display:'flex',justifyContent:'space-between'}}>
 <span style={{fontSize:12,color:C.text2}}>{k}</span>
 <span style={{fontSize:12,fontWeight:700,color:C.text}}>{v}</span>
 </div>
 ))}
 </div>
 <div style={{fontSize:11,fontWeight:700,color:C.gd,textTransform:'uppercase',letterSpacing:0.4,marginBottom:6}}>Paiements reçus</div>
 <table style={{width:'100%',borderCollapse:'collapse',marginBottom:14}}>
 <thead><tr><th style={docTh}>Date</th><th style={docTh}>Mode</th><th style={{...docTh,textAlign:'right'}}>Montant</th></tr></thead>
 <tbody>
 {r.tx.map(g=>(
 <tr key={g.key}>
 <td style={docTd}>{fdShort(g.date)}</td>
 <td style={docTd}>{g.mode}</td>
 <td style={{...docTd,textAlign:'right',fontWeight:700}}>{fmt(g.total,sym)}</td>
 </tr>
 ))}
 {r.tx.length===0&&<tr><td colSpan={3} style={{...docTd,color:C.text2}}>Aucun paiement.</td></tr>}
 </tbody>
 <tfoot><tr>
 <td colSpan={2} style={{padding:'8px',fontSize:12,fontWeight:800,color:C.gd,backgroundColor:C.gl}}>Total versé</td>
 <td style={{padding:'8px',fontSize:12,fontWeight:800,color:C.g,backgroundColor:C.gl,textAlign:'right'}}>{fmt(r.received,sym)}</td>
 </tr></tfoot>
 </table>
 {shown.length>0&&(<>
 <div style={{fontSize:11,fontWeight:700,color:C.gd,textTransform:'uppercase',letterSpacing:0.4,marginBottom:6}}>Détail par cycle</div>
 <table style={{width:'100%',borderCollapse:'collapse'}}>
 <thead><tr><th style={docTh}>Cycle</th>{multi&&<th style={docTh}>Tour</th>}<th style={{...docTh,textAlign:'right'}}>Versé</th><th style={{...docTh,textAlign:'right'}}>Reste</th></tr></thead>
 <tbody>
 {shown.map(x=>(
 <tr key={x.cycle+'-'+x.order}>
 <td style={docTd}>{x.cycle}</td>
 {multi&&<td style={docTd}>#{x.order}</td>}
 <td style={{...docTd,textAlign:'right'}}>{fmt(x.got,sym)}</td>
 <td style={{...docTd,textAlign:'right',color:x.rem>0?C.rd:C.text,fontWeight:x.rem>0?700:400}}>{x.rem>0?fmt(x.rem,sym):'—'}</td>
 </tr>
 ))}
 </tbody>
 </table>
 </>)}
 {r.futureRest>0&&<div style={{fontSize:11,color:C.text2,marginTop:10}}>Cycles à venir : {fmt(r.futureRest,sym)} restent à verser jusqu’à la fin de la tontine.</div>}
 </DocShell>
 )
}


function DocEvolution({data,config,sym,innerRef,payouts=[]}) {
 const CH=10, RP=10
 const PW=1000, PH=Math.round(1000*595.28/841.89)
 const cyc=Array.from({length:data.nbCycles},(_,i)=>i+1)
 const chunks=[]
 for(let i=0;i<cyc.length;i+=CH) chunks.push(cyc.slice(i,i+CH))
 const num=(x)=>Number(x||0).toLocaleString('fr-FR')
 const sd=(iso)=>iso?new Date(iso).toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit'}):''
 const dueTxt=(c)=>{const d=getCycleDueDate(config,c);return d?d.toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit',year:'2-digit'}):''}
 const paidIn=(r,c)=>r.cycles.filter(x=>x.cycle===c).reduce((t,x)=>t+x.got,0)
 const dueOf=(r)=>r.slots.length*data.cot
 const stOf=(r,c)=>{const p=paidIn(r,c);const d=dueOf(r);if(d>0&&p>=d) return 'ok';if(p>0) return 'partial';if(r.cycles.some(x=>x.cycle===c&&x.late)) return 'late';return (c===data.effCycle&&d>0)?'today':'future'}
 const paidDate=(r,c)=>{let d='';r.tx.forEach(g=>g.lines.forEach(l=>{if(l.cycle===c&&g.date&&g.date>d) d=g.date}));return d}
 const short=(s)=>{const t=String(s||'');return t.length>24?t.slice(0,23)+'…':t}
 const th={padding:'6px 3px',fontSize:10,fontWeight:700,color:C.gd,backgroundColor:C.gl,textAlign:'center',borderLeft:`1px solid ${C.white}`}
 const cellBg=(st)=>st==='ok'?C.gl:st==='partial'?C.ambl:st==='late'?C.rdl:st==='today'?'#E6F1FB':'transparent'
 const td=(st)=>({padding:'5px 3px',textAlign:'center',fontSize:11,borderBottom:`1px solid ${C.gr}`,borderLeft:`1px solid ${C.gr}`,backgroundColor:cellBg(st)})
 const nameTd={padding:'5px 6px',borderBottom:`1px solid ${C.gr}`}
 const startTxt=config.startDate?fdShort(config.startDate):(config.createdAt?fdShort(config.createdAt)+' (création)':'non définie')
 const totalPaid=data.rows.reduce((t,r)=>t+r.paid,0)
 const totalRest=data.rows.reduce((t,r)=>t+r.rest,0)
 const servedBy=new Map()
 payouts.forEach(py=>{ if(py&&py.cycle!=null) servedBy.set(Number(py.cycle),py) })
 const servedList=[...servedBy.values()].sort((a,b)=>a.cycle-b.cycle)
 const subTxt=`Début : ${startTxt} · Cotisation : ${num(data.cot)} ${sym} par place et par tour · ${config.frequency||''} · Tour du jour : ${data.effCycle}/${data.nbCycles} · Édité le ${fdShort(new Date().toISOString())}`
 const page=(key,children)=>(
 <div key={key} data-pdf-page="1" style={{width:PW,height:PH,overflow:'hidden',backgroundColor:C.white}}>
 <DocShell config={config} title="Évolution de contribution" sub={subTxt} width={PW}>{children}</DocShell>
 </div>
 )
 const legend=<div style={{fontSize:10,color:C.text2,marginBottom:8}}>Montants en {sym}. Vert : payé · Violet : tour déjà servi · Orange : partiel · Bleu : tour du jour à payer · Rouge : en retard · Vide : à venir. La date sous un montant est celle du paiement.</div>
 const rowChunks=[]
 for(let i=0;i<data.rows.length;i+=RP) rowChunks.push(data.rows.slice(i,i+RP))
 if(!rowChunks.length) rowChunks.push([])
 const pages=[]
 chunks.forEach((cols,ci)=>{
 const last=ci===chunks.length-1
 rowChunks.forEach((rs,ri)=>{
 const lastR=ri===rowChunks.length-1
 pages.push(page(`p${ci}-${ri}`,<>
 {legend}
 <div style={{fontSize:11,fontWeight:700,color:C.gd,marginBottom:4}}>Tours {cols[0]} à {cols[cols.length-1]}{rowChunks.length>1?` · membres ${ri*RP+1} à ${ri*RP+rs.length}`:''}</div>
 <table style={{width:'100%',borderCollapse:'collapse'}}>
 <thead>
 <tr>
 <th style={{...th,textAlign:'left',padding:'6px 6px'}}>Membre</th>
 {cols.map(c=>(
 <th key={c} style={{...th,backgroundColor:servedBy.has(c)?C.purd:c===data.effCycle?C.g:C.gl,color:(servedBy.has(c)||c===data.effCycle)?'#fff':C.gd}}>
 <div>Tour {c}</div>
 <div style={{fontSize:9,fontWeight:400}}>{dueTxt(c)}</div>
 {servedBy.has(c)&&<div style={{fontSize:9,fontWeight:700}}>Servi {sd(servedBy.get(c).date)}</div>}
 </th>
 ))}
 {last&&<th style={th}>Total versé</th>}
 {last&&<th style={th}>Reste</th>}
 </tr>
 </thead>
 <tbody>
 {rs.map(r=>(
 <tr key={r.m.id}>
 <td style={nameTd}>
 <div style={{fontSize:12,fontWeight:700,color:C.text}}>{short(r.m.name)}</div>
 <div style={{fontSize:9,color:C.text2}}>{r.slots.length>1?'Places':'Place'} {r.slots.map(s=>'#'+s.order).join(', ')}</div>
 </td>
 {cols.map(c=>{
 const st=stOf(r,c)
 const p=paidIn(r,c)
 const okColor=servedBy.has(c)?C.purd:C.gd
 return (
 <td key={c} style={st==='ok'&&servedBy.has(c)?{...td(st),backgroundColor:C.pur}:td(st)}>
 {st==='ok'&&<><div style={{fontWeight:800,color:okColor}}>{num(p)}</div><div style={{fontSize:9,color:C.text2}}>{sd(paidDate(r,c))}</div></>}
 {st==='partial'&&<><div style={{fontWeight:800,color:C.ambd}}>{num(p)}</div><div style={{fontSize:9,color:C.ambd}}>reste {num(dueOf(r)-p)}</div></>}
 {st==='late'&&<div style={{fontWeight:700,color:C.rd}}>—</div>}
 </td>
 )
 })}
 {last&&<td style={{...td('none'),fontWeight:800,color:C.g}}>{num(r.paid)}</td>}
 {last&&<td style={{...td('none'),fontWeight:700,color:r.rest>0?C.text:C.g}}>{num(r.rest)}</td>}
 </tr>
 ))}
 </tbody>
 {lastR&&<tfoot>
 <tr>
 <td style={{padding:'6px',fontSize:11,fontWeight:800,color:C.gd,backgroundColor:C.gl}}>Total par tour</td>
 {cols.map(c=>(
 <td key={c} style={{padding:'6px 3px',fontSize:11,fontWeight:800,color:C.gd,backgroundColor:C.gl,textAlign:'center',borderLeft:`1px solid ${C.white}`}}>{num(data.rows.reduce((t,r)=>t+paidIn(r,c),0))}</td>
 ))}
 {last&&<td style={{padding:'6px 3px',fontSize:11,fontWeight:800,color:C.g,backgroundColor:C.gl,textAlign:'center',borderLeft:`1px solid ${C.white}`}}>{num(totalPaid)}</td>}
 {last&&<td style={{padding:'6px 3px',fontSize:11,fontWeight:800,color:C.gd,backgroundColor:C.gl,textAlign:'center',borderLeft:`1px solid ${C.white}`}}>{num(totalRest)}</td>}
 </tr>
 </tfoot>}
 </table>
 </>))
 })
 })
 pages.push(page('served',<>
 <div style={{fontSize:12,fontWeight:700,color:C.purd,marginBottom:6}}>Tours déjà servis ({servedList.length}/{data.nbCycles})</div>
 <table style={{width:'100%',borderCollapse:'collapse'}}>
 <thead><tr>
 <th style={{...th,textAlign:'left',padding:'6px 6px',backgroundColor:C.pur,color:C.purd}}>Tour</th>
 <th style={{...th,textAlign:'left',backgroundColor:C.pur,color:C.purd}}>Bénéficiaire</th>
 <th style={{...th,backgroundColor:C.pur,color:C.purd}}>Place</th>
 <th style={{...th,backgroundColor:C.pur,color:C.purd}}>Date du versement</th>
 <th style={{...th,textAlign:'right',backgroundColor:C.pur,color:C.purd}}>Montant versé</th>
 </tr></thead>
 <tbody>
 {servedList.map(py=>(
 <tr key={py.cycle}>
 <td style={{...nameTd,fontWeight:700,fontSize:12}}>Tour {py.cycle}</td>
 <td style={{...nameTd,fontSize:12}}>{short(py.memberName||((data.rows.find(r=>r.m.id===py.memberId)||{m:{}}).m.name)||'—')}</td>
 <td style={{...nameTd,fontSize:12,textAlign:'center'}}>{py.slotOrder?'#'+py.slotOrder:'—'}</td>
 <td style={{...nameTd,fontSize:12,textAlign:'center'}}>{py.date?fdShort(py.date):'—'}</td>
 <td style={{...nameTd,fontSize:12,fontWeight:800,color:C.purd,textAlign:'right'}}>{num(py.amount)} {sym}</td>
 </tr>
 ))}
 {servedList.length===0&&<tr><td colSpan={5} style={{...nameTd,fontSize:12,color:C.text2}}>Aucun tour servi pour l’instant.</td></tr>}
 </tbody>
 {servedList.length>0&&<tfoot><tr>
 <td colSpan={4} style={{padding:'6px',fontSize:11,fontWeight:800,color:C.purd,backgroundColor:C.pur}}>Total versé</td>
 <td style={{padding:'6px',fontSize:11,fontWeight:800,color:C.purd,backgroundColor:C.pur,textAlign:'right'}}>{num(servedList.reduce((t,py)=>t+(Number(py.amount)||0),0))} {sym}</td>
 </tr></tfoot>}
 </table>
 </>))
 return <div ref={innerRef} style={{width:PW,backgroundColor:C.white}}>{pages}</div>
}

function RapportListes({config,members,payments,payouts=[]}) {
 const sym=config.currency?.symbol||config.currency?.code||'F'
 const data=buildReport(config,members,payments)
 const [tab,setTab]=useState('payes')
 const [open,setOpen]=useState(null)
 const [job,setJob]=useState(null)
 const docRef=useRef(null)
 const paidRows=data.rows.filter(r=>r.nowDone)
 const lateRows=data.rows.filter(r=>r.lateCount>0)
 const busy=!!job
 const labels={payes:'Membres à jour',contrib:'Contributions par personne',retards:'Membres en retard',evolution:'Évolution de contribution'}

 useEffect(()=>{
 if(!job) return
 let alive=true
 const tm=setTimeout(async()=>{
 try{
 const el=docRef.current
 if(el){
 const isM=job.kind==='membre'
 const r=isM?data.rows.find(x=>x.m.id===job.id):null
 const opts=isM?undefined:(job.kind==='evolution'?{width:841.89,minHeight:595.28}:{width:595.28,minHeight:841.89})
 const fname=isM?`releve-${safeName(r&&r.m.name)}.pdf`:`${safeName(labels[job.kind])}-${safeName(config.tontineName)}.pdf`
 const text=isM?`Bonjour ${r?r.m.name:''}, voici votre relevé de contributions — ${config.tontineName}.`:`${config.tontineName} — ${labels[job.kind]}`
 if(job.action==='print') await printPDFElement(el,opts)
 else await shareDocPDF(el,fname,isM?((r&&r.m.phone)||''):'',text,opts)
 }
 }catch(e){ console.error('Rapport PDF',e) }
 if(alive) setJob(null)
 },120)
 return ()=>{alive=false;clearTimeout(tm)}
 },[job]) // eslint-disable-line react-hooks/exhaustive-deps

 const card={backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:12,padding:12}
 const chip=(on)=>({padding:'6px 14px',borderRadius:20,border:`1px solid ${on?C.g:C.grb}`,backgroundColor:on?C.gl:C.white,color:on?C.gd:C.text2,fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'})
 const pBtn={flex:1,display:'flex',alignItems:'center',justifyContent:'center',gap:6,backgroundColor:C.g,color:'#fff',border:'none',borderRadius:8,padding:'9px 10px',fontSize:12,fontWeight:700,cursor:busy?'wait':'pointer',opacity:busy?0.6:1,fontFamily:'inherit'}
 const wBtn={...pBtn,backgroundColor:'#25D366'}
 const sub={fontSize:11,fontWeight:700,color:C.text2,textTransform:'uppercase',letterSpacing:0.5}

 const btns=(kind,id)=>(
 <div style={{display:'flex',gap:8,marginTop:10}}>
 <button disabled={busy} onClick={()=>setJob({kind,id,action:'print'})} style={pBtn}><Printer size={14}/> Imprimer</button>
 <button disabled={busy} onClick={()=>setJob({kind,id,action:'share'})} style={wBtn}><Share2 size={14}/> Envoyer</button>
 </div>
 )

 const detail=(r,mode)=>(
 <div style={{borderTop:`1px solid ${C.gr}`,marginTop:10,paddingTop:10,display:'flex',flexDirection:'column',gap:8}}>
 {mode==='contrib'&&(<>
 <div style={sub}>Paiements reçus</div>
 {r.tx.length===0&&<div style={{fontSize:12,color:C.text2}}>Aucun paiement enregistré.</div>}
 {r.tx.map(g=>(
 <div key={g.key} style={{backgroundColor:C.gr,borderRadius:8,padding:'8px 10px'}}>
 <div style={{display:'flex',justifyContent:'space-between'}}>
 <span style={{fontSize:13,fontWeight:800,color:C.g}}>{fmt(g.total,sym)}</span>
 <span style={{fontSize:11,color:C.text2}}>{fdShort(g.date)} · {g.mode}</span>
 </div>
 <div style={{fontSize:11,color:C.text2,marginTop:3}}>{g.lines.map(l=>`Cycle ${l.cycle}${r.slots.length>1?` · Tour #${l.order}`:''} : ${fmt(l.amount+l.penalty,sym)}${l.partial?' (partiel)':''}`).join('  ·  ')}</div>
 </div>
 ))}
 <div style={{fontSize:12,color:C.text}}>Reste à verser jusqu’à la fin : <strong>{fmt(r.rest,sym)}</strong></div>
 </>)}
 {mode==='retard'&&(<>
 <div style={sub}>Cycles en retard</div>
 {r.cycles.filter(x=>x.late).map(x=>(
 <div key={x.cycle+'-'+x.order} style={{display:'flex',justifyContent:'space-between',backgroundColor:C.rdl,borderRadius:8,padding:'8px 10px',fontSize:12}}>
 <span style={{color:C.rd,fontWeight:700}}>Cycle {x.cycle}{r.slots.length>1?` · Tour #${x.order}`:''}</span>
 <span style={{color:C.rd,fontWeight:700}}>{fmt(x.rem,sym)}{x.got>0?` (déjà ${fmt(x.got,sym)})`:''}</span>
 </div>
 ))}
 </>)}
 {btns('membre',r.m.id)}
 <div style={{fontSize:10,color:C.text2,textAlign:'center'}}>Relevé personnel : tous les paiements de {r.m.name}</div>
 </div>
 )

 const row=(r,right,sub2,mode)=>(
 <div key={r.m.id} style={{borderTop:`1px solid ${C.gr}`,padding:'10px 0'}}>
 <div onClick={()=>setOpen(open===r.m.id?null:r.m.id)} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,cursor:'pointer'}}>
 <div style={{minWidth:0}}>
 <div style={{fontSize:13,fontWeight:700,color:C.text}}>{r.m.name}{r.slots.length>1?` · ${r.slots.length} places`:''}</div>
 <div style={{fontSize:11,color:C.text2,marginTop:2}}>{sub2}</div>
 </div>
 <div style={{display:'flex',alignItems:'center',gap:6,flexShrink:0}}>
 {right}
 <ChevronRight size={15} color={C.text2} style={{transition:'transform .2s',transform:open===r.m.id?'rotate(90deg)':'none'}}/>
 </div>
 </div>
 {mode==='contrib'&&<div style={{marginTop:8}}><ProgBar pct={r.pct}/></div>}
 {open===r.m.id&&detail(r,mode)}
 </div>
 )

 const docEl=!job?null:(job.kind==='membre'
 ?(data.rows.find(x=>x.m.id===job.id)?<DocMembre r={data.rows.find(x=>x.m.id===job.id)} data={data} config={config} sym={sym} innerRef={docRef}/>:null)
 :(job.kind==='evolution'?<DocEvolution data={data} payouts={payouts} config={config} sym={sym} innerRef={docRef}/>:<DocListe kind={job.kind} data={data} config={config} sym={sym} innerRef={docRef}/>))

 return (
 <div style={{margin:'4px 14px 14px'}}>
 <div style={{...card,marginBottom:10}}>
 <div style={{fontSize:13,fontWeight:700,color:C.text}}>Évolution de contribution</div>
 <div style={{fontSize:11,color:C.text2,marginTop:2,lineHeight:1.4}}>Tableau membres × tours : date de chaque tour et montants versés. Disponible en PDF uniquement.</div>
 {btns('evolution')}
 </div>
 <div style={{display:'flex',gap:6,marginBottom:10,flexWrap:'wrap'}}>
 {[['payes',`Ont payé (${paidRows.length})`],['contrib','Contributions'],['retards',`Retards (${lateRows.length})`]].map(([k,l])=>(
 <button key={k} onClick={()=>{setTab(k);setOpen(null)}} style={chip(tab===k)}>{l}</button>
 ))}
 </div>
 <div style={card}>
 {tab==='payes'&&(<>
 <div style={sub}>Cycle {data.currentCycle} · {paidRows.length}/{data.rows.length} membre(s) à jour</div>
 {paidRows.length===0&&<div style={{fontSize:12,color:C.text2,padding:'12px 0'}}>Personne n’a encore payé ce cycle.</div>}
 {paidRows.map(r=>(
 <div key={r.m.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',borderTop:`1px solid ${C.gr}`,padding:'10px 0',marginTop:paidRows[0]===r?8:0}}>
 <div>
 <div style={{fontSize:13,fontWeight:700,color:C.text}}>{r.m.name}</div>
 <div style={{fontSize:11,color:C.text2,marginTop:2}}>{r.slots.length} place{r.slots.length>1?'s':''}</div>
 </div>
 <div style={{fontSize:13,fontWeight:800,color:C.g}}>{fmt(r.nowAmount,sym)}</div>
 </div>
 ))}
 {btns('payes')}
 </>)}
 {tab==='contrib'&&(<>
 <div style={sub}>Versé et reste à verser jusqu’au cycle {data.nbCycles}</div>
 <div style={{marginTop:6}}>
 {data.rows.length===0&&<div style={{fontSize:12,color:C.text2,padding:'12px 0'}}>Aucun membre.</div>}
 {data.rows.map(r=>row(r,<div style={{textAlign:'right'}}><div style={{fontSize:13,fontWeight:800,color:C.g}}>{fmt(r.paid,sym)}</div><div style={{fontSize:10,color:C.text2}}>reste {fmt(r.rest,sym)}</div></div>,`${Math.round(r.pct)} % de ${fmt(r.totalDue,sym)}`,'contrib'))}
 </div>
 {btns('contrib')}
 </>)}
 {tab==='retards'&&(<>
 <div style={sub}>{lateRows.length} membre(s) en retard · {fmt(lateRows.reduce((t,r)=>t+r.lateOwed,0),sym)}</div>
 <div style={{marginTop:6}}>
 {lateRows.length===0&&<div style={{fontSize:12,color:C.text2,padding:'12px 0'}}>{data.started?'Aucun retard.':'La tontine n’a pas encore démarré.'}</div>}
 {lateRows.map(r=>row(r,<div style={{fontSize:13,fontWeight:800,color:C.rd}}>{fmt(r.lateOwed,sym)}</div>,`${r.lateCycles.length} cycle${r.lateCycles.length>1?'s':''} en retard · ${r.slots.length} place${r.slots.length>1?'s':''}`,'retard'))}
 </div>
 {lateRows.length>0&&btns('retards')}
 </>)}
 </div>
 {docEl&&<div aria-hidden="true" style={{position:'fixed',left:-10000,top:0,pointerEvents:'none'}}>{docEl}</div>}
 </div>
 )
}


const RELATIONS=['Époux/Épouse','Père','Mère','Frère','Sœur','Fils','Fille','Oncle','Tante','Cousin(e)','Ami(e)','Collègue','Voisin(e)','Autre']

function SheetSelect({value,onChange,options,placeholder='— Sélectionner —',title,inp,disabled=false}) {
 const [open,setOpen]=useState(false)
 const cur=options.find(o=>String(o.value)===String(value))
 const ovRef=useRef(null), listRef=useRef(null)
 useEffect(()=>{
 if(!open) return
 const ov=ovRef.current, li=listRef.current
 if(!ov||!li) return
 const onStart=()=>{ const max=li.scrollHeight-li.clientHeight; if(max<=0) return; if(li.scrollTop<=0) li.scrollTop=1; else if(li.scrollTop>=max) li.scrollTop=max-1 }
 const onMove=e=>{ if(!li.contains(e.target)||li.scrollHeight<=li.clientHeight) e.preventDefault() }
 li.addEventListener('touchstart',onStart,{passive:true})
 ov.addEventListener('touchmove',onMove,{passive:false})
 return ()=>{ li.removeEventListener('touchstart',onStart); ov.removeEventListener('touchmove',onMove) }
 },[open])
 useEffect(()=>{
 if(!open) return
 const b=document.body
 const y=window.scrollY
 const prev={pos:b.style.position,top:b.style.top,w:b.style.width}
 b.style.position='fixed'; b.style.top=`-${y}px`; b.style.width='100%'
 return ()=>{ b.style.position=prev.pos; b.style.top=prev.top; b.style.width=prev.w; window.scrollTo(0,y) }
 },[open])
 return (
 <>
 <button type="button" disabled={disabled} onClick={()=>{if(!disabled) setOpen(true)}} style={{...inp,display:'flex',alignItems:'center',justifyContent:'space-between',textAlign:'left',cursor:'pointer',fontFamily:'inherit',color:cur?C.text:C.text2}}>
 <span>{cur?cur.label:placeholder}</span><span style={{fontSize:12,color:C.text2}}>▾</span>
 </button>
 {open&&createPortal(
 <div ref={ovRef} onClick={()=>setOpen(false)} style={{position:'fixed',inset:0,backgroundColor:'rgba(0,0,0,0.55)',zIndex:1000,display:'flex',alignItems:'flex-end',justifyContent:'center'}}>
 <style>{`@keyframes sheetUp{from{transform:translateY(100%)}to{transform:translateY(0)}}`}</style>
 <div onClick={e=>e.stopPropagation()} style={{width:'100%',maxWidth:480,backgroundColor:C.white,borderRadius:'20px 20px 0 0',maxHeight:'75vh',display:'flex',flexDirection:'column',overflow:'hidden',animation:'sheetUp .25s ease-out'}}>
 <div style={{width:40,height:4,borderRadius:2,backgroundColor:C.grb,margin:'10px auto 4px'}}/>
 <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'8px 16px 10px'}}>
 <div style={{fontSize:15,fontWeight:700,color:C.text}}>{title||placeholder}</div>
 <button type="button" onClick={()=>setOpen(false)} style={{background:C.gr,border:'none',borderRadius:8,width:30,height:30,fontSize:14,color:C.text2,cursor:'pointer'}}>✕</button>
 </div>
 <div ref={listRef} style={{flex:'1 1 auto',minHeight:0,maxHeight:'calc(75vh - 64px)',overflowY:'auto',touchAction:'pan-y',overscrollBehavior:'contain',WebkitOverflowScrolling:'touch',padding:'0 12px calc(env(safe-area-inset-bottom) + 20px)'}}>
 {options.map(o=>{
 const on=String(o.value)===String(value)
 return (
 <button type="button" key={String(o.value)} onClick={()=>{onChange(o.value);setOpen(false)}} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,width:'100%',padding:'13px 12px',marginBottom:6,textAlign:'left',fontSize:14,fontFamily:'inherit',cursor:'pointer',borderRadius:10,border:`1px solid ${on?C.g:C.grb}`,backgroundColor:on?C.gl:C.white,color:C.text,fontWeight:on?700:500}}>
 <span>{o.label}</span>
 <span style={{display:'flex',alignItems:'center',gap:8}}>
 {o.badge&&<span style={{fontSize:10,fontWeight:700,color:C.gd,backgroundColor:C.gl,borderRadius:6,padding:'2px 7px'}}>{o.badge}</span>}
 {on&&<span style={{color:C.g,fontWeight:800}}>✓</span>}
 </span>
 </button>
 )
 })}
 </div>
 </div>
 </div>
 ,document.body)}
 </>
 )
}

export function RapportScreen({config,members,payments,payouts,cycles,forcedAdvances,onPayout,onRenew,onForceAdvance,onUpdateConfig,onBack}) {
 const sym=config.currency?.symbol||config.currency?.code||'F'
 const nbSlots=config.nbSlots||config.nbMembers||members.length||1
 const currentCycle=config.currentCycle||1
 const cotisation=config.cotisation||0
 const [versView,setVersView]=useState(false)
 const [versForm,setVersForm]=useState({beneficiary:'',slotOrder:'',frais:'0',date:new Date().toISOString().slice(0,10),mode:'Espèces',note:'',targetCycle:''})
 const [confirmForce,setConfirmForce]=useState(false)
 const [versConfirm,setVersConfirm]=useState(false)
 const [versPinError,setVersPinError]=useState('')
 const [versPinStep,setVersPinStep]=useState(false)
 const [facture,setFacture]=useState(null)
 const rapportRef=useRef(null)
 const factureRef=useRef(null)

 const totalCollected=payments.filter(p=>p.type==='cotisation').reduce((s,p)=>s+(p.amount||0),0)
 const totalPaid=payouts.reduce((s,p)=>s+(p.amount||0),0)
 const cycleCollected=payments.filter(p=>p.type==='cotisation'&&p.cycle===currentCycle).reduce((s,p)=>s+(p.amount||0),0)
 const paidSlots=completeSlots(payments,currentCycle,config.cotisation)
 const closedSlots=new Set(payouts.map(p=>p.slotOrder||p.cycle))
 const activeSlots=Array.from({length:nbSlots},(_,i)=>i+1).filter(o=>!closedSlots.has(o))
 const unpaidCount=tontineNotStarted(config)?0:activeSlots.filter(o=>!paidSlots.has(o)).length
 const brut=cycleCollected
 const fraisPct=parseFloat(versForm.frais)||0
 const fraisAmt=Math.round(brut*fraisPct/100)
 const net=brut-fraisAmt
 const closedCycles=new Set(payouts.map(p=>p.cycle))
 const pendingCycles=Array.from({length:currentCycle},(_,i)=>i+1).filter(c=>!closedCycles.has(c))
 const targetCycle=versForm.targetCycle?Number(versForm.targetCycle):(pendingCycles[0]||currentCycle)
 const slotsOf=(m)=>m.slots?m.slots.map(x=>x.order):[m.order].filter(Boolean)
 const servedSet=new Set(payouts.map(p=>Number(p.slotOrder)))
 const benefM=members.find(x=>x.id===versForm.beneficiary)
 const freeSlot=benefM?[...slotsOf(benefM)].sort((x,y)=>x-y).find(o=>!servedSet.has(o)):undefined
 const nextFree=Array.from({length:nbSlots},(_,i)=>i+1).find(o=>!servedSet.has(o))
 const suggested=nextFree?members.find(m=>m.status!=='sorti'&&slotsOf(m).includes(nextFree)):null
 useEffect(()=>{
 if(!versForm.beneficiary&&suggested) setVersForm(f=>({...f,beneficiary:suggested.id}))
 },[suggested&&suggested.id,versForm.beneficiary,payouts.length])
 const targetPayments=payments.filter(p=>p.cycle===targetCycle&&p.type==='cotisation')
 const targetBrut=targetPayments.reduce((s,p)=>s+(p.amount||0),0)
 const targetPaidSlots=completeSlots(payments,targetCycle,config.cotisation)
 const targetUnpaidMembers=activeSlots.filter(o=>!targetPaidSlots.has(o)).map(order=>members.find(m=>m.slots?m.slots.some(s=>s.order===order):m.order===order)).filter(Boolean)
 const targetFraisAmt=Math.round(targetBrut*fraisPct/100)
 const targetNet=targetBrut-targetFraisAmt
 const enCaisse=payments.filter(p=>p.type==='cotisation'&&!closedCycles.has(p.cycle)).reduce((s,p)=>s+(p.amount||0),0)
 const rep=buildReport(config,members,payments)
 const lateRows=rep.rows.filter(r=>r.lateCount>0).map(r=>({m:r.m,late:r.lateCount,owed:r.lateOwed}))

 const slotRows=Array.from({length:nbSlots},(_,i)=>{
 const order=i+1
 const payout=payouts.find(p=>p.slotOrder!=null?Number(p.slotOrder)===order:p.cycle===order)
 const pays=payments.filter(p=>p.slotOrder===order&&p.type==='cotisation')
 const total=pays.reduce((s,p)=>s+(p.amount||0),0)
 const status=payout?'cloture':order===nextFree?'encours':'futur'
 const member=members.find(m=>m.slots?m.slots.some(s=>s.order===order):m.order===order)||(payout?members.find(m=>m.id===payout.memberId):null)
 return {order,payout,total,status,member}
 })

 const currentSlotMember=suggested

 const submitVersement=()=>{
 if(!benefM) return alert('Sélectionnez un bénéficiaire.')
 if(!freeSlot) return alert('Ce membre a déjà reçu toutes ses places.')
 if(targetUnpaidMembers.length>0){
 const noms=targetUnpaidMembers.map(m=>m.name).join(', ')
 alert(`Vous ne pouvez pas verser cette cagnotte car ${noms} n'a/n'ont pas encore payé (Cycle ${targetCycle}).`)
 return
 }
 setVersConfirm(true)
 }
 const doSubmitVersement=()=>{
 const m=benefM
 const wanted=Number(versForm.slotOrder)
 const slotOrd=(wanted&&slotsOf(m).includes(wanted)&&!servedSet.has(wanted))?wanted:freeSlot
 const p={id:'pyt_'+Date.now(),memberId:m.id,memberName:m?.name||'',slotOrder:slotOrd,cycle:targetCycle,amount:targetNet,brut:targetBrut,frais:targetFraisAmt,fraisPct,mode:versForm.mode,date:versForm.date,note:versForm.note,type:'versement',receiptNum:genRec(),createdAt:new Date().toISOString()}
 onPayout(p)
 if (targetCycle===currentCycle && currentCycle < nbSlots && onRenew) onRenew(null)
 setVersConfirm(false)
 setVersPinStep(false)
 setVersPinError('')
 setVersView(false)
 setVersForm(f=>({...f,beneficiary:'',slotOrder:'',targetCycle:'',note:''}))
 setFacture(p)
 }
 const confirmVersement=()=>{
 if(config.pin){ setVersPinStep(true) } else { doSubmitVersement() }
 }
 const verifyVersPin=(pin)=>{
 if(pin!==config.pin){ setVersPinError('PIN incorrect'); return }
 doSubmitVersement()
 }
 const factureWhatsapp=async()=>{
 if(!facture||!factureRef.current) return
 const m=members.find(x=>x.id===facture.memberId)
 await shareDocPDF(factureRef.current,`facture-versement-${facture.receiptNum}.pdf`,m?.phone,`Facture de versement — ${facture.memberName} — ${fmt(facture.amount,sym)} — Cycle ${facture.cycle}`)
 }
 const factureImprimer=async()=>{ if(factureRef.current) await printPDFElement(factureRef.current) }
 const unpaidCurrentMembers=activeSlots.filter(o=>!paidSlots.has(o)).map(order=>members.find(mm=>mm.slots?mm.slots.some(s=>s.order===order):mm.order===order)).filter(Boolean)
 const confirmForceAdvance=()=>{ if(unpaidCurrentMembers.length>0) setConfirmForce(true) }
 const doForceAdvance=()=>{
 onForceAdvance && onForceAdvance(unpaidCurrentMembers.map(m=>({id:m.id,name:m.name})), currentCycle)
 setConfirmForce(false)
 setVersView(false)
 }

 const printRapport=async()=>{ if(rapportRef.current) await printPDFElement(rapportRef.current) }
 const shareRapport=async()=>{
 if(!rapportRef.current) return
 const info={receiptNum:'RPT-'+Date.now().toString().slice(-4),memberName:config.adminName||'Admin',amount:totalCollected,date:new Date().toISOString()}
 await shareViaPDF(rapportRef.current,info,config.tontineName)
 }

 const inp={backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:8,padding:'10px 12px',fontSize:14,width:'100%',color:C.text,outline:'none',fontFamily:'inherit',boxSizing:'border-box'}
 const lbl={fontSize:12,color:C.text2,fontWeight:600,marginBottom:4,display:'block'}

 if(confirmForce) return (
 <ConfirmModal
 title="Avancer sans verser ?"
 message={`Avancer au cycle suivant sans verser la cagnotte du cycle ${currentCycle} ? Une notification de retard restera affichée pour : ${unpaidCurrentMembers.map(m=>m.name).join(', ')}.`}
 confirmLabel="Avancer quand même"
 danger
 onConfirm={doForceAdvance}
 onCancel={()=>setConfirmForce(false)}
 />
 )

 if(facture) return (
 <div style={{flex:1,overflowY:'auto',paddingBottom:80}}>
 <div style={{backgroundColor:C.gd,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px'}}>
 <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Versement confirmé</div>
 <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginTop:2}}>{facture.memberName} · {fmt(facture.amount,sym)}</div>
 </div>
 <div style={{padding:16,display:'flex',flexDirection:'column',gap:12}}>
 <div ref={factureRef} style={{backgroundColor:C.white,borderRadius:16,overflow:'hidden',border:`1px solid ${C.grb}`}}>
 <div style={{backgroundColor:C.g,padding:'20px 16px',textAlign:'center'}}>
 <div style={{margin:'0 auto',width:56}}><Logo src={config.logo} size={56} bg="#fff" radius={28} border/></div>
 <div style={{color:'#fff',fontSize:15,fontWeight:700,marginTop:10}}>{config.tontineName}</div>
 <div style={{color:'rgba(255,255,255,0.85)',fontSize:11,marginTop:4,letterSpacing:0.5}}>VERSEMENT DE CAGNOTTE</div>
 </div>
 <div style={{textAlign:'center',padding:'20px 16px 12px',borderBottom:'1px dashed '+C.grb}}>
 <div style={{fontSize:11,color:C.text2,marginBottom:4}}>Montant net versé</div>
 <div style={{fontSize:32,fontWeight:800,color:C.g,letterSpacing:-1}}>{fmt(facture.amount,sym)}</div>
 {facture.frais>0&&<div style={{fontSize:11,color:C.amb,marginTop:4}}>dont {fmt(facture.frais,sym)} de frais de gestion</div>}
 </div>
 <div style={{padding:'12px 16px',display:'flex',flexDirection:'column',gap:10}}>
 {[
 {l:'N° Facture', v:facture.receiptNum},
 {l:'Bénéficiaire', v:facture.memberName},
 {l:'Brut collecté', v:fmt(facture.brut,sym)},
 {l:'Cycle', v:`Cycle ${facture.cycle}`},
 {l:'Mode', v:facture.mode},
 {l:'Date', v:facture.createdAt?new Date(facture.createdAt).toLocaleString('fr-FR',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}):fmtDate(facture.date)},
 ...(facture.note?[{l:'Note',v:facture.note}]:[]),
 ].map(({l,v})=>(
 <div key={l} style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
 <span style={{fontSize:12,color:C.text2}}>{l}</span>
 <span style={{fontSize:13,fontWeight:600,color:C.text,maxWidth:'60%',textAlign:'right'}}>{v}</span>
 </div>
 ))}
 </div>
 <div style={{margin:'0 16px',height:1,backgroundColor:C.grb}}/>
 <div style={{padding:'10px 16px 16px',textAlign:'center'}}>
 <div style={{fontSize:10,color:C.text2,letterSpacing:0.4}}>Powered by IZIsoft — Likelemba v1.0</div>
 </div>
 </div>
 <button onClick={factureWhatsapp} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:'#25D366',color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:700,cursor:'pointer'}}><Share2 size={16}/> Envoyer la facture (WhatsApp)</button>
 <button onClick={factureImprimer} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:C.bl,color:'#fff',border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:700,cursor:'pointer'}}><Printer size={16}/> Imprimer la facture</button>
 <button onClick={()=>setFacture(null)} style={{backgroundColor:C.gr,color:C.text2,border:'none',borderRadius:12,padding:13,fontSize:14,fontWeight:600,cursor:'pointer',marginTop:4}}>Terminer</button>
 </div>
 </div>
 )

 if(versPinStep) return (
 <PinModal title="PIN requis" sub="Confirmez le versement avec votre PIN" error={versPinError} onClearError={()=>setVersPinError('')} onConfirm={verifyVersPin} onCancel={()=>{setVersPinStep(false);setVersPinError('')}}/>
 )

 if(versConfirm) return (
 <ConfirmModal
 title="Confirmer le versement"
 message={`Verser ${fmt(targetNet,sym)} à ${benefM?.name||''}${freeSlot?` (place #${freeSlot})`:''} pour le Cycle ${targetCycle} ?`}
 confirmLabel="Confirmer"
 onConfirm={confirmVersement}
 onCancel={()=>setVersConfirm(false)}
 />
 )

 if(versView) return (
 <div style={{flex:1,overflowY:'auto',paddingBottom:80}}>
 <div style={{backgroundColor:C.gd,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px',display:'flex',alignItems:'center',gap:12}}>
 <BackBtn onClick={()=>setVersView(false)}/>
 <div>
 <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Verser la cagnotte</div>
 <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginTop:1}}>Cycle {targetCycle}{pendingCycles.length>1?` · ${pendingCycles.length} cycles en attente`:''}</div>
 </div>
 </div>
 <div style={{padding:'16px 14px',display:'flex',flexDirection:'column',gap:12}}>
 {pendingCycles.length>1&&(
 <div>
 <label style={lbl}>Cycle à verser</label>
 <SheetSelect inp={{...inp,cursor:'pointer'}} title="Cycle à verser" value={targetCycle} onChange={v=>setVersForm(p=>({...p,targetCycle:String(v)}))} options={pendingCycles.map(c=>({value:c,label:`Cycle ${c}`}))}/>
 </div>
 )}
 <div style={{backgroundColor:C.gl,borderRadius:10,padding:14}}>
 <div style={{fontSize:11,color:C.gd,marginBottom:4}}>Cagnotte cycle {targetCycle}</div>
 <div style={{fontSize:22,fontWeight:800,color:C.g}}>{fmt(targetBrut,sym)}</div>
 {currentSlotMember&&<div style={{fontSize:12,color:C.gd,marginTop:4,fontWeight:600}}>Bénéficiaire prévu : {currentSlotMember.name} (Tour #{currentCycle})</div>}
 </div>
 {targetUnpaidMembers.length>0&&(
 <div style={{backgroundColor:C.rdl,borderRadius:10,padding:12,fontSize:12,color:C.rd}}>
 Cotisation incomplète — en attente de : {targetUnpaidMembers.map(m=>m.name).join(', ')}.
 {targetCycle===currentCycle&&(
 <button onClick={confirmForceAdvance} style={{display:'block',marginTop:8,backgroundColor:'#fff',color:C.rd,border:`1px solid ${C.rd}`,borderRadius:8,padding:'8px 10px',fontSize:12,fontWeight:700,cursor:'pointer'}}>
 Avancer le cycle sans verser (laisse une notification de retard)
 </button>
 )}
 </div>
 )}
 <div>
 <label style={lbl}>Bénéficiaire *</label>
 <SheetSelect inp={inp} title="Bénéficiaire" value={versForm.beneficiary} onChange={v=>setVersForm(p=>({...p,beneficiary:v}))} options={members.filter(m=>m.status!=='sorti').map(m=>({m,f:[...slotsOf(m)].sort((x,y)=>x-y).find(o=>!servedSet.has(o))})).filter(x=>x.f!=null).sort((x,y)=>x.f-y.f).map(({m,f})=>({value:m.id,label:`${m.name} · place #${f}`,badge:suggested&&suggested.id===m.id?'suggéré':''}))}/>
 </div>
 {versForm.beneficiary&&(()=>{
 const m=members.find(x=>x.id===versForm.beneficiary)
 if(!m?.slots||m.slots.length<=1) return null
 return (
 <div>
 <label style={lbl}>Tour bénéficiaire *</label>
 <SheetSelect inp={{...inp,cursor:'pointer'}} title="Place à servir" placeholder="— Sélectionner la place —" value={versForm.slotOrder} onChange={v=>setVersForm(p=>({...p,slotOrder:String(v)}))} options={m.slots.filter(sl=>!servedSet.has(sl.order)).map(sl=>({value:sl.order,label:`Place #${sl.order}`}))}/>
 </div>
 )
 })()}
 {(config.fraudControl!==false)&&versForm.beneficiary&&(()=>{
 const m=members.find(x=>x.id===versForm.beneficiary)
 if(!m) return null
 const cr=memberCredibility(m,config,payments,currentCycle)
 const lvl=cr.score===null?'inconnu':cr.score>=80?'fiable':cr.score>=50?'moyen':'risque'
 const bg=lvl==='fiable'?C.gl:lvl==='moyen'?C.ambl:lvl==='risque'?C.rdl:C.gr
 const fg=lvl==='fiable'?C.gd:lvl==='moyen'?C.ambd:lvl==='risque'?C.rd:C.text2
 const gotPaid=new Set(payouts.map(py=>py.memberId))
 const better=lvl==='fiable'?[]:members.filter(x=>x.status!=='sorti'&&x.id!==m.id&&!gotPaid.has(x.id)).map(x=>({x,cr:memberCredibility(x,config,payments,currentCycle)})).filter(r=>r.cr.score!==null&&r.cr.score>=80).sort((a,b)=>b.cr.score-a.cr.score).slice(0,3)
 return (
 <div style={{backgroundColor:bg,borderRadius:10,padding:12,fontSize:12,color:fg,lineHeight:1.5}}>
 <div style={{fontWeight:700,marginBottom:4}}>Contrôle de crédibilité : {lvl==='inconnu'?'données insuffisantes':`${cr.score}% — ${lvl==='fiable'?'fiable':lvl==='moyen'?'à surveiller':'risque élevé'}`}</div>
 <div>{cr.onTime} paiement(s) à temps · {cr.late} en retard{cr.late>0?` (${cr.lateDays} jour(s) cumulés)`:''} · {cr.missed} non payé(s)</div>
 {lvl==='risque'&&<div style={{marginTop:6,fontWeight:600}}>Attention : ce membre paie souvent en retard ou pas du tout. S'il reçoit la cagnotte maintenant, il pourrait arrêter de cotiser. Envisagez un membre plus fiable.</div>}
 {lvl==='moyen'&&<div style={{marginTop:6}}>Historique irrégulier : surveillez ses prochains paiements.</div>}
 {better.length>0&&<div style={{marginTop:6}}>Plus fiables (pas encore servis) : {better.map(r=>`${r.x.name} (${r.cr.score}%)`).join(', ')}.</div>}
 </div>
 )
 })()}
 {(()=>{
 const miss=activeSlots.map(o=>({o,rem:slotRemaining(payments,o,targetCycle,config.cotisation)})).filter(x=>x.rem>0)
 if(miss.length===0) return null
 const by=new Map()
 miss.forEach(x=>{const mb=members.find(m=>m.slots?m.slots.some(s=>s.order===x.o):m.order===x.o);const k=mb?mb.id:'?'+x.o;if(!by.has(k)) by.set(k,{name:mb?mb.name:'Non attribué',n:0,amt:0});const g=by.get(k);g.n++;g.amt+=x.rem})
 const total=miss.reduce((t,x)=>t+x.rem,0)
 return (
 <div style={{backgroundColor:C.rdl,borderRadius:10,padding:12}}>
 <div style={{fontSize:12,fontWeight:700,color:C.rd,marginBottom:6}}>Non payé pour le tour {targetCycle}</div>
 {[...by.values()].map(g=>(
 <div key={g.name} style={{display:'flex',justifyContent:'space-between',fontSize:12,color:C.rd}}>
 <span>{g.name} · {g.n} place{g.n>1?'s':''}</span><span style={{fontWeight:700}}>{fmt(g.amt,sym)}</span>
 </div>
 ))}
 <div style={{display:'flex',justifyContent:'space-between',marginTop:8,paddingTop:8,borderTop:'1px solid rgba(226,75,74,0.25)',fontSize:13,fontWeight:800,color:C.rd}}><span>Total non payé</span><span>{fmt(total,sym)}</span></div>
 <div style={{fontSize:11,color:C.text2,marginTop:6}}>Attendu : {fmt(targetBrut+total,sym)} · Collecté : {fmt(targetBrut,sym)}</div>
 </div>
 )
 })()}
 <div><label style={lbl}>Frais de gestion (%)</label><input style={inp} type="number" min="0" max="100" placeholder="0" value={versForm.frais} onChange={e=>setVersForm(p=>({...p,frais:e.target.value}))}/></div>
 <div>
 <label style={lbl}>Mode</label>
 <SheetSelect inp={inp} title="Mode de paiement" value={versForm.mode} onChange={v=>setVersForm(p=>({...p,mode:v}))} options={MODES.map(m=>({value:m,label:m}))}/>
 </div>
 <div><label style={lbl}>Date</label><SheetDate inp={inp} title="Date du versement" value={versForm.date} onChange={v=>setVersForm(p=>({...p,date:v}))}/></div>
 <div><label style={lbl}>Note</label><input style={inp} type="text" placeholder="Optionnel..." value={versForm.note} onChange={e=>setVersForm(p=>({...p,note:e.target.value}))}/></div>
 <div style={{backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:10,overflow:'hidden'}}>
 {[[`Brut collecté`,fmt(targetBrut,sym)],[`Frais (${fraisPct}%)`,`- ${fmt(targetFraisAmt,sym)}`]].map(([k,v])=>(
 <div key={k} style={{display:'flex',justifyContent:'space-between',padding:'8px 12px',borderBottom:`0.5px solid ${C.gr}`}}><span style={{fontSize:12,color:C.text2}}>{k}</span><span style={{fontSize:12,fontWeight:500}}>{v}</span></div>
 ))}
 <div style={{display:'flex',justifyContent:'space-between',padding:'10px 12px',backgroundColor:C.gl}}>
 <span style={{fontSize:13,fontWeight:700,color:C.gd}}>Net à verser</span>
 <span style={{fontSize:16,fontWeight:800,color:C.g}}>{fmt(targetNet,sym)}</span>
 </div>
 </div>
 <button onClick={submitVersement} disabled={targetUnpaidMembers.length>0} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:targetUnpaidMembers.length>0?C.grb:C.gd,color:'#fff',border:'none',borderRadius:12,padding:14,fontSize:15,fontWeight:700,cursor:targetUnpaidMembers.length>0?'not-allowed':'pointer'}}><Banknote size={16}/> Confirmer le versement</button>
 </div>
 </div>
 )

 return (
 <div style={{flex:1,overflowY:'auto',paddingBottom:80}}>
 <div style={{position:'sticky',top:0,zIndex:20,backgroundColor:C.gd,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px'}}>
 <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Rapports</div>
 <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginTop:2}}>{config.tontineName} · Cycle {currentCycle}/{nbSlots}</div>
 </div>
 <div ref={rapportRef}>
 <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,padding:'12px 14px 8px'}}>
 {[
 {l:'Total collecté',v:totalCollected.toLocaleString('fr-FR'),sub:`${sym} global`,c:C.g },
 {l:'Slots impayés', v:unpaidCount, sub:'ce cycle', c:C.amb },
 {l:'Tours clôturés',v:payouts.length, sub:`sur ${nbSlots}`,c:C.bl },
 {l:'En caisse (non versé)', v:enCaisse.toLocaleString('fr-FR'), sub:`${sym} cotisés, pas encore versés`, c:C.pur },
 {l:'Membres en retard', v:lateRows.length, sub:`${lateRows.reduce((t,r)=>t+r.late,0)} place(s)-tour(s) · ${fmt(lateRows.reduce((t,r)=>t+r.owed,0),sym)}`, c:C.rd },
 {l:'Total versé', v:totalPaid.toLocaleString('fr-FR'), sub:`${sym}`, c:C.gd },
 ].map(({l,v,sub,c})=>(
 <div key={l} style={{backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:8,padding:'10px 12px'}}>
 <div style={{fontSize:11,color:C.text2,marginBottom:3}}>{l}</div>
 <div style={{fontSize:18,fontWeight:800,color:c}}>{v}</div>
 <div style={{fontSize:10,color:C.text2,marginTop:2}}>{sub}</div>
 </div>
 ))}
 </div>
 <button onClick={()=>{setVersForm(p=>({...p,targetCycle:String(pendingCycles[0]||currentCycle)}));setVersView(true)}} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:C.gd,color:'#fff',border:'none',borderRadius:10,padding:'12px 16px',margin:'0 14px 12px',width:'calc(100% - 28px)',fontSize:14,fontWeight:700,cursor:'pointer'}}>
 <Banknote size={16}/> Verser la cagnotte{pendingCycles.length>1?` (${pendingCycles.length} en attente)`:` — Cycle ${currentCycle}${currentSlotMember?` → ${currentSlotMember.name}`:''}`}
 </button>
 <RapportListes config={config} members={members} payments={payments} payouts={payouts}/>
 <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'4px 14px 6px'}}>
 <span style={{fontSize:11,fontWeight:700,color:C.text2,textTransform:'uppercase',letterSpacing:0.5}}>Tableau des tours</span>
 </div>
 <div style={{padding:'0 14px',display:'flex',flexDirection:'column',gap:8,marginBottom:8}}>
 {slotRows.map(({order,payout,total,status,member})=>(
 <div key={order} onClick={()=>status==='cloture'&&payout&&setFacture(payout)}
 style={{backgroundColor:C.white,border:`1px solid ${status==='encours'?C.g:C.grb}`,borderRadius:10,padding:12,borderLeftWidth:status==='encours'?3:1,borderLeftColor:status==='encours'?C.g:C.grb,cursor:status==='cloture'?'pointer':'default'}}>
 <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:4}}>
 <div style={{display:'flex',alignItems:'center',gap:8}}>
 <div style={{width:28,height:28,borderRadius:14,backgroundColor:status==='cloture'?C.gl:status==='encours'?C.g:C.gr,display:'flex',alignItems:'center',justifyContent:'center'}}>
 <span style={{color:status==='encours'?'#fff':status==='cloture'?C.gd:C.text2,fontSize:11,fontWeight:700}}>#{order}</span>
 </div>
 <div>
 <div style={{fontSize:13,fontWeight:600,color:C.text}}>{member?member.name:'— Non attribué —'}</div>
 {member?.slots?.length>1&&<div style={{fontSize:10,color:C.text2}}>Place {member.slots.find(s=>s.order===order)?.slotNum||1}/{member.slots.length}</div>}
 </div>
 </div>
 <Badge label={status==='cloture'?'Versé':status==='encours'?'En cours':status==='passe'?'Passé':'À venir'} type={status==='cloture'?'ok':status==='encours'?'warn':status==='passe'?'bad':'info'}/>
 </div>
 <div style={{fontSize:11,color:C.text2,marginTop:4}}>
 {status==='cloture'&&payout?`Versé ${fmtDate(payout.date)} · ${fmt(payout.amount,sym)}`:status==='futur'?`Prévu · ${fmt(cotisation*nbSlots,sym)}`:status==='encours'?`${fmt(total,sym)} collectés`:'Cycle passé'}
 </div>
 </div>
 ))}
 </div>
 </div>
 <div style={{textAlign:'center',padding:12,fontSize:10,color:C.text2}}>Powered by IZIsoft</div>
 </div>
 )
}

/* ---------------------------- Paramètres ---------------------------- */

const Section=({icon:Icon,title,sub,bgIcon,fgIcon,children})=>{
 const [open,setOpen]=useState(false)
 return (
 <div style={{margin:'0 14px 8px',backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:12,overflow:'hidden'}}>
 <button onClick={()=>setOpen(v=>!v)} style={{width:'100%',display:'flex',alignItems:'center',gap:12,padding:'14px',background:'none',border:'none',cursor:'pointer',textAlign:'left'}}>
 <IconCircle icon={Icon} bg={bgIcon||C.gl} fg={fgIcon||C.gd} size={36} iconSize={17}/>
 <div style={{flex:1}}>
 <div style={{fontSize:14,fontWeight:600,color:C.text}}>{title}</div>
 {sub&&<div style={{fontSize:11,color:C.text2,marginTop:1}}>{sub}</div>}
 </div>
 <ChevronRight size={18} color={C.text2} style={{transition:'transform .2s',transform:open?'rotate(90deg)':'rotate(0deg)'}}/>
 </button>
 {open&&<div style={{borderTop:`1px solid ${C.gr}`}}>{children}</div>}
 </div>
 )
}

const Item=({icon:Icon,bg,fg,label,sub,right,onClick})=>(
 <div onClick={onClick} style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'12px 14px',borderBottom:`0.5px solid ${C.gr}`,cursor:onClick?'pointer':'default'}}>
 <div style={{display:'flex',alignItems:'center',gap:10}}>
 <IconCircle icon={Icon} bg={bg||C.gl} fg={fg||C.gd} size={30} iconSize={14}/>
 <div><div style={{fontSize:13,fontWeight:500,color:C.text}}>{label}</div>{sub&&<div style={{fontSize:11,color:C.text2,marginTop:1}}>{sub}</div>}</div>
 </div>
 {right}
 </div>
)

function CotisationDatesModal({config,onSave,onCancel}) {
 const [unit,setUnit]=useState(config.frequencyUnit||'mois')
 const [count,setCount]=useState(config.frequencyCount||1)
 const [dates,setDates]=useState(config.cotisationDates||[])
 const [days,setDays]=useState(config.cotisationDays||[])
 const {mode,effectiveCount}=resolveInputMode(unit,count)
 const inp={backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:8,padding:'10px 12px',fontSize:14,width:'100%',color:C.text,outline:'none',marginTop:4,boxSizing:'border-box'}
 const lbl={fontSize:12,color:C.text2,fontWeight:600}
 const changeUnit=(u)=>{ setUnit(u); setCount(1); setDates([]); setDays([]) }
 const changeCount=(v)=>{ const n=clampFrequencyCount(unit,v); setCount(n); setDates([]); setDays([]) }
 const canSave = unit==='jour' || (mode==='dates'?Array.from({length:effectiveCount}).every((_,i)=>dates[i]):Array.from({length:effectiveCount}).every((_,i)=>days[i]))
 return (
 <div style={{position:'fixed',inset:0,backgroundColor:'rgba(0,0,0,0.55)',zIndex:200,display:'flex',alignItems:'flex-end',justifyContent:'center'}}>
 <div style={{width:'100%',maxWidth:480,backgroundColor:C.white,borderRadius:'20px 20px 0 0',padding:'20px 20px calc(env(safe-area-inset-bottom) + 20px)',maxHeight:'85vh',overflowY:'auto',boxSizing:'border-box'}}>
 <div style={{fontSize:16,fontWeight:700,color:C.text,marginBottom:14}}>Dates/jours de cotisation</div>
 <div>
 <label style={lbl}>Unité de cotisation</label>
 <div style={{display:'flex',gap:8,marginTop:6}}>
 {Object.values(FREQUENCY_UNITS).map(u=>(
 <button key={u.key} onClick={()=>changeUnit(u.key)}
 style={{flex:1,padding:'8px 0',borderRadius:8,border:`2px solid ${unit===u.key?C.g:C.grb}`,backgroundColor:unit===u.key?C.gl:C.white,color:unit===u.key?C.gd:C.text2,fontSize:13,fontWeight:700,cursor:'pointer'}}>{u.label}</button>
 ))}
 </div>
 </div>
 {FREQUENCY_UNITS[unit]?.needsCount && (
 <div style={{marginTop:14}}>
 <label style={lbl}>Nombre de fois par {unit} <span style={{color:C.text2,fontWeight:400}}>(max {FREQUENCY_UNITS[unit].maxCount})</span></label>
 <input style={inp} type="number" min="1" max={FREQUENCY_UNITS[unit].maxCount} placeholder="Ex: 2" value={count} onChange={e=>changeCount(e.target.value)}/>
 {unit==='mois' && count>0 && count%4===0 && (
 <div style={{marginTop:6,backgroundColor:C.pur,borderRadius:6,padding:'6px 10px',fontSize:11,color:C.purd}}>
 {count}x/mois équivaut à {effectiveCount>1?`${effectiveCount} jours`:'1 jour'} fixe{effectiveCount>1?'s':''} par semaine — choisissez {effectiveCount>1?'les jours':'le jour'} ci-dessous.
 </div>
 )}
 </div>
 )}
 {unit==='jour' && (
 <div style={{fontSize:13,color:C.text2,lineHeight:1.4,marginTop:14}}>La cotisation est configurée pour chaque jour. Aucune date spécifique à définir.</div>
 )}
 {unit!=='jour' && mode==='dates' && (
 <div style={{marginTop:14}}>
 <label style={lbl}>Date{effectiveCount>1?'s':''} exacte{effectiveCount>1?'s':''} (jour du mois, max {MAX_MOIS_DAY})</label>
 <div style={{display:'flex',gap:8,marginTop:4,flexWrap:'wrap'}}>
 {Array.from({length:effectiveCount},(_,i)=>i).map(i=>{
 const prevVal=i>0?dates[i-1]:null
 const disabled=i>0 && !prevVal
 const options=Array.from({length:MAX_MOIS_DAY},(_,d)=>d+1).filter(d=>!prevVal||d>prevVal)
 return (
 <SheetSelect key={i} disabled={disabled} inp={{...inp,cursor:disabled?'not-allowed':'pointer',flex:'1 1 90px',opacity:disabled?0.5:1}} title={`Date ${i+1}`} placeholder={`Date ${i+1}`} value={dates[i]||''} onChange={v0=>{const v=Number(v0);setDates(p=>{ const arr=[...p]; arr[i]=v; for(let j=i+1;j<arr.length;j++) arr[j]=''; return arr })}} options={options.map(d=>({value:d,label:String(d)}))}/>
 )
 })}
 </div>
 </div>
 )}
 {unit!=='jour' && mode==='days' && (
 <div style={{marginTop:14}}>
 <label style={lbl}>Jour{effectiveCount>1?'s':''} exact{effectiveCount>1?'s':''} de la semaine</label>
 <div style={{display:'flex',gap:8,marginTop:4,flexWrap:'wrap'}}>
 {Array.from({length:effectiveCount},(_,i)=>i).map(i=>{
 const prevVal=i>0?days[i-1]:null
 const prevIdx=prevVal?WEEKDAYS.indexOf(prevVal):-1
 const disabled=i>0 && !prevVal
 const options=WEEKDAYS.filter((_,idx)=>idx>prevIdx)
 return (
 <SheetSelect key={i} disabled={disabled} inp={{...inp,cursor:disabled?'not-allowed':'pointer',flex:'1 1 140px',opacity:disabled?0.5:1}} title={`Jour ${i+1}`} placeholder={`Jour ${i+1}`} value={days[i]||''} onChange={v=>{setDays(p=>{ const arr=[...p]; arr[i]=v; for(let j=i+1;j<arr.length;j++) arr[j]=''; return arr })}} options={options.map(d=>({value:d,label:String(d)}))}/>
 )
 })}
 </div>
 </div>
 )}
 <div style={{display:'flex',gap:10,marginTop:18}}>
 <button onClick={onCancel} style={{flex:1,padding:12,backgroundColor:C.gr,color:C.text2,border:'none',borderRadius:10,fontSize:14,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Annuler</button>
 <button disabled={!canSave} onClick={()=>onSave({frequencyUnit:unit,frequencyCount:count,frequency:buildFrequencyLabel(unit,count),cotisationDates:dates,cotisationDays:days})} style={{flex:1,padding:12,backgroundColor:canSave?C.g:C.grb,color:'#fff',border:'none',borderRadius:10,fontSize:14,fontWeight:700,cursor:canSave?'pointer':'not-allowed',fontFamily:'inherit'}}>Enregistrer</button>
 </div>
 </div>
 </div>
 )
}

function CurrencyModal({current,onSave,onCancel}) {
 const [search,setSearch]=useState('')
 const [sel,setSel]=useState(current||null)
 const filtered=CURRENCIES.filter(c=>c.name.toLowerCase().includes(search.toLowerCase())||c.code.toLowerCase().includes(search.toLowerCase()))
 return (
 <div style={{position:'fixed',inset:0,backgroundColor:'rgba(0,0,0,0.55)',zIndex:200,display:'flex',alignItems:'flex-end',justifyContent:'center'}}>
 <div style={{width:'100%',maxWidth:480,backgroundColor:C.white,borderRadius:'20px 20px 0 0',padding:'20px 20px calc(env(safe-area-inset-bottom) + 20px)',maxHeight:'85vh',display:'flex',flexDirection:'column',boxSizing:'border-box'}}>
 <div style={{fontSize:16,fontWeight:700,color:C.text,marginBottom:14}}>Devise</div>
 <input autoFocus style={{backgroundColor:C.white,border:`1px solid ${C.grb}`,borderRadius:8,padding:'10px 12px',fontSize:14,width:'100%',outline:'none',boxSizing:'border-box',marginBottom:10}} placeholder="Rechercher..." value={search} onChange={e=>setSearch(e.target.value)}/>
 <div style={{overflowY:'auto',display:'flex',flexDirection:'column',gap:8,flex:1}}>
 {filtered.map(item=>(
 <div key={item.code} onClick={()=>setSel(item)}
 style={{display:'flex',justifyContent:'space-between',alignItems:'center',backgroundColor:sel?.code===item.code?C.gl:C.white,border:`1px solid ${sel?.code===item.code?C.g:C.grb}`,borderRadius:10,padding:12,cursor:'pointer'}}>
 <div>
 <div style={{fontSize:13,fontWeight:600,color:C.text}}>{item.name}</div>
 <div style={{fontSize:11,color:C.text2}}>{item.code} · {item.symbol}</div>
 </div>
 {sel?.code===item.code&&<Check size={20} color={C.g}/>}
 </div>
 ))}
 </div>
 <div style={{display:'flex',gap:10,marginTop:18}}>
 <button onClick={onCancel} style={{flex:1,padding:12,backgroundColor:C.gr,color:C.text2,border:'none',borderRadius:10,fontSize:14,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Annuler</button>
 <button disabled={!sel} onClick={()=>onSave(sel)} style={{flex:1,padding:12,backgroundColor:sel?C.g:C.grb,color:'#fff',border:'none',borderRadius:10,fontSize:14,fontWeight:700,cursor:sel?'pointer':'not-allowed',fontFamily:'inherit'}}>Enregistrer</button>
 </div>
 </div>
 </div>
 )
}

export function ParametresScreen({config,members,payments,payouts,assocId,onUpdateConfig,onReset,onSwitchTontine=null}) {
 const { googleUser, connect, disconnect, syncAssociation } = useGoogleDrive()
 const sym=config.currency?.symbol||config.currency?.code||'F'
 const nbSlotsTotal=config.nbSlots||config.nbMembers||1
 const currentCycleNow=config.currentCycle||1
 const [autoSave,setAutoSave]=useState(true)
 const [pinFlow,setPinFlow]=useState(null)
 const [newPin,setNewPin]=useState('')
 const [pinError,setPinError]=useState('')
 const [pinSuccess,setPinSuccess]=useState(false)
 const [confirmCycleOpen,setConfirmCycleOpen]=useState(false)
 const [resetFlow,setResetFlow]=useState(null)
 const [resetPinError,setResetPinError]=useState('')
 const [datesModalOpen,setDatesModalOpen]=useState(false)
 const [currencyModalOpen,setCurrencyModalOpen]=useState(false)
 const hasPin=!!config.pin
 const totalPay=payments.length
 const totalPayout=payouts.length
 const dataSize=JSON.stringify({config,members,payments,payouts}).length
 const logoInputRef=useRef(null)
 const [logoBusy,setLogoBusy]=useState(false)
 const [editField,setEditField]=useState(null)
 const [securityModalOpen,setSecurityModalOpen]=useState(false)
 const [saOpen,setSaOpen]=useState(false)
 const saRef=useRef({n:0,t:0})
 const diagRef=useRef({n:0,t:0})
 const openEdit=(cfg)=>setEditField(cfg)
 const closeEdit=()=>setEditField(null)
 const saveEdit=(rawVal)=>{
 if(!editField) return
 const {key,kind}=editField
 if(kind==='text'){
 const v=rawVal.trim()
 if(key==='tontineName'&&!v) return
 onUpdateConfig({...config,[key]:v})
 } else if(kind==='textarea'){
 onUpdateConfig({...config,[key]:rawVal.trim()})
 } else if(kind==='number-required'){
 if(!isNaN(Number(rawVal))&&Number(rawVal)>0) onUpdateConfig({...config,[key]:Number(rawVal)})
 } else if(kind==='number-optional'){
 if(rawVal.trim()===''){ const cfg={...config}; delete cfg[key]; onUpdateConfig(cfg) }
 else if(!isNaN(Number(rawVal))&&Number(rawVal)>=0) onUpdateConfig({...config,[key]:Number(rawVal)})
 } else if(kind==='number-optional-positive'){
 if(rawVal.trim()===''){ const cfg={...config}; delete cfg[key]; onUpdateConfig(cfg) }
 else if(!isNaN(Number(rawVal))&&Number(rawVal)>0) onUpdateConfig({...config,[key]:Number(rawVal)})
 } else if(kind==='date'){
 if(rawVal.trim()===''){ const cfg={...config}; delete cfg[key]; onUpdateConfig(cfg) }
 else onUpdateConfig({...config,[key]:rawVal})
 } else if(kind==='number-percent'){
 if(!isNaN(Number(rawVal))&&Number(rawVal)>=0) onUpdateConfig({...config,[key]:Number(rawVal)})
 }
 setEditField(null)
 }

 const pickLogo=()=>logoInputRef.current?.click()
 const handleLogoFile=async(e)=>{
   const file=e.target.files?.[0]
   e.target.value=''
   if(!file) return
   if(!file.type.startsWith('image/')) return alert('Choisissez un fichier image.')
   setLogoBusy(true)
   try{
     const dataUrl=await resizeImageFile(file,256)
     onUpdateConfig({...config,logo:dataUrl})
   }catch(err){
     alert("Impossible de charger cette image.")
   }finally{
     setLogoBusy(false)
   }
 }
 const resetLogo=()=>{
   const cfg={...config}; delete cfg.logo
   onUpdateConfig(cfg)
 }

 const [appLogoVersion,setAppLogoVersion]=useState(0)
 const appLogoInputRef=useRef(null)
 const [appLogoBusy,setAppLogoBusy]=useState(false)
 const pickAppLogo=()=>appLogoInputRef.current?.click()
 const handleAppLogoFile=async(e)=>{
   const file=e.target.files?.[0]
   e.target.value=''
   if(!file) return
   if(!file.type.startsWith('image/')) return alert('Choisissez un fichier image.')
   setAppLogoBusy(true)
   try{
     const dataUrl=await resizeImageFile(file,256)
     setAppLogo(dataUrl)
     setAppLogoVersion(v=>v+1)
   }catch(err){
     alert("Impossible de charger cette image.")
   }finally{
     setAppLogoBusy(false)
   }
 }
 const resetAppLogoIcon=()=>{
   resetAppLogo()
   setAppLogoVersion(v=>v+1)
 }

 const startPinChange=()=>{setPinError('');setPinSuccess(false);setPinFlow(hasPin?'verify':'new')}
 const cancelPin=()=>{setPinFlow(null);setNewPin('');setPinError('')}
 const handlePinStep=pin=>{
 if(pinFlow==='verify'){if(pin!==config.pin){setPinError('PIN incorrect');return}setPinError('');setPinFlow('new')}
 else if(pinFlow==='new'){setNewPin(pin);setPinFlow('confirm')}
 else if(pinFlow==='confirm'){
 if(pin!==newPin){setPinError('Les PIN ne correspondent pas');return}
 onUpdateConfig({...config,pin});setPinFlow(null);setNewPin('');setPinError('');setPinSuccess(true);setTimeout(()=>setPinSuccess(false),3000)
 }
 }
 const disablePin=()=>{setPinError('');setPinFlow('disable')}
 const handleDisableVerify=pin=>{
 if(pin!==config.pin){setPinError('PIN incorrect');return}
 const cfg={...config};delete cfg.pin;onUpdateConfig(cfg);setPinFlow(null);setPinError('');setPinSuccess(true);setTimeout(()=>setPinSuccess(false),3000)
 }
 const exportData=()=>{
 const blob=new Blob([JSON.stringify({config,members,payments,payouts},null,2)],{type:'application/json'})
 const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='izinjangi_backup.njg';a.click();URL.revokeObjectURL(url)
 }
 const exportCSV=()=>{
 const rows=[['Date','Membre','Tour','Cycle','Montant','Mode','Type','Reçu'],...payments.map(p=>[p.date,p.memberName,p.slotOrder||'',p.cycle,p.amount,p.mode,p.type,p.receiptNum||''])]
 const csv=rows.map(r=>r.join(',')).join('\n');const blob=new Blob([csv],{type:'text/csv'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='izinjangi_paiements.csv';a.click();URL.revokeObjectURL(url)
 }
 const resetApp=()=>{
 setResetFlow('step1')
 }
 const handleResetPinVerify=pin=>{
 if(pin!==config.pin){setResetPinError('PIN incorrect');return}
 setResetPinError('');setResetFlow('step2')
 }
 const pinModalProps=()=>{
 if(pinFlow==='verify') return {title:'Entrez votre PIN actuel', sub:'Vérification avant modification'}
 if(pinFlow==='new') return {title:'Nouveau PIN', sub:'Choisissez 4 chiffres'}
 if(pinFlow==='confirm') return {title:'Confirmer le nouveau PIN', sub:'Ressaisissez les 4 chiffres'}
 if(pinFlow==='disable') return {title:'Entrez votre PIN actuel', sub:'Pour désactiver la protection'}
 return {}
 }

 return (
 <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
 {pinFlow&&<PinModal {...pinModalProps()} error={pinError} onClearError={()=>setPinError('')} onConfirm={pinFlow==='disable'?handleDisableVerify:handlePinStep} onCancel={cancelPin}/>}
 {saOpen&&<SuperAdmin onClose={()=>setSaOpen(false)}/>}
 {securityModalOpen&&<SecurityQuestionModal config={config} onSave={(q,h)=>{onUpdateConfig({...config,securityQuestion:q,securityAnswerHash:h});setSecurityModalOpen(false)}} onCancel={()=>setSecurityModalOpen(false)}/>}
 {editField&&<EditFieldModal title={editField.title} placeholder={editField.placeholder} initialValue={String(editField.value??'')} multiline={editField.kind==='textarea'} type={editField.kind==='date'?'date':editField.kind.startsWith('number')?'number':'text'} onSave={saveEdit} onCancel={closeEdit}/>}
 {datesModalOpen&&<CotisationDatesModal config={config} onSave={(vals)=>{onUpdateConfig({...config,...vals});setDatesModalOpen(false)}} onCancel={()=>setDatesModalOpen(false)}/>}
 {currencyModalOpen&&<CurrencyModal current={config.currency} onSave={(cur)=>{onUpdateConfig({...config,currency:cur});setCurrencyModalOpen(false)}} onCancel={()=>setCurrencyModalOpen(false)}/>}
 {resetFlow==='pin'&&<PinModal title="Entrez votre PIN actuel" sub="Vérification avant réinitialisation" error={resetPinError} onClearError={()=>setResetPinError('')} onConfirm={handleResetPinVerify} onCancel={()=>{setResetFlow(null);setResetPinError('')}}/>}
 {resetFlow==='step1'&&(
 <div style={{position:'fixed',inset:0,backgroundColor:'rgba(0,0,0,0.45)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:1000,padding:20}}>
 <div style={{backgroundColor:C.white,borderRadius:14,padding:20,width:'100%',maxWidth:340,boxShadow:'0 10px 40px rgba(0,0,0,0.2)'}}>
 <div style={{fontSize:15,fontWeight:700,color:C.text,marginBottom:8}}>Réinitialiser l'application ?</div>
 <div style={{fontSize:13,color:C.text2,marginBottom:18,lineHeight:1.4}}>Membres, paiements, tours et configuration seront tous supprimés.</div>
 <div style={{display:'flex',gap:8}}>
 <button onClick={()=>setResetFlow(null)} style={{flex:1,padding:12,backgroundColor:C.gr,color:C.text2,border:'none',borderRadius:10,fontSize:14,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Annuler</button>
 <button onClick={()=>{setResetPinError('');setResetFlow(hasPin?'pin':'step2')}} style={{flex:1,padding:12,backgroundColor:'#D64545',color:'#fff',border:'none',borderRadius:10,fontSize:14,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>Continuer</button>
 </div>
 </div>
 </div>
 )}
 {resetFlow==='step2'&&(
 <div style={{position:'fixed',inset:0,backgroundColor:'rgba(0,0,0,0.45)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:1000,padding:20}}>
 <div style={{backgroundColor:C.white,borderRadius:14,padding:20,width:'100%',maxWidth:340,boxShadow:'0 10px 40px rgba(0,0,0,0.2)'}}>
 <div style={{fontSize:15,fontWeight:700,color:'#D64545',marginBottom:8}}>Action irréversible</div>
 <div style={{fontSize:13,color:C.text2,marginBottom:18,lineHeight:1.4}}>Cette suppression est définitive et ne peut pas être annulée.</div>
 <div style={{display:'flex',gap:8}}>
 <button onClick={()=>setResetFlow(null)} style={{flex:1,padding:12,backgroundColor:C.gr,color:C.text2,border:'none',borderRadius:10,fontSize:14,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Annuler</button>
 <button onClick={()=>{setResetFlow(null);onReset()}} style={{flex:1,padding:12,backgroundColor:'#D64545',color:'#fff',border:'none',borderRadius:10,fontSize:14,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>Réinitialiser</button>
 </div>
 </div>
 </div>
 )}
 {confirmCycleOpen==='confirm'&&(
 <div style={{position:'fixed',inset:0,backgroundColor:'rgba(0,0,0,0.45)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:1000,padding:20}}>
 <div style={{backgroundColor:C.white,borderRadius:14,padding:20,width:'100%',maxWidth:340,boxShadow:'0 10px 40px rgba(0,0,0,0.2)'}}>
 <div style={{fontSize:15,fontWeight:700,color:C.text,marginBottom:8}}>Passer au cycle suivant ?</div>
 <div style={{fontSize:13,color:C.text2,marginBottom:18,lineHeight:1.4}}>Vous allez passer du cycle {currentCycleNow} au cycle {currentCycleNow+1} sur {nbSlotsTotal}.</div>
 <div style={{display:'flex',gap:8}}>
 <button onClick={()=>setConfirmCycleOpen(false)} style={{flex:1,padding:12,backgroundColor:C.gr,color:C.text2,border:'none',borderRadius:10,fontSize:14,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Annuler</button>
 <button onClick={()=>{onUpdateConfig({...config,currentCycle:currentCycleNow+1});setConfirmCycleOpen(false)}} style={{flex:1,padding:12,backgroundColor:C.g,color:'#fff',border:'none',borderRadius:10,fontSize:14,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>Confirmer</button>
 </div>
 </div>
 </div>
 )}
 {confirmCycleOpen==='blocked'&&(
 <div style={{position:'fixed',inset:0,backgroundColor:'rgba(0,0,0,0.45)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:1000,padding:20}}>
 <div style={{backgroundColor:C.white,borderRadius:14,padding:20,width:'100%',maxWidth:340,boxShadow:'0 10px 40px rgba(0,0,0,0.2)'}}>
 <div style={{fontSize:15,fontWeight:700,color:C.text,marginBottom:8}}>Dernier cycle atteint</div>
 <div style={{fontSize:13,color:C.text2,marginBottom:18,lineHeight:1.4}}>Impossible d'avancer davantage : vous êtes déjà au cycle {currentCycleNow} sur {nbSlotsTotal}.</div>
 <button onClick={()=>setConfirmCycleOpen(false)} style={{width:'100%',padding:12,backgroundColor:C.g,color:'#fff',border:'none',borderRadius:10,fontSize:14,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>OK</button>
 </div>
 </div>
 )}
 <div style={{backgroundColor:C.g,padding:'calc(env(safe-area-inset-top) + 14px) 16px 16px',flexShrink:0}}>
 <div style={{color:'#fff',fontSize:17,fontWeight:700}}>Paramètres</div>
 <div style={{color:'rgba(255,255,255,0.8)',fontSize:11,marginTop:2}}>{config.tontineName}</div>
 </div>
 <div style={{flex:1,overflowY:'auto',paddingBottom:80}}>
 <div style={{backgroundColor:C.gl,border:`1px solid #5DCAA5`,borderRadius:10,margin:'12px 14px',padding:14,display:'flex',alignItems:'center',gap:10}}>
 <Logo src={config.logo} size={36} bg="#fff" radius={10} border/>
 <div>
 <div style={{fontSize:14,fontWeight:700,color:C.gd}}>{config.tontineName}</div>
 <div style={{fontSize:11,color:C.g2,marginTop:2}}>{members.length} membres · {config.nbSlots||config.nbMembers||'?'} tours · {fmt(config.cotisation,sym)}/{config.frequency||'mois'}</div>
 <div style={{fontSize:11,color:C.text2,marginTop:1}}>Cycle {config.currentCycle||1} en cours</div>
 </div>
 </div>

 <Section icon={Save} bgIcon={C.gl} fgIcon={C.gd} title="Sauvegarde Google Drive" sub={googleUser?'Connecté':'Non connecté'}>
 <div style={{padding:'0 14px 14px'}}>
 <GoogleSyncButton
 googleUser={googleUser}
 connect={connect}
 disconnect={disconnect}
 onSync={()=>syncAssociation(assocId)}
 storageKeySuffix={'_'+assocId}
 />
 </div>
 </Section>

 <Section icon={ImageUp} bgIcon={C.pur} fgIcon={C.purd} title="Apparence" sub="Logo de la tontine">
   <input ref={logoInputRef} type="file" accept="image/*" onChange={handleLogoFile} style={{display:'none'}}/>
   <div style={{padding:'14px',display:'flex',alignItems:'center',gap:14}}>
     <Logo src={config.logo} size={56} bg="#fff" radius={14} border/>
     <div style={{flex:1,display:'flex',flexDirection:'column',gap:8}}>
       <button onClick={pickLogo} disabled={logoBusy} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:7,backgroundColor:C.gl,color:C.gd,border:'none',borderRadius:9,padding:'9px 12px',fontSize:13,fontWeight:700,cursor:logoBusy?'default':'pointer'}}>
         <ImageUp size={15}/> {logoBusy?'Chargement…':config.logo?'Changer le logo':'Ajouter un logo'}
       </button>
       {config.logo && (
         <button onClick={resetLogo} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:7,backgroundColor:'transparent',color:C.text2,border:`1px solid ${C.grb}`,borderRadius:9,padding:'8px 12px',fontSize:12,fontWeight:600,cursor:'pointer'}}>
           <RotateCcw size={13}/> Revenir au logo par défaut
         </button>
       )}
     </div>
   </div>
   <div style={{padding:'0 14px 14px',borderTop:`1px solid ${C.gr}`}}>
     <input ref={appLogoInputRef} type="file" accept="image/*" onChange={handleAppLogoFile} style={{display:'none'}}/>
     <div style={{display:'flex',alignItems:'center',gap:14,paddingTop:14}}>
       <div style={{width:56,height:56,borderRadius:14,overflow:'hidden',border:`1px solid ${C.grb}`,flexShrink:0}}>
         <img key={appLogoVersion} src={getAppLogo() || tontineLogoDefault} alt="Icône app" style={{width:'100%',height:'100%',objectFit:'cover'}}/>
       </div>
       <div style={{flex:1,display:'flex',flexDirection:'column',gap:8}}>
         <div style={{fontSize:12,color:C.text2}}>Icône par défaut de l'app (écrans de sélection et création de tontine)</div>
         <button onClick={pickAppLogo} disabled={appLogoBusy} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:7,backgroundColor:C.pur,color:C.purd,border:'none',borderRadius:9,padding:'9px 12px',fontSize:13,fontWeight:700,cursor:appLogoBusy?'default':'pointer'}}>
           <ImageUp size={15}/> {appLogoBusy?'Chargement…':'Changer l\'icône par défaut'}
         </button>
         {getAppLogo() && (
           <button onClick={resetAppLogoIcon} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:7,backgroundColor:'transparent',color:C.text2,border:`1px solid ${C.grb}`,borderRadius:9,padding:'8px 12px',fontSize:12,fontWeight:600,cursor:'pointer'}}>
             <RotateCcw size={13}/> Revenir à l'icône par défaut
           </button>
         )}
       </div>
     </div>
   </div>
 </Section>

 <Section icon={Repeat2} bgIcon={C.gl} fgIcon={C.gd} title="Tontine" sub="Nom, cotisation, cycle">
 <Item icon={Pencil} bg={C.gl} fg={C.gd} label="Nom de la tontine" sub={config.tontineName} right={<ChevronRight size={16} color={C.text2}/>}
 onClick={()=>openEdit({key:'tontineName',kind:'text',title:'Nom de la tontine',placeholder:'Nom de la tontine',value:config.tontineName||''})}/>
 <Item icon={ClipboardList} bg={C.bll} fg={C.bld} label="Description" sub={config.description||'Non définie'} right={<ChevronRight size={16} color={C.text2}/>}
 onClick={()=>openEdit({key:'description',kind:'textarea',title:'Description de la tontine',placeholder:'Décrivez la tontine…',value:config.description||''})}/>
 <Item icon={ShieldCheck} bg={C.pur} fg={C.purd} label="Règlement" sub={config.reglement?`${config.reglement.slice(0,40)}${config.reglement.length>40?'…':''}`:'Non défini'} right={<ChevronRight size={16} color={C.text2}/>}
 onClick={()=>openEdit({key:'reglement',kind:'textarea',title:'Règlement de la tontine',placeholder:'Règles à respecter…',value:config.reglement||''})}/>
 <Item icon={Users} bg={C.gl} fg={C.gd} label="Places max par membre" sub={config.maxSlotsPerMember?`${config.maxSlotsPerMember} places max`:'Illimité'} right={<ChevronRight size={16} color={C.text2}/>}
 onClick={()=>openEdit({key:'maxSlotsPerMember',kind:'number-optional-positive',title:'Places max par membre',placeholder:'Laisser vide = illimité',value:config.maxSlotsPerMember||''})}/>
 <Item icon={Coins} bg={C.ambl} fg={C.ambd} label="Montant cotisation" sub={`${fmt(config.cotisation,sym)} / ${config.frequency||'mois'}`} right={<ChevronRight size={16} color={C.text2}/>}
 onClick={()=>openEdit({key:'cotisation',kind:'number-required',title:'Montant de la cotisation',placeholder:'Ex: 65000',value:config.cotisation||''})}/>
 <Item icon={Coins} bg={C.gl} fg={C.gd} label="Devise" sub={config.currency?`${config.currency.name} (${config.currency.symbol||config.currency.code})`:'Non définie'} right={<ChevronRight size={16} color={C.text2}/>}
 onClick={()=>setCurrencyModalOpen(true)}/>
 <Item icon={CalendarClock} bg={C.ambl} fg={C.ambd} label="Date de début" sub={config.startDate?fmtDate(config.startDate):'Non définie'} right={<ChevronRight size={16} color={C.text2}/>}
 onClick={()=>openEdit({key:'startDate',kind:'date',title:'Date de début de la tontine',placeholder:'',value:config.startDate||''})}/>
 <Item icon={CalendarClock} bg={C.bll} fg={C.bld} label="Dates/jours de cotisation" sub={
   config.frequencyUnit==='jour' ? 'Chaque jour'
   : (config.cotisationDates?.filter(Boolean)?.length ? `Jour(s) ${config.cotisationDates.filter(Boolean).join(', ')} du mois`
   : (config.cotisationDays?.filter(Boolean)?.length ? config.cotisationDays.filter(Boolean).join(', ') : 'Non configuré'))
 } right={<ChevronRight size={16} color={C.text2}/>} onClick={()=>setDatesModalOpen(true)}/>
 <Item icon={CalendarClock} bg={C.bll} fg={C.bld} label="Nombre de tours" sub={`${config.nbSlots||config.nbMembers||'?'} tours`} right={<ChevronRight size={16} color={C.text2}/>}/>
 <Item icon={Percent} bg={C.ambl} fg={C.ambd} label="Pénalité de retard" sub={`${config.penaltyRate||0}% par cycle de retard`} right={<ChevronRight size={16} color={C.text2}/>}
 onClick={()=>openEdit({key:'penaltyRate',kind:'number-percent',title:'Taux de pénalité',placeholder:'0 pour désactiver',value:config.penaltyRate||0})}/>
 <Item icon={ShieldCheck} bg={C.pur} fg={C.purd} label="Contrôle de crédibilité" sub="Alerte au versement selon l'historique de paiement" right={<div style={{width:46,height:26,borderRadius:13,backgroundColor:(config.fraudControl!==false)?C.g:C.grb,position:'relative',transition:'background .2s',flexShrink:0}}><div style={{position:'absolute',top:3,left:(config.fraudControl!==false)?23:3,width:20,height:20,borderRadius:10,backgroundColor:'#fff',boxShadow:'0 1px 3px rgba(0,0,0,.3)',transition:'left .2s'}}/></div>}
 onClick={()=>onUpdateConfig({...config,fraudControl:!(config.fraudControl!==false)})}/>
 <Item icon={ShieldCheck} bg={C.pur} fg={C.purd} label="Question de sécurité" sub={config.securityQuestion?'Définie — permet de réinitialiser le PIN':'Non définie — PIN non récupérable'} right={<ChevronRight size={16} color={C.text2}/>} onClick={()=>setSecurityModalOpen(true)}/>
 <Item icon={RotateCw} bg={C.pur} fg={C.purd} label="Avancer au cycle suivant" sub={currentCycleNow>=nbSlotsTotal?`Dernier cycle atteint (${currentCycleNow}/${nbSlotsTotal})`:`Actuellement : Cycle ${currentCycleNow}/${nbSlotsTotal}`} right={<ChevronRight size={16} color={currentCycleNow>=nbSlotsTotal?C.grb:C.text2}/>}
 onClick={()=>{if(currentCycleNow>=nbSlotsTotal){setConfirmCycleOpen('blocked')}else{setConfirmCycleOpen('confirm')}}}/>
 </Section>

 <Section icon={WalletCards} bgIcon={C.rdl} fgIcon={C.rd} title="Cas sociaux" sub="Autres frais et de caisse">
 <Item icon={Banknote} bg={C.rdl} fg={C.rd} label="Autres frais" sub={config.fraisDeuil?`${fmt(config.fraisDeuil,sym)}`:'Non défini — les membres ne paient rien'} right={<ChevronRight size={16} color={C.text2}/>}
 onClick={()=>openEdit({key:'fraisDeuil',kind:'number-optional',title:'Autres frais',placeholder:'Laisser vide = désactivé',value:config.fraisDeuil||''})}/>
 <Item icon={WalletCards} bg={C.rdl} fg={C.rd} label="Frais de caisse" sub={config.fraisCaisse?`${fmt(config.fraisCaisse,sym)}`:'Non défini — les membres ne paient rien'} right={<ChevronRight size={16} color={C.text2}/>}
 onClick={()=>openEdit({key:'fraisCaisse',kind:'number-optional',title:'Frais de caisse',placeholder:'Laisser vide = désactivé',value:config.fraisCaisse||''})}/>
 </Section>

 <Section icon={ReceiptText} bgIcon={C.pur} fgIcon={C.purd} title="Impression & Partage" sub="PDF, WhatsApp, format reçu">
 <Item icon={Printer} bg={C.pur} fg={C.purd} label="Format de reçu" sub="PDF A6 — Compatible 58mm" right={<Badge label="Actif" type="ok"/>}/>
 <Item icon={Share2} bg={C.gl} fg={C.gd} label="Partage WhatsApp" sub="Envoie le PDF en pièce jointe" right={<Badge label="Actif" type="ok"/>}/>
 </Section>

 <Section icon={ShieldCheck} bgIcon={C.rdl} fgIcon={C.rd} title="Sécurité" sub={hasPin?'PIN activé':'PIN désactivé'}>
 {pinSuccess&&<div style={{margin:'10px 14px 0',backgroundColor:C.gl,border:`1px solid #5DCAA5`,borderRadius:8,padding:'8px 12px',fontSize:12,color:C.gd,fontWeight:600}}>{hasPin?'PIN mis à jour':'PIN désactivé'}</div>}
 <div style={{padding:'12px 14px'}}>
 <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10}}>
 <div style={{display:'flex',alignItems:'center',gap:10}}>
 <IconCircle icon={KeyRound} bg={C.rdl} fg={C.rd} size={30} iconSize={14}/>
 <div>
 <div style={{fontSize:13,fontWeight:500,color:C.text}}>Code PIN</div>
 <div style={{fontSize:11,color:C.text2,marginTop:1}}>{hasPin?'Protection active — 4 chiffres':'Aucun PIN défini'}</div>
 </div>
 </div>
 <Toggle on={hasPin} onChange={hasPin?disablePin:startPinChange}/>
 </div>
 <button onClick={startPinChange} style={{width:'100%',padding:'9px 12px',backgroundColor:hasPin?C.pur:C.gl,color:hasPin?C.purd:C.gd,border:'none',borderRadius:8,fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
 {hasPin?'Modifier le PIN':'Définir un PIN'}
 </button>
 </div>
 </Section>

 <Section icon={Package} bgIcon={C.bll} fgIcon={C.bld} title="Données" sub="Export, statistiques, backup">
 <Item icon={BarChart3} bg={C.ambl} fg={C.ambd} label="Statistiques" sub={`${totalPay} paiements · ${totalPayout} versements · ${(dataSize/1024).toFixed(1)} Ko`}/>
 <Item icon={Save} bg={C.gl} fg={C.gd} label="Sauvegarde automatique" sub="Locale · Chaque action" right={<Toggle on={autoSave} onChange={()=>setAutoSave(v=>!v)}/>}/>
 <Item icon={Download} bg={C.gl} fg={C.gd} label="Exporter sauvegarde (.njg)" sub="Fichier complet JSON" right={<ChevronRight size={16} color={C.text2}/>} onClick={exportData}/>
 <Item icon={ClipboardList} bg={C.bll} fg={C.bld} label="Exporter CSV" sub="Tous les paiements" right={<ChevronRight size={16} color={C.text2}/>} onClick={exportCSV}/>
 </Section>

 <Section icon={TriangleAlert} bgIcon={C.rdl} fgIcon={C.rd} title="Zone de danger" sub="Réinitialisation">
 <Item icon={Trash2} bg={C.rdl} fg={C.rd} label="Réinitialiser l'application" sub="Supprime toutes les données — IRRÉVERSIBLE" right={<ChevronRight size={16} color={C.rd}/>} onClick={resetApp}/>
 </Section>

 <div style={{textAlign:'center',padding:16,fontSize:11,color:C.text2}}>
 <div onClick={()=>{const r=diagRef.current;const now=Date.now();r.n=(now-r.t>2500)?1:r.n+1;r.t=now;if(r.n>=5){r.n=0;alert(['innerH='+window.innerHeight,'screenH='+screen.height,'vvH='+(window.visualViewport?Math.round(window.visualViewport.height):'-'),'standalone='+(window.navigator.standalone===true),'app-h='+getComputedStyle(document.documentElement).getPropertyValue('--app-h'),'rootH='+Math.round((document.getElementById('root')||{getBoundingClientRect:()=>({height:0})}).getBoundingClientRect().height)].join('\n'))}}} style={{fontWeight:700,color:C.g,userSelect:'none',WebkitUserSelect:'none'}}>Likelemba v1.0</div>
 <div onClick={()=>{const now=Date.now();const r=saRef.current;r.n=(now-r.t>2500)?1:r.n+1;r.t=now;if(r.n>=7){r.n=0;setSaOpen(true)}}} style={{marginTop:3,letterSpacing:0.4,userSelect:'none',WebkitUserSelect:'none'}}>Powered by IZIsoft</div>
 </div>
 </div>
 </div>
 )
}

export default {TontineSelectScreen,SetupScreen,LockScreen,HomeScreen,MembresScreen,AddMembreScreen,FicheMembreScreen,PaiementScreen,ImpayesScreen,RapportScreen,ParametresScreen}
