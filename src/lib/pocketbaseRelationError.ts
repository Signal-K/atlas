import { ClientResponseError } from 'pocketbase'

// PocketBase validates relation fields by looking the id up, so a locally
// mirrored or fallback sky event that is not in the remote sky_events table
// fails the whole write with this 400 error.
export function isMissingRelationError(error: unknown): boolean {
  if (!(error instanceof ClientResponseError) || error.status !== 400) return false
  const text = `${error.message} ${JSON.stringify(error.response?.data ?? {})}`
  return /relation/i.test(text)
}
