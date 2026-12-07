import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'

import { I18n, initTranslation } from 'twake-i18n'

import { Answer } from '@/components/Messages/Answer'
import en from '@/locales/en.json'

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

function renderAnswer(message, props = {}) {
  mockMessage = message

  return render(
    <I18n lang="en" polyglot={initTranslation('en', () => en)}>
      <Answer {...props} />
    </I18n>
  )
}

describe('Answer', () => {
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
