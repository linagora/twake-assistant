const QUOTA_TYPE = 'ai_quota_exceeded'
const QUOTA_WINDOWS = ['session', 'week', 'month', 'year', 'organization']
// An instant as the quota service writes it: RFC 3339, UTC, whole seconds
const INSTANT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
const MS_PER_MINUTE = 60 * 1000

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
 * @param {string} resetsAt - an instant, as the stack writes it
 * @param {string} lang - the language to write them in
 * @param {string} [timeZone] - an IANA time zone, the one of the user when
 * omitted
 * @returns {string|null} the date and the time of the instant, in that
 * language and time zone, rounded up to the minute: the limit is still on
 * until the instant, and a time written under it would be too early; null
 * when it is no instant
 */
export function formatResetTime(resetsAt, lang, timeZone) {
  const instant =
    Math.ceil(Date.parse(resetsAt) / MS_PER_MINUTE) * MS_PER_MINUTE
  if (Number.isNaN(instant)) return null

  return new Intl.DateTimeFormat(lang, {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone
  }).format(instant)
}

/**
 * What a refusal of the AI quota tells the user: which limit is reached, and
 * when it resets.
 *
 * @param {QuotaRefusal} refusal
 * @param {(key: string, options?: object) => string} t
 * @param {string} lang - the language of `t`, which the time is written in
 * @returns {string}
 */
export function getQuotaRefusalText(
  { window: quotaWindow, resetsAt },
  t,
  lang
) {
  const limitText = t(
    quotaWindow ? `chat.errors.quota_${quotaWindow}` : 'chat.errors.quota'
  )
  const resetTime = formatResetTime(resetsAt, lang)

  return resetTime === null
    ? limitText
    : `${limitText} ${t('chat.errors.quota_resets', { time: resetTime })}`
}
