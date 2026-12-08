import { ChatEventError, classifyChatError } from '@/lib/chatErrors'

// The error cozy-stack-client throws when the stack answers with an HTTP error
const fetchError = (status, message = 'Refused') =>
  Object.assign(new Error(message), { name: 'FetchError', status })

const QUOTA_MESSAGE =
  'AI usage limit reached: week window. It resets at 2026-12-13T23:00:00Z.'

// The error event of the chat when the AI quota of the user is spent, and the
// error the chat throws for it
function quotaError(fields = {}) {
  const event = {
    object: 'error',
    message: QUOTA_MESSAGE,
    type: 'ai_quota_exceeded',
    window: 'week',
    resets_at: '2026-12-13T23:00:00Z',
    ...fields
  }
  return new ChatEventError(event.message, event)
}

describe('classifyChatError', () => {
  it('tells an authorization error from its status', () => {
    expect(classifyChatError(fetchError(401, 'Invalid token'))).toEqual({
      kind: 'auth',
      status: 401,
      message: 'Invalid token'
    })
    expect(classifyChatError(fetchError(403)).kind).toBe('auth')
  })

  it('tells too many requests from the status or the realtime message', () => {
    expect(classifyChatError(fetchError(429))).toEqual({
      kind: 'rate_limit',
      status: 429,
      message: 'Refused'
    })
    expect(
      classifyChatError(new ChatEventError('RateLimitError: slow down'))
    ).toEqual({ kind: 'rate_limit', message: 'RateLimitError: slow down' })
    expect(classifyChatError(new ChatEventError('Error code: 429')).kind).toBe(
      'rate_limit'
    )
    expect(
      classifyChatError(new ChatEventError('rate limit exceeded')).kind
    ).toBe('rate_limit')
  })

  it('tells a context too large from the status or the realtime message', () => {
    expect(classifyChatError(fetchError(413)).kind).toBe('context_too_large')
    expect(
      classifyChatError(
        new ChatEventError("This model's maximum context length is 8192 tokens")
      ).kind
    ).toBe('context_too_large')
    expect(
      classifyChatError(new ChatEventError('Too many tokens in the request'))
        .kind
    ).toBe('context_too_large')
  })

  it('tells a server error from the status or any other realtime error', () => {
    expect(classifyChatError(fetchError(500)).kind).toBe('server')
    expect(classifyChatError(fetchError(503)).kind).toBe('server')
    expect(classifyChatError(new ChatEventError('Overloaded'))).toEqual({
      kind: 'server',
      message: 'Overloaded'
    })
  })

  it('does not take words that merely contain a pattern for a kind', () => {
    expect(
      classifyChatError(new ChatEventError('Failed to generate a response'))
        .kind
    ).toBe('server')
    expect(
      classifyChatError(new ChatEventError('context deadline exceeded')).kind
    ).toBe('server')
    expect(classifyChatError(new ChatEventError('invalid token')).kind).toBe(
      'server'
    )
  })

  it('tells a network error', () => {
    expect(classifyChatError(new TypeError('Failed to fetch'))).toEqual({
      kind: 'network',
      message: 'Failed to fetch'
    })
    expect(classifyChatError(new TypeError('Load failed')).kind).toBe('network')
    expect(classifyChatError(new Error('Network request failed')).kind).toBe(
      'network'
    )
  })

  it('tells a generic error for another status or another error', () => {
    expect(classifyChatError(fetchError(400, 'Bad Request'))).toEqual({
      kind: 'generic',
      status: 400,
      message: 'Bad Request'
    })
    expect(
      classifyChatError(new Error('No message in the conversation'))
    ).toEqual({ kind: 'generic', message: 'No message in the conversation' })
  })

  it('treats an error without a message as a server error', () => {
    expect(classifyChatError(new ChatEventError(undefined))).toEqual({
      kind: 'server'
    })
    expect(classifyChatError(new ChatEventError({ code: 'busy' }))).toEqual({
      kind: 'server'
    })
    expect(classifyChatError(new Error())).toEqual({ kind: 'server' })
  })

  it('tells a refusal of the AI quota, with its window and when it resets', () => {
    expect(classifyChatError(quotaError())).toEqual({
      kind: 'quota',
      window: 'week',
      resetsAt: '2026-12-13T23:00:00Z',
      message: QUOTA_MESSAGE
    })
  })

  it('tells a refusal of the AI quota that gives neither a window nor a reset time', () => {
    expect(
      classifyChatError(quotaError({ window: 'day', resets_at: 'tomorrow' }))
    ).toStrictEqual({ kind: 'quota', message: QUOTA_MESSAGE })
  })

  it('keeps a plain error that holds a 429 as too many requests', () => {
    const message = `Error code: 429 - ${QUOTA_MESSAGE}`

    expect(classifyChatError(new ChatEventError(message))).toEqual({
      kind: 'rate_limit',
      message
    })
    expect(
      classifyChatError(
        new ChatEventError(message, { object: 'error', message })
      ).kind
    ).toBe('rate_limit')
  })

  it('takes an error event for a refusal of the AI quota by its type only', () => {
    const { event } = quotaError()

    expect(
      classifyChatError(
        new ChatEventError(QUOTA_MESSAGE, { ...event, type: 'busy' })
      ).kind
    ).toBe('server')
    expect(
      classifyChatError(
        new ChatEventError(QUOTA_MESSAGE, { ...event, type: undefined })
      ).kind
    ).toBe('server')
  })
})
