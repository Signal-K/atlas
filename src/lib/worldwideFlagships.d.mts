import type { SkyEvent } from './db'

export interface WorldwideSources {
  generatedAt: number
  flagships: SkyEvent[]
  other: SkyEvent[]
}

export function isFlagshipKind(kind: string): boolean
export function isGeneratedWorldwideEventId(id: string): boolean

export function computeWorldwideSources(input?: { now?: Date }): Promise<WorldwideSources>

export function mergeWorldwideEvents(
  sources: WorldwideSources | null,
  catalogue?: SkyEvent[],
): { flagships: SkyEvent[]; other: SkyEvent[] }

export function buildWorldwideFlagships(input?: {
  now?: Date
  catalogue?: SkyEvent[]
}): Promise<{ flagships: SkyEvent[]; other: SkyEvent[] }>
