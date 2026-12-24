import { useEffect, useState } from 'react'
import { refreshChristmasGrant } from '../lib/auth'
import { atlasBillingFetch } from '../lib/pocketbase'
type Challenge = { start: string; end: string; now: string; tasks: { id:string; title:string; detail:string }[]; completed:string[]; candidate:boolean; grantExpiresAt:string|null }
const route = '/challenge/christmas-2026-seven'
export function ChristmasChallenge({ userId }: { userId:string }) {
  const [state,setState] = useState<Challenge>()
  const [note,setNote] = useState('')
  const [task,setTask] = useState('')
  const [confirmed,setConfirmed] = useState(false)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  useEffect(() => {
    let active = true
    setState(undefined); setTask(''); setNote(''); setConfirmed(false); setError('')
    void atlasBillingFetch<Challenge>(route,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
      .then(s=>{if(active)setState(s)}).catch(()=>{if(active)setError('Sign in and connect to load challenge progress.')})
    return ()=>{active=false}
  },[userId])
  const open = state && state.now >= state.start && state.now < state.end
  const save = async () => {
    setBusy(true);setError('')
    try {
      const next = await atlasBillingFetch<Challenge>(route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({task,note,attested:confirmed})})
      setState(next);setTask('');setNote('');setConfirmed(false);void refreshChristmasGrant(userId)
    } catch {setError('Unable to record that activity. Check your connection and try again.')}
    finally {setBusy(false)}
  }
  return <section className="skills-tree" aria-label="Christmas sky challenge">
    <h2>Seven Christmas skies</h2><p>Seven activities, any order. Wait for clear skies rather than guessing. Progress is saved to your Atlas account.</p>
    {!state ? <p role="status">{error || 'Loading challenge…'}</p> : <>
      <p>{new Date(state.start).toLocaleString()} – {new Date(state.end).toLocaleString()} · {state.completed.length}/7 complete</p>
      {state.candidate && <p role="status">{state.grantExpiresAt ? "SkyPass complimentary access until " + new Date(state.grantExpiresAt).toLocaleString() : "First finisher recorded; reward fulfillment is pending review."}</p>}
      {state.tasks.map(t => <article className="skill-node" key={t.id}><div><h3>{state.completed.includes(t.id)?'✓ ':''}{t.title}</h3><p>{t.detail}</p>
      {open&&!state.completed.includes(t.id)&&<button type="button" disabled={busy} onClick={()=>{setTask(t.id);setNote('');setConfirmed(false)}}>Record activity</button>}
      {task===t.id&&<div><label>What did you actually observe or save?<textarea value={note} maxLength={1000} onChange={e=>setNote(e.target.value)}/></label><label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I actually completed this activity.</label><button disabled={busy||!confirmed||note.trim().length<10} onClick={()=>void save()}>Save to challenge journal</button></div>}
      </div></article>)}
      {!open&&<p>Activities can only be recorded during the challenge window.</p>}
      {!!error&&<p role="alert">{error}</p>}
    </>}
  </section>
}
