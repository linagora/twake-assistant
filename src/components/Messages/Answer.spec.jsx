import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'

import { I18n, initTranslation } from 'twake-i18n'

import { Answer } from '@/components/Messages/Answer'
import { ChatEventError, classifyChatError } from '@/lib/chatErrors'
import en from '@/locales/en.json'
import fr from '@/locales/fr.json'

const DICTIONARIES = { en, fr }

let mockMessage = null

jest.mock('@assistant-ui/react', () => ({
  MessagePrimitive: {
    Root: ({ children, className }) => (
      <div className={className}>{children}</div>
    )
  },
  useMessage: selector => selector(mockMessage)
}))
jest.mock('@/components/Messages/Sources', () => ({
  Sources: ({ sources }) => <div data-testid="sources">{sources.length}</div>
}))

const answer = (text, status, custom = {}) => ({
  id: 'a1',
  content: [{ type: 'text', text }],
  status: { type: status },
  metadata: { custom }
})

// Throws for a language without a dictionary, as the require of the app does
function requireDictionary(lang) {
  if (!DICTIONARIES[lang]) throw new Error(`No dictionary for ${lang}`)
  return DICTIONARIES[lang]
}

function renderAnswer(message, props = {}, lang = 'en') {
  mockMessage = message

  return render(
    <I18n lang={lang} polyglot={initTranslation(lang, requireDictionary)}>
      <Answer {...props} />
    </I18n>
  )
}

describe('Answer', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('waits for the answer', () => {
    renderAnswer(answer('', 'running'))

    expect(
      screen.queryByRole('status', { name: 'The assistant is writing…' })
    ).toBeInTheDocument()
  })

  it('shows no waiting label as text by default', () => {
    renderAnswer(answer('', 'running'))

    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('shows the waiting label it is given', () => {
    renderAnswer(answer('', 'running'), {
      waitingLabel: 'Translating to French…'
    })
    const status = screen.getByRole('status')

    expect(status).toHaveTextContent('Translating to French…')
    expect(screen.queryByText('The assistant is writing…')).toBe(null)
  })

  it('tells that the model thinks, in place of the dots', () => {
    renderAnswer({
      ...answer('', 'running'),
      content: [
        { type: 'reasoning', text: '17 x 23' },
        { type: 'text', text: '' }
      ]
    })

    expect(
      screen.queryByRole('button', { name: 'Thinking…' })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('status', { name: 'The assistant is writing…' })
    ).toBe(null)
    expect(screen.queryByRole('status')).toHaveTextContent('Thinking…')
  })

  it('folds what the model thought in a line, opened by a click', () => {
    renderAnswer({
      ...answer('391', 'complete'),
      content: [
        { type: 'reasoning', text: '17 x 20 = 340\n17 x 3 = 51' },
        { type: 'text', text: '391' }
      ]
    })
    const line = screen.getByRole('button', { name: 'Thought process' })

    expect(line).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('17 x 3 = 51')).toBe(null)

    fireEvent.click(line)

    expect(line).toHaveAttribute('aria-expanded', 'true')
    expect(screen.queryByText('17 x 3 = 51')).toBeInTheDocument()
  })

  it('shows the answer as it comes, as Markdown', () => {
    renderAnswer(answer('Bonjour à **tous**', 'running'))

    expect(screen.queryByText('tous').tagName).toBe('STRONG')
    expect(screen.queryByRole('status')).toBe(null)
  })

  it('shows the content of the view in place of the text', () => {
    renderAnswer(answer('Bonjour à **tous**', 'running'), {
      content: <p>A card of the view</p>
    })

    expect(screen.queryByText('A card of the view')).toBeInTheDocument()
    expect(screen.queryByText('tous')).toBe(null)
  })

  it('tells when the answer failed, with what came', () => {
    renderAnswer(answer('Bonj', 'incomplete', { isError: true }))

    expect(screen.queryByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again later.'
    )
    expect(screen.queryByText('Bonj')).toBeInTheDocument()
  })

  it('shows the message of the kind of error', () => {
    const failed = error => answer('', 'incomplete', { isError: true, error })

    const { unmount } = renderAnswer(
      failed({ kind: 'rate_limit', status: 429 })
    )
    expect(screen.queryByRole('alert')).toHaveTextContent(
      'Too many requests. Please wait a moment and try again.'
    )
    unmount()

    renderAnswer(failed({ kind: 'server' }))
    expect(screen.queryByRole('alert')).toHaveTextContent(
      'The AI service is temporarily unavailable. Please try again.'
    )
  })

  it('tells which limit of the AI quota is reached', () => {
    renderAnswer(
      answer('', 'incomplete', {
        isError: true,
        error: {
          kind: 'quota',
          window: 'week',
          message:
            'AI usage limit reached: week window. It resets at 2026-12-13T23:00:00Z.'
        }
      })
    )

    expect(screen.queryByRole('alert')).toHaveTextContent(
      /^You have reached your weekly AI limit\.$/
    )
    expect(screen.queryByText(/temporarily unavailable/)).toBe(null)
  })

  it('tells when the limit of the AI quota resets', () => {
    renderAnswer(
      answer('', 'incomplete', {
        isError: true,
        error: {
          kind: 'quota',
          window: 'week',
          resetsAt: '2026-12-13T23:00:00Z'
        }
      })
    )

    expect(screen.queryByRole('alert')).toHaveTextContent(
      'You have reached your weekly AI limit. You can use the AI again on December 13, 2026 at 11:00 PM.'
    )
  })

  it('tells a refusal of the AI quota as the chat classifies it', () => {
    const message =
      'AI usage limit reached: month window. It resets at 2027-01-01T00:00:00Z.'
    const error = classifyChatError(
      new ChatEventError(message, {
        object: 'error',
        message,
        type: 'ai_quota_exceeded',
        window: 'month',
        resets_at: '2027-01-01T00:00:00Z'
      })
    )

    renderAnswer(answer('', 'incomplete', { isError: true, error }))

    expect(screen.queryByRole('alert')).toHaveTextContent(
      'You have reached your monthly AI limit. You can use the AI again on January 1, 2027 at 12:00 AM.'
    )
  })

  it('tells when the limit of the AI quota resets in the language of the user', () => {
    renderAnswer(
      answer('', 'incomplete', {
        isError: true,
        error: {
          kind: 'quota',
          window: 'session',
          resetsAt: '2026-12-13T23:00:00Z'
        }
      }),
      {},
      'fr'
    )

    expect(screen.queryByRole('alert')).toHaveTextContent(
      "Vous avez atteint la limite d'IA de votre session de 5 heures. Vous pourrez de nouveau utiliser l'IA le 13 décembre 2026 à 23:00."
    )
  })

  it('writes the time in the language of the texts when the app has none in the language of the user', () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})

    renderAnswer(
      answer('', 'incomplete', {
        isError: true,
        error: {
          kind: 'quota',
          window: 'week',
          resetsAt: '2026-12-13T23:00:00Z'
        }
      }),
      {},
      'nl_NL'
    )

    expect(screen.queryByRole('alert')).toHaveTextContent(
      'You have reached your weekly AI limit. You can use the AI again on December 13, 2026 at 11:00 PM.'
    )
  })

  it('tells that the AI quota is reached, not that the service is unavailable', () => {
    renderAnswer(
      answer('', 'incomplete', { isError: true, error: { kind: 'quota' } })
    )

    expect(screen.queryByRole('alert')).toHaveTextContent(
      /^You have reached your AI usage limit\.$/
    )
  })

  it('tells when the assistant of the conversation was deleted', () => {
    renderAnswer(
      answer('', 'incomplete', { isError: true, isAssistantGone: true })
    )

    expect(screen.queryByRole('alert')).toHaveTextContent(
      'The agent of this conversation was deleted'
    )
  })

  it('tells when the answer is empty, and hides its sources', () => {
    renderAnswer(
      answer('', 'complete', {
        isEmpty: true,
        sources: [{ id: 'f1' }, { id: 'f2' }]
      })
    )

    expect(
      screen.queryByText(en.chat.errors.empty_response)
    ).toBeInTheDocument()
    expect(screen.queryByTestId('sources')).toBe(null)
  })

  it('tells that an answer with only a call is empty, unless the view shows the call', () => {
    const call = answer('', 'complete', { action: { name: 'insert_slide' } })

    renderAnswer(call)
    expect(
      screen.queryByText(en.chat.errors.empty_response)
    ).toBeInTheDocument()

    renderAnswer(call, { isCallShown: true })
    expect(screen.queryAllByText(en.chat.errors.empty_response)).toHaveLength(1)
  })

  it('shows the sources of an answer', () => {
    renderAnswer(
      answer('The budget', 'complete', {
        sources: [{ id: 'f1' }, { id: 'f2' }]
      })
    )

    expect(screen.queryByTestId('sources')).toHaveTextContent('2')
  })

  it('shows the actions of the view under the answer', () => {
    renderAnswer(answer('Bonjour', 'complete'), {
      children: <button>Copy</button>
    })

    expect(screen.queryByRole('button', { name: 'Copy' })).toBeInTheDocument()
  })

  it('tells that a stopped answer was stopped, under its text', () => {
    renderAnswer({
      ...answer('Bonjour', 'incomplete'),
      status: { type: 'incomplete', reason: 'cancelled' }
    })

    expect(screen.queryByText('Bonjour')).toBeInTheDocument()
    expect(screen.queryByText('Answer stopped')).toBeInTheDocument()
  })

  it('does not tell a complete answer was stopped', () => {
    renderAnswer(answer('Bonjour', 'complete'))

    expect(screen.queryByText('Answer stopped')).toBe(null)
  })
})
