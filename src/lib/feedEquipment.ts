import { metaFor } from './tonightTargets'
export type Equipment = 'eye' | 'binoculars' | 'telescope'
export function matchesEquipment(kind: string, equipment: Equipment): boolean {
  const meta = metaFor(kind)
  if (meta.nakedEyeVisible) return true
  if (equipment === 'eye') return false
  if (meta.binocularFriendly === true) return true
  return equipment === 'telescope' && meta.telescopeFriendly === true
}
