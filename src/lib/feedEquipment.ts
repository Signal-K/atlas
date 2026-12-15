import { metaFor } from './tonightTargets'

// Three viewing tiers, matching the native app: Naked eye, Binoculars,
// Telescope. Stored values from the older four-tier filter ('small', 'large')
// are mapped to 'telescope' by normalizeFeedGear in App.tsx.
export type Equipment = 'eye' | 'binoculars' | 'telescope'

export function matchesEquipment(kind: string, equipment: Equipment): boolean {
  const meta = metaFor(kind)
  if (meta.nakedEyeVisible) return true
  if (equipment === 'eye') return false
  if (meta.binocularFriendly === true) return true
  return equipment === 'telescope' && meta.telescopeFriendly === true
}
