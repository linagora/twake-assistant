import { normalizeQuotaRefusal } from '@/lib/quotaRefusal'

// The error event of the chat when the AI quota of the user is spent
function quotaEvent(fields = {}) {
  return {
    object: 'error',
    message:
      'AI usage limit reached: week window. It resets at 2026-12-13T23:00:00Z.',
    type: 'ai_quota_exceeded',
    window: 'week',
    resets_at: '2026-12-13T23:00:00Z',
    ...fields
  }
}

describe('normalizeQuotaRefusal', () => {
  it('tells the window that is spent and when it resets', () => {
    expect(normalizeQuotaRefusal(quotaEvent())).toStrictEqual({
      window: 'week',
      resetsAt: '2026-12-13T23:00:00Z'
    })
  })

  it.each(['session', 'week', 'month', 'year', 'organization'])(
    'keeps the window %s',
    quotaWindow => {
      expect(
        normalizeQuotaRefusal(quotaEvent({ window: quotaWindow })).window
      ).toBe(quotaWindow)
    }
  )

  it.each(['background', 'day', '', 7, null, undefined])(
    'leaves out the window %p, which it does not know',
    quotaWindow => {
      expect(
        normalizeQuotaRefusal(quotaEvent({ window: quotaWindow }))
      ).toStrictEqual({ resetsAt: '2026-12-13T23:00:00Z' })
    }
  )

  it.each([
    'tomorrow',
    '',
    7,
    null,
    undefined,
    '2026-12-13',
    '2026-12-13 23:00:00',
    '2026-12-13T23:00:00.500Z',
    '2026-12-14T00:00:00+01:00',
    '2026-13-45T25:00:00Z',
    '2026-02-30T00:00:00Z',
    '2026-02-29T00:00:00Z',
    '2026-12-13T24:00:00Z'
  ])(
    'leaves out the reset time %p, which is not an instant of the quota service',
    resets_at => {
      expect(normalizeQuotaRefusal(quotaEvent({ resets_at }))).toStrictEqual({
        window: 'week'
      })
    }
  )

  it('keeps the instant of a day that exists, 29 February of a leap year', () => {
    expect(
      normalizeQuotaRefusal(quotaEvent({ resets_at: '2028-02-29T00:00:00Z' }))
        .resetsAt
    ).toBe('2028-02-29T00:00:00Z')
  })

  it('tells a refusal that gives neither a window nor a reset time', () => {
    expect(
      normalizeQuotaRefusal(
        quotaEvent({ window: 'day', resets_at: 'tomorrow' })
      )
    ).toStrictEqual({})
  })

  it.each([
    ['another type', { type: 'busy' }],
    ['no type', { type: undefined }]
  ])('does not take an event with %s for a refusal', (_, fields) => {
    expect(normalizeQuotaRefusal(quotaEvent(fields))).toBe(null)
  })

  it.each([null, undefined, 'ai_quota_exceeded'])(
    'does not take %p for a refusal',
    notAnEvent => {
      expect(normalizeQuotaRefusal(notAnEvent)).toBe(null)
    }
  )
})
