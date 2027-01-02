import { atlasBillingFetch, pb } from './pocketbase'

export async function startPolarCheckout(): Promise<string> {
  const account = pb.authStore.record?.id
  if (!account || !pb.authStore.isValid) throw new Error('Sign in first')
  const res = await atlasBillingFetch<{ url: string }>('/checkout/polar', { method: 'POST' })
  if (pb.authStore.record?.id !== account || !pb.authStore.isValid) throw new Error('Account changed')
  // A checkout flag has no authority. This non-secret owner marker only
  // allows the existing reconciliation endpoint to be retried after return.
  if (new URL(res.url).protocol !== 'https:') throw new Error('Invalid checkout URL')
  try { sessionStorage.setItem('atlas-pending-polar', account) } catch { /* blocked storage */ }
  return res.url
}
