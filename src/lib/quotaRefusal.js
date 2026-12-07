const QUOTA_TYPE = 'ai_quota_exceeded'
const QUOTA_WINDOWS = ['session', 'week', 'month', 'year', 'organization']
// An instant as the quota service writes it: RFC 3339, UTC, whole seconds
const INSTANT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/

function isInstant(value) {
  if (typeof value !== 'string' || !INSTANT_PATTERN.test(value)) return false

  const time = Date.parse(value)
  // A day that the month does not have rolls into the next month: the instant
  // does not come back as it went in
  return (
    !Number.isNaN(time) &&
    new Date(time).toISOString() === value.replace('Z', '.000Z')
  )
}

/**
 * @typedef {'session'|'week'|'month'|'year'|'organization'} QuotaWindow
 *
 * @typedef {object} QuotaRefusal - what the app tells of a refusal of the AI
 * quota
 * @property {QuotaWindow} [window] - the window that is spent
 * @property {string} [resetsAt] - when it resets, as an instant
 */

/**
 * @param {unknown} event - an error event of the chat
 * @returns {QuotaRefusal|null} the refusal of the AI quota the event is, with
 * each of its fields only when the event gives a usable one; null when the
 * event is no such refusal
 */
export function normalizeQuotaRefusal(event) {
  if (event?.type !== QUOTA_TYPE) return null

  return {
    ...(QUOTA_WINDOWS.includes(event.window) && { window: event.window }),
    ...(isInstant(event.resets_at) && { resetsAt: event.resets_at })
  }
}

/**
 * What a refusal of the AI quota tells the user: which limit is reached.
 *
 * @param {QuotaRefusal} refusal
 * @param {(key: string) => string} t
 * @returns {string}
 */
export function getQuotaRefusalText({ window: quotaWindow }, t) {
  return t(
    quotaWindow ? `chat.errors.quota_${quotaWindow}` : 'chat.errors.quota'
  )
}
