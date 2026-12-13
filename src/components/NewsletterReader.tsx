import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import './newsletter.css'

type Section = { id: string; title: string; paragraphs: string[]; links: { label: string; url: string }[]; forecast?: string[][] }
type Issue = { slug: string; number: number; title: string; period: string; published: string; summary: string; sections: Section[] }
type Archive = { version: 1; issues: Issue[] }
const archivePath = '/newsletter/archive-v1.json'
const isoDate = /^\d{4}-\d{2}-\d{2}$/
const sectionID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function safeLink(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch { return false }
}

function isArchive(value: unknown): value is Archive {
  const data = value as Archive | null
  return Boolean(data?.version === 1 && Array.isArray(data.issues)
    && data.issues.every(issue => issue && typeof issue.slug === 'string' && isoDate.test(issue.slug)
      && typeof issue.published === 'string' && isoDate.test(issue.published) && issue.published === issue.slug
      && Number.isInteger(issue.number) && issue.number > 0 && typeof issue.title === 'string'
      && typeof issue.period === 'string' && typeof issue.summary === 'string'
      && Array.isArray(issue.sections) && issue.sections.length > 0
      && issue.sections.every(section => section && typeof section.id === 'string' && sectionID.test(section.id)
        && typeof section.title === 'string' && Array.isArray(section.paragraphs)
        && section.paragraphs.every(paragraph => typeof paragraph === 'string')
        && Array.isArray(section.links) && section.links.every(link => link && typeof link.label === 'string' && typeof link.url === 'string')
        && (!section.forecast || (Array.isArray(section.forecast) && section.forecast.every(row => Array.isArray(row) && row.length === 5 && row.every(cell => typeof cell === 'string')))))))
}

export function NewsletterReader({ slug }: { slug?: string }) {
  const [archive, setArchive] = useState<Archive | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    fetch(archivePath, { signal: controller.signal, credentials: 'omit' })
      .then(async response => {
        if (!response.ok) throw new Error('Archive unavailable')
        const data: unknown = await response.json()
        if (!isArchive(data)) throw new Error('Invalid archive')
        setArchive(data)
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [attempt])

  if (failed) return <section className="newsletter-reader"><p role="alert">Couldn’t load the newsletter archive.</p><button type="button" className="quiet-button" onClick={() => { setFailed(false); setAttempt(value => value + 1) }}>Try again</button></section>
  if (!archive) return <p role="status">Loading issues…</p>
  const today = new Date().toISOString().slice(0, 10)
  const issues = archive.issues.filter(issue => issue.published <= today).sort((a, b) => b.published.localeCompare(a.published))
  const issue = issues.find(item => item.slug === slug)
  if (slug && !issue) return <section className="newsletter-reader"><p>This issue isn’t available.</p><Link to="/app/newsletter">All issues</Link></section>
  if (!issue) return <section className="newsletter-reader" aria-label="Published issues">
    <p className="document-intro">Atlas’s weekly guide to what’s worth looking up for.</p>
    {!issues.length && <p>No issues yet.</p>}
    {issues.map(item => <article className="newsletter-index-item" key={item.slug}>
      <small>Issue {String(item.number).padStart(2, '0')} · {item.period}</small>
      <h2><Link to={`/app/newsletter/${item.slug}`}>{item.title}</Link></h2>
      <p>{item.summary}</p>
    </article>)}
  </section>
  return <article className="newsletter-reader">
    <Link to="/app/newsletter">← All issues</Link>
    <header className="newsletter-issue-head"><small>Issue {String(issue.number).padStart(2, '0')} · {issue.period}</small><h2>{issue.title}</h2><p>{issue.summary}</p></header>
    <p className="newsletter-archive-note">As published. Check Atlas for current observing conditions.</p>
    <nav className="newsletter-jumps" aria-label="In this issue">
      {issue.sections.map(section => <a key={section.id} href={`#${section.id}`}>{section.title}</a>)}
    </nav>
    {issue.sections.map(section => <section className="newsletter-section" id={section.id} key={section.id}>
      <h3>{section.title}</h3>
      {section.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      {section.forecast && <dl className="newsletter-forecast">{section.forecast.map(([date, sunlight, moon, cloud, verdict]) => <div key={date}><dt><time dateTime={date}>{date}</time> · {verdict}</dt><dd>Sunrise / sunset {sunlight} · Moon {moon} · Cloud {cloud}</dd></div>)}</dl>}
      {section.links.filter(link => safeLink(link.url)).map(link => <p key={link.url}><a href={link.url}>{link.label}</a></p>)}
    </section>)}
  </article>
}
