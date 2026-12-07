import { normalizeQuotaRefusal } from '@/lib/quotaRefusal'

/**
 * The error event of the realtime, which ends an answer the stack accepted
 */
export class ChatEventError extends Error {
  /**
   * @param {unknown} message - the message of the event, which the stack may
   * leave out
   * @param {object|null} [event] - the event itself: some errors say more
   * than their message
   */
  constructor(message, event = null) {
    super(typeof message === 'string' ? message : '')
    this.name = 'ChatEventError'
    this.event = event
  }
}

/**
 * The kinds of errors that may go away when the answer is asked again
 */
export const RETRYABLE_KINDS = ['rate_limit', 'server', 'network', 'generic']

const NETWORK_MESSAGE = /Failed to fetch|Network request failed/
// Whole phrases: a word holding "rate" or "token", or a "context deadline
// exceeded" of the stack, is no such error
const RATE_LIMIT_MESSAGE = /\b429\b|rate.?limit|too many requests/i
const CONTEXT_TOO_LARGE_MESSAGE =
  /context (length|window)|(max|too many|exceed\w*).{0,20}tokens?/i

function getKindOfStatus(status) {
  if (status === 401 || status === 403) return 'auth'
  if (status === 429) return 'rate_limit'
  if (status === 413) return 'context_too_large'
  if (status >= 500) return 'server'
  return 'generic'
}

function getKindOfEventMessage(message) {
  if (RATE_LIMIT_MESSAGE.test(message)) return 'rate_limit'
  if (CONTEXT_TOO_LARGE_MESSAGE.test(message)) return 'context_too_large'
  return 'server'
}

function getKindOfError(error, message) {
  if (error instanceof ChatEventError) return getKindOfEventMessage(message)
  if (error instanceof TypeError || NETWORK_MESSAGE.test(message)) {
    return 'network'
  }
  return message === '' ? 'server' : 'generic'
}

/**
 * @typedef {'auth'|'rate_limit'|'quota'|'context_too_large'|'server'|'network'|'generic'} ChatErrorKind
 */

/**
 * @param {unknown} error - what a request to the chat of the stack threw: a
 * FetchError of cozy-stack-client with the HTTP status, a ChatEventError, or
 * the TypeError of a fetch without network
 * @returns {{ kind: ChatErrorKind, status?: number, message?: string } & import('@/lib/quotaRefusal').QuotaRefusal}
 * `window` and `resetsAt` come with the kind `quota` only
 */
export function classifyChatError(error) {
  const status = typeof error?.status === 'number' ? error.status : null
  const message = typeof error?.message === 'string' ? error.message : ''
  const details = {
    ...(status !== null && { status }),
    ...(message !== '' && { message })
  }
  const refusal =
    error instanceof ChatEventError ? normalizeQuotaRefusal(error.event) : null

  if (refusal) return { kind: 'quota', ...refusal, ...details }

  return {
    kind:
      status !== null
        ? getKindOfStatus(status)
        : getKindOfError(error, message),
    ...details
  }
}
