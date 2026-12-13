import { useCallback, useEffect, useState } from 'react'
import { pb } from './pocketbase'

export type NewsletterPreferences = {
  revision: number
  inApp: boolean
  emailChoice: 'unset' | 'on' | 'off'
  emailState: 'unset' | 'pending' | 'synced' | 'error' | 'suppressed' | 'verification_required'
  verifiedEmail: boolean
  unread: { slug: string; title: string }[]
}
type Changes = Pick<Partial<NewsletterPreferences>, 'inApp'> & { email?: boolean; retryEmail?: true }
const path = '/atlas/newsletter/preferences'

export function useNewsletterPreferences(accountID: string | undefined) {
  const [stored, setStored] = useState<{ owner: string; data?: NewsletterPreferences; error?: string }>()
  const [mutation, setMutation] = useState<string>()
  const data = stored?.owner === accountID ? stored?.data : undefined
  const error = stored?.owner === accountID ? stored?.error : undefined
  const stillCurrent = () => pb.authStore.isValid && pb.authStore.record?.id === accountID

  const refresh = useCallback(async () => {
    if (!accountID || !pb.authStore.isValid || pb.authStore.record?.id !== accountID) return
    try {
      const next = await pb.send<NewsletterPreferences>(path, { method: 'GET', requestKey: null })
      if (pb.authStore.record?.id === accountID) setStored(current => current?.owner === accountID && (current.data?.revision ?? 0) > next.revision ? current : { owner: accountID, data: next })
    } catch {
      if (pb.authStore.record?.id === accountID) {
        setStored(current => ({ owner: accountID, data: current?.owner === accountID ? current.data : undefined, error: 'Couldn’t refresh newsletter preferences.' }))
      }
    }
  }, [accountID])

  useEffect(() => {
    if (!accountID) return
    void refresh()
    const recheck = () => { if (document.visibilityState === 'visible') void refresh() }
    window.addEventListener('focus', recheck)
    return () => window.removeEventListener('focus', recheck)
  }, [accountID, refresh])

  useEffect(() => {
    if (data?.emailState !== 'pending') return
    const timer = window.setInterval(() => void refresh(), 20_000)
    return () => window.clearInterval(timer)
  }, [data?.emailState, refresh])

  async function write(route: string, body: object) {
    if (!accountID || !stillCurrent() || mutation === accountID) return
    setMutation(accountID)
    try {
      const next = await pb.send<NewsletterPreferences>(route, { method: 'POST', body, requestKey: null })
      if (stillCurrent()) setStored({ owner: accountID, data: next })
    } catch {
      if (stillCurrent()) setStored(current => ({ owner: accountID, data: current?.owner === accountID ? current.data : undefined, error: 'Couldn’t save that change. Reload preferences and try again.' }))
    } finally {
      setMutation(owner => owner === accountID ? undefined : owner)
    }
  }
  return {
    data, error, busy: !!accountID && mutation === accountID, refresh,
    change: (changes: Changes) => data ? write(path, { ...changes, revision: data.revision }) : undefined,
    markRead: (slug: string) => write('/atlas/newsletter/read', { slug }),
  }
}
