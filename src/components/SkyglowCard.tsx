import { useEffect, useState } from 'react'
import { fetchSkyglow, skyglowAdvice, skyglowLabel, type SkyBrightness } from '../lib/skyglow'
export function SkyglowCard({ lat, lng }: { lat:number; lng:number }) {
  const [reading, setReading] = useState<SkyBrightness | null>(null)
  const [status, setStatus] = useState('loading')
  useEffect(() => {
    const controller = new AbortController()
    setReading(null);setStatus('loading')
    fetchSkyglow(lat,lng,controller.signal).then(r=>{if(!controller.signal.aborted){setReading(r);setStatus('ready')}}).catch(e=>{if(!controller.signal.aborted)setStatus(e.message)})
    return ()=>controller.abort()
  },[lat,lng])
  return <section className="sky-scorecard" aria-label="Light pollution"><span className="data-label">Light pollution</span><div className="sky-verdict"><strong>{status === 'loading' ? 'Checking…' : skyglowLabel(reading)}</strong></div>
    <p className="score-reason">{skyglowAdvice(reading) ?? (status==='limited'?'Provider limit reached. Try another time.':status==='loading'?'Checking the skyglow model.':'No reliable estimate available.')}</p>
    {reading && <><p className="data-note">Modeled skyglow · {reading.dataset.year}-{String(reading.dataset.month).padStart(2,'0')} · {reading.quality.coverageVerified?'coverage verified':'coverage unverified'}{reading.dataset.fallbackUsed?' · earlier fallback':''}</p><details><summary>What does this mean?</summary><p className="data-note">{reading.bortleClass!==null?'Estimated Bortle '+reading.bortleClass+' · ':''}{reading.sqm!==null?reading.sqm.toFixed(2)+' SQM (mag/arcsec²). ':''}Bortle 1 is darkest, 9 brightest. Higher SQM means darker skies. A model, not a live measurement. Quality: {reading.quality.status}, {reading.quality.flags.join(', ')}</p></details></>}
    <a className="source-credit" href="https://www.darkskysites.com/" target="_blank" rel="noreferrer">Light Pollution Data by DarkSkySites.com</a>
  </section>
}
