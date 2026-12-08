import { initTranslation } from 'twake-i18n'

import {
  formatResetTime,
  getQuotaRefusalText,
  normalizeQuotaRefusal
} from '@/lib/quotaRefusal'
import en from '@/locales/en.json'
import fr from '@/locales/fr.json'

const DICTIONARIES = { en, fr }

function makeTranslate(lang) {
  const polyglot = initTranslation(lang, lang => DICTIONARIES[lang])
  return polyglot.t.bind(polyglot)
}

const t = makeTranslate('en')

// A space of some other kind, as the data of some browsers write the time
function withPlainSpaces(text) {
  return text?.replace(/\s/g, ' ')
}

// The tests run in UTC (jest.config.js): 23:00 here is 00:00 in Paris
const RESETS_AT = '2026-12-13T23:00:00Z'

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

describe('formatResetTime', () => {
  it.each([
    ['en', 'December 13, 2026 at 11:00 PM'],
    ['fr', '13 décembre 2026 à 23:00'],
    ['de', '13. Dezember 2026 um 23:00']
  ])('writes the date and the time in the language %s', (lang, expected) => {
    expect(withPlainSpaces(formatResetTime(RESETS_AT, lang))).toBe(expected)
  })

  it.each([
    ['fr', 'Europe/Paris', '14 décembre 2026 à 00:00'],
    ['en', 'America/New_York', 'December 13, 2026 at 6:00 PM'],
    ['en', 'Asia/Tokyo', 'December 14, 2026 at 8:00 AM']
  ])(
    'writes them in the language %s and the time zone %s',
    (lang, timeZone, expected) => {
      expect(withPlainSpaces(formatResetTime(RESETS_AT, lang, timeZone))).toBe(
        expected
      )
    }
  )

  it.each([
    ['2026-12-07T10:30:12Z', 'December 7, 2026 at 10:31 AM'],
    ['2026-12-07T10:30:00Z', 'December 7, 2026 at 10:30 AM'],
    ['2026-12-07T23:59:01Z', 'December 8, 2026 at 12:00 AM']
  ])(
    'rounds the instant %s up to the minute, as the limit is on until then',
    (instant, expected) => {
      expect(withPlainSpaces(formatResetTime(instant, 'en'))).toBe(expected)
    }
  )

  it.each(['tomorrow', '', undefined])(
    'gives nothing for %p, which is no instant',
    resetsAt => {
      expect(formatResetTime(resetsAt, 'en')).toBe(null)
    }
  )
})

describe('getQuotaRefusalText', () => {
  it.each([
    ['session', 'You have reached the AI limit of your 5-hour session.'],
    ['week', 'You have reached your weekly AI limit.'],
    ['month', 'You have reached your monthly AI limit.'],
    ['year', 'You have reached your yearly AI limit.'],
    [
      'organization',
      'You have reached your yearly AI limit, and your organization has none left for you.'
    ]
  ])('tells the limit of the %s window', (quotaWindow, expected) => {
    expect(getQuotaRefusalText({ window: quotaWindow }, t)).toBe(expected)
  })

  it('tells that a limit is reached, and no more, without a window', () => {
    expect(getQuotaRefusalText({}, t)).toBe(
      'You have reached your AI usage limit.'
    )
  })

  it.each([
    [
      'en',
      'You have reached your weekly AI limit. You can use the AI again on December 13, 2026 at 11:00 PM.'
    ],
    [
      'fr',
      "Vous avez atteint votre limite d'IA hebdomadaire. Vous pourrez de nouveau utiliser l'IA le 13 décembre 2026 à 23:00."
    ]
  ])('tells when the limit resets, in the language %s', (lang, expected) => {
    const text = getQuotaRefusalText(
      { window: 'week', resetsAt: RESETS_AT },
      makeTranslate(lang),
      lang
    )

    expect(withPlainSpaces(text)).toBe(expected)
  })

  it('tells when the limit resets without a window', () => {
    const text = getQuotaRefusalText({ resetsAt: RESETS_AT }, t, 'en')

    expect(withPlainSpaces(text)).toBe(
      'You have reached your AI usage limit. You can use the AI again on December 13, 2026 at 11:00 PM.'
    )
  })
})
