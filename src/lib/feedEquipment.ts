import { metaFor } from './tonightTargets'
export type Equipment = 'eye' | 'binoculars' | 'small' | 'large'

export const EQUIPMENT_OPTIONS: ReadonlyArray<{ value: Equipment; label: string }> = [
  { value: 'eye', label: 'Naked eye' },
  { value: 'binoculars', label: 'Binoculars' },
  { value: 'small', label: 'Small scope' },
  { value: 'large', label: 'Large scope' },
]

export function matchesEquipment(kind: string, equipment: Equipment): boolean {
  const meta = metaFor(kind)
  if (meta.nakedEyeVisible) return true
  if (equipment === 'eye') return false
  if (meta.binocularFriendly === true) return true
  return (equipment === 'small' || equipment === 'large') && meta.telescopeFriendly === true
}
