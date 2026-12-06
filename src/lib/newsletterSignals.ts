import { categoryForKind } from './eventCategories.ts'

export type NewsletterSignal = 'opened' | 'saved' | 'removed' | 'planner_selected'

/** Minimal categorical properties for learning which newsletter topics readers value. */
export function newsletterSignalProperties(kind: string, signal: NewsletterSignal, surface: string) {
  const category = categoryForKind(kind)
  if (!category) return null
  return {
    topic_id: category.id,
    signal,
    surface,
  }
}
