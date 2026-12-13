import { Link } from 'react-router-dom'
import type { useNewsletterPreferences } from '../lib/newsletterPreferences'

export function NewsletterDelivery({ accountID, consent, onSignIn }: {
  accountID?: string
  consent: ReturnType<typeof useNewsletterPreferences>
  onSignIn: () => void
}) {
  const { data, error, busy, refresh, change } = consent
  return <details className="newsletter-delivery">
    <summary>Newsletter notifications</summary>
    {!accountID ? <p><button type="button" className="text-button" onClick={onSignIn}>Sign in</button> to choose how Atlas tells you about new issues.</p> : <>
      {error && <p role="alert">{error} <button className="text-button" type="button" onClick={() => void refresh()}>Reload preferences</button></p>}
      {!data && !error && <p role="status">Loading preferences…</p>}
      {data && <>
        <label className="newsletter-choice"><input type="checkbox" checked={data.inApp} disabled={busy} onChange={e => void change({ inApp: e.target.checked })} /> In-app notifications</label>
        <p className="newsletter-help">New issues appear here and on the Feed, not as device push notifications.</p>
        <label className="newsletter-choice" htmlFor="newsletter-email-choice">Email subscription</label>
        <select id="newsletter-email-choice" value={data.emailChoice} disabled={busy || !data.verifiedEmail}
          onChange={e => void change({ email: e.target.value === 'on' })}>
          <option value="unset" disabled>Not chosen here</option>
          <option value="on">Send me each issue</option>
          <option value="off">Don’t send me issues</option>
        </select>
        <p className="newsletter-help" role="status">
          {!data.verifiedEmail || data.emailState === 'verification_required' ? 'Verify your account email or choose again for your new address.'
            : data.emailState === 'pending' ? 'Email choice saved. Waiting for Resend to sync.'
              : data.emailState === 'suppressed' ? 'Your email provider preference blocks delivery. Atlas hasn’t overridden it.'
                : data.emailState === 'error' ? 'Email choice saved, but it hasn’t synced to Resend.'
                  : data.emailState === 'synced' ? (data.emailChoice === 'on' ? 'Subscribed to Atlas Week Ahead.' : 'Unsubscribed from Atlas Week Ahead.') : 'Existing email subscriptions are unchanged until you make a choice.'}
        </p>
        {data.emailState === 'error' && data.verifiedEmail && <button type="button" className="quiet-button" disabled={busy} onClick={() => void change({ retryEmail: true })}>Retry email sync</button>}
      </>}
    </>}
  </details>
}
export function NewsletterInbox({ data, busy, markRead }: Pick<ReturnType<typeof useNewsletterPreferences>, 'data' | 'busy' | 'markRead'>) {
  if (!data?.unread.length) return null
  return <section className="newsletter-inbox" aria-label="Unread newsletter alerts">
    <h2>New issues</h2>
    {data.unread.map(issue => <div key={issue.slug}>
      <Link to={`/app/newsletter/${issue.slug}`}>{issue.title}</Link>
      <button type="button" className="quiet-button" disabled={busy} aria-label={`Mark ${issue.title} as read`} onClick={() => void markRead(issue.slug)}>Mark read</button>
    </div>)}
  </section>
}
