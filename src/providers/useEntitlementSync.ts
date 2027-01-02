import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { refreshEntitlement, refreshEntitlementAfterCheckout, useAuth } from '../lib/auth'
import { identifyAnalyticsUser, startProductSessionRecording } from '../lib/analytics'
import { pb } from '../lib/pocketbase'
import { captureDemoAccessCodeFromUrl } from '../lib/demoAccess'

/**
 * Keeps entitlement state in sync with the server and identifies the
 * current user to analytics. Extracted from App.tsx so the app shell is
 * routing/layout only; behavior is unchanged.
 */
export function useEntitlementSync() {
  const routerLocation = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()

  useEffect(() => {
    captureDemoAccessCodeFromUrl()
  }, [])

  // Polar redirects back to `/?checkout={CHECKOUT_ID}` after a purchase, but
  // the `entitled` flag on the cached authStore record is only as fresh as
  // the last sign-in/refresh -- without this, users who complete checkout
  // and land anywhere but Settings (which independently refreshes on mount)
  // see the paywall as if nothing was purchased until they happen to open
  // Settings themselves. Strip the param after refreshing so it doesn't
  // re-trigger on every subsequent render/navigation.
  useEffect(() => {
    const params = new URLSearchParams(routerLocation.search)
    const returned = params.has('checkout')
    let pending: string | null = null
    try { pending = sessionStorage.getItem('atlas-pending-polar') } catch { /* blocked storage */ }
    if (!user || (!returned && pending !== user.id)) return
    if (returned && pending && pending !== user.id) {
      // A return for another local session cannot apply to this account.
      params.delete('checkout')
      navigate({ pathname: routerLocation.pathname, search: params.toString() }, { replace: true })
      return
    }
    if (returned) {
      try { sessionStorage.setItem('atlas-pending-polar', user.id) } catch { /* blocked storage */ }
    }
    params.delete('checkout')
    const search = params.toString()
    if (returned) navigate({ pathname: routerLocation.pathname, search: search ? `?${search}` : '' }, { replace: true })
    // Keep the account marker through a transient outage/reload. Remove only
    // after the provider-backed account state actually reports active.
    void refreshEntitlementAfterCheckout().then(() => {
      try {
        if (sessionStorage.getItem('atlas-pending-polar') === user.id && user.id === pb.authStore.record?.id && pb.authStore.record?.entitled === true) sessionStorage.removeItem('atlas-pending-polar')
      } catch { /* blocked storage */ }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the checkout param appearing
  }, [routerLocation.search, user?.id])

  // Pick up server-side entitlement changes when a user returns to this tab
  // after completing checkout or an administrator reconciles a missed order.
  useEffect(() => {
    if (!user) return
    // Reconcile immediately on app load, not only after a later focus event.
    // A user who paid while an older Atlas build was active can otherwise
    // arrive directly on a gated route with a stale cached `entitled:false`
    // record and remain paywalled until they manually press "Check purchase".
    void refreshEntitlement()
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        let pending = false
        try { pending = sessionStorage.getItem('atlas-pending-polar') === user?.id } catch { /* blocked storage */ }
        void refreshEntitlement({ force: pending })
      }
    }
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
    // `user` is a new object on every authStore change, including the
    // refreshEntitlement() call this effect itself triggers -- depending on
    // it re-fires the effect on every refresh, looping refreshEntitlement()
    // forever. Depend on the id so this only reruns on an actual sign-in/out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  useEffect(() => {
    identifyAnalyticsUser(user)
  }, [user])

  // identifyAnalyticsUser only re-runs when `user` changes. A signed-in
  // visitor who identifies on `/` and then enters `/app` still needs a
  // startSessionRecording() check once the URL matches the product trigger.
  useEffect(() => {
    if (!user) return
    startProductSessionRecording()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- id + path, not the authStore object identity
  }, [user?.id, routerLocation.pathname])
}
