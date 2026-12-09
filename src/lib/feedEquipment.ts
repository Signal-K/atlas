import { metaFor } from './tonightTargets'
export type Equipment = 'eye' | 'binoculars' | 'small' | 'large'
export function matchesEquipment(kind: string, equipment: Equipment): boolean {
  const meta = metaFor(kind)
  if (meta.nakedEyeVisible) return true
  if (equipment === 'eye') return false
  if (meta.binocularFriendly === true) return true
  return (equipment === 'small' || equipment === 'large') && meta.telescopeFriendly === true
}
