import { act, fireEvent, render, screen, within } from '@testing-library/react'
import React from 'react'

import Minilog from 'cozy-minilog'
import { I18n, initTranslation } from 'twake-i18n'

import { ScribeAnswer } from '@/components/Scribe/ScribeAnswer'
import { useScribe } from '@/components/Scribe/ScribeProvider'
import { copyAnswer } from '@/lib/clipboard'
import en from '@/locales/en.json'

let mockMessage = null
let mockThread = { messages: [] }
const mockReload = jest.fn()

jest.mock('@assistant-ui/react', () => ({
  MessagePrimitive: {
    Root: ({ children, className }) => (
      <div className={className}>{children}</div>
    )
  },
  useAuiState: selector =>
    selector({ message: mockMessage, thread: mockThread }),
  useMessage: selector => selector(mockMessage),
  useThread: selector => selector(mockThread),
  useMessageRuntime: () => ({
    reload: mockReload,
    getState: () => mockMessage
  }),
  useThreadRuntime: () => ({ getState: () => mockThread })
}))
jest.mock('@/components/Scribe/ScribeProvider', () => ({
  useScribe: jest.fn()
}))
jest.mock('@/components/Scribe/ScribeCapabilityCard', () => ({
  ScribeCapabilityCard: ({ messageId, capability, params, text }) => (
    <div data-testid="capability">
      {messageId} {capability.name} {params.title} {text}
    </div>
  )
}))
jest.mock('@/components/Messages/Sources', () => ({
  Sources: ({ sources }) => <div data-testid="sources">{sources.length}</div>
}))
jest.mock('@/lib/clipboard', () => ({
  copyAnswer: jest.fn()
}))
jest.mock('cozy-minilog', () => {
  const log = { error: jest.fn() }
  return () => log
})

const answer = (text, status, custom = {}) => ({
  id: 'a1',
  isLast: true,
  content: [{ type: 'text', text }],
  status: { type: status },
  metadata: { custom }
})

function renderAnswer(message, answerActions = [], capabilities = []) {
  mockMessage = message
  useScribe.mockReturnValue({ answerActions, capabilities })

  return render(
    <I18n lang="en" polyglot={initTranslation('en', () => en)}>
      <ScribeAnswer />
    </I18n>
  )
}

const stopped = text => ({
  ...answer(text, 'incomplete'),
  status: { type: 'incomplete', reason: 'cancelled' }
})

describe('ScribeAnswer', () => {
  beforeEach(() => {
    mockThread = { messages: [] }
    mockReload.mockClear()
    copyAnswer.mockReset()
    copyAnswer.mockResolvedValue(true)
    Minilog().error.mockClear()
    actions.forEach(action => action.onClick.mockClear())
  })

  const actions = [
    { name: 'insert', label: 'Insert', onClick: jest.fn() },
    { name: 'replace', label: 'Replace', onClick: jest.fn() }
  ]

  it('waits for the answer', () => {
    renderAnswer(answer('', 'running'), actions)

    expect(screen.queryByRole('status')).toHaveTextContent('Processing…')
    expect(screen.queryByRole('button')).toBe(null)
  })

  it('shows the running label of the prompt of the request while waiting', () => {
    mockThread = {
      messages: [
        {
          id: 'q1',
          role: 'user',
          metadata: { custom: { prompt: 'translate-french' } }
        }
      ]
    }
    renderAnswer({ ...answer('', 'running'), parentId: 'q1' }, actions)
    const status = screen.getByRole('status')

    expect(status).toHaveTextContent('Translating to French…')
  })

  it('shows the answer as it comes, without the actions yet', () => {
    renderAnswer(answer('Bonjour', 'running'), actions)

    expect(screen.queryByText('Bonjour')).toBeInTheDocument()
    expect(screen.queryByRole('status')).toBe(null)
    expect(screen.queryByRole('button')).toBe(null)
  })

  it('hands a whole answer to the action the user clicks', () => {
    renderAnswer(answer('Bonjour à **tous**', 'complete'), actions)

    fireEvent.click(screen.getByRole('button', { name: 'Replace' }))

    expect(actions[1].onClick).toHaveBeenCalledWith('Bonjour à **tous**')
    expect(actions[0].onClick).not.toHaveBeenCalled()
  })

  it('shows a table of the app in its fence as a table, and gives it back in HTML out of its fence', () => {
    const table =
      '<table>\n  <tr>\n   <td>\n\nMétrique\n\n</td>\n   <td>\n\nValeur\n\n</td>\n  </tr>\n</table>'
    renderAnswer(answer(`\`\`\`\n${table}\n\`\`\``, 'complete'), actions)

    expect(screen.getByRole('table')).toHaveTextContent('MétriqueValeur')
    expect(screen.queryByText(/<table>/)).toBe(null)

    fireEvent.click(screen.getByRole('button', { name: 'Insert' }))

    expect(actions[0].onClick).toHaveBeenCalledWith(table)
  })

  it('shows a GFM table in its fence as a table, and gives it back out of its fence', () => {
    const table =
      '| Type | Description |\n|------|-------------|\n| Hotline | 24/7 |'
    renderAnswer(
      answer(`Here is the table:\n\n\`\`\`\n${table}\n\`\`\``, 'complete'),
      actions
    )

    expect(screen.getByRole('table')).toHaveTextContent('TypeDescription')

    fireEvent.click(screen.getByRole('button', { name: 'Insert' }))

    expect(actions[0].onClick).toHaveBeenCalledWith(
      `Here is the table:\n\n${table}`
    )
  })

  it('offers to copy a whole answer, before the actions of the app', () => {
    renderAnswer(answer('Bonjour', 'complete'), actions)

    expect(
      screen
        .getAllByRole('button')
        .map(button => button.getAttribute('aria-label') ?? button.textContent)
    ).toEqual(['Copy', 'Insert', 'Replace'])
  })

  it('offers to copy even when the app has no action', () => {
    renderAnswer(answer('Bonjour', 'complete'), [])

    expect(screen.queryByRole('button', { name: 'Copy' })).toBeInTheDocument()
  })

  it('copies the answer', async () => {
    renderAnswer(answer('Bonjour à **tous**', 'complete'), actions)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
    })

    expect(copyAnswer).toHaveBeenCalledWith('Bonjour à **tous**')
    expect(actions[0].onClick).not.toHaveBeenCalled()
    expect(actions[1].onClick).not.toHaveBeenCalled()
  })

  it('offers to copy what came of a stopped answer, but not to put it into the document', async () => {
    renderAnswer(stopped('Bonj'), actions)

    expect(screen.queryByText('Answer stopped')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Insert' })).toBe(null)
    expect(screen.queryByRole('button', { name: 'Replace' })).toBe(null)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
    })

    expect(copyAnswer).toHaveBeenCalledWith('Bonj')
  })

  describe('the insert blocks of an answer', () => {
    const blocks =
      'Here:\n\n```insert\nHello\n```\n\nand\n\n```insert\nBye\n```'
    const getCards = container =>
      Array.from(container.querySelectorAll('[data-scribe-card="block"]'))

    it('shows a card per insert block with its own actions', async () => {
      const { container } = renderAnswer(answer(blocks, 'complete'), actions)
      const cards = getCards(container)

      expect(cards).toHaveLength(2)
      expect(cards[0]).toHaveTextContent('Hello')
      expect(cards[1]).toHaveTextContent('Bye')
      expect(screen.queryByText('Here:')).toBeInTheDocument()
      expect(screen.queryByText('and')).toBeInTheDocument()
      expect(screen.getAllByRole('button', { name: 'Insert' })).toHaveLength(2)

      fireEvent.click(within(cards[1]).getByRole('button', { name: 'Insert' }))
      await act(async () => {
        fireEvent.click(within(cards[0]).getByRole('button', { name: 'Copy' }))
      })

      expect(actions[0].onClick).toHaveBeenCalledWith('Bye')
      expect(actions[0].onClick).toHaveBeenCalledTimes(1)
      expect(copyAnswer).toHaveBeenCalledWith('Hello')
    })

    it('makes a card for the keyboard of the actions of a whole answer, or of each block', () => {
      const { container, unmount } = renderAnswer(
        answer('Bonjour', 'complete'),
        actions
      )
      const [row, ...others] = container.querySelectorAll('[data-scribe-card]')

      expect(others).toHaveLength(0)
      expect(row).not.toHaveTextContent('Bonjour')
      expect(
        within(row)
          .getAllByRole('button')
          .map(
            button => button.getAttribute('aria-label') ?? button.textContent
          )
      ).toEqual(['Copy', 'Insert', 'Replace'])
      unmount()

      const blocksAnswer = renderAnswer(answer(blocks, 'complete'), actions)

      expect(
        blocksAnswer.container.querySelectorAll('[data-scribe-card]')
      ).toHaveLength(2)
    })

    it('shows the blocks as cards while the answer is written, without their actions', () => {
      const { container } = renderAnswer(
        answer('Here is **the** text:\n\n```insert\nHel', 'running'),
        actions
      )
      const cards = getCards(container)

      expect(cards).toHaveLength(1)
      expect(cards[0]).toHaveTextContent('Hel')
      expect(screen.queryByText('the').tagName).toBe('STRONG')
      expect(screen.queryByRole('button')).toBe(null)
    })

    it('offers to copy only the blocks of a stopped answer', () => {
      const { container } = renderAnswer(stopped(blocks), actions)
      const cards = getCards(container)

      expect(cards).toHaveLength(2)
      expect(within(cards[0]).getAllByRole('button')).toHaveLength(1)
      expect(
        within(cards[0]).queryByRole('button', { name: 'Copy' })
      ).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Insert' })).toBe(null)
    })

    it('keeps the whole answer insertable without a block', () => {
      const text = 'Run:\n\n```js\nconsole.log(1)\n```'
      const { container } = renderAnswer(answer(text, 'complete'), actions)

      fireEvent.click(screen.getByRole('button', { name: 'Insert' }))

      expect(getCards(container)).toHaveLength(0)
      expect(actions[0].onClick).toHaveBeenCalledWith(text)
    })

    it('keeps a catalogue answer whole even with a fence', () => {
      mockThread = {
        messages: [
          {
            id: 'q1',
            role: 'user',
            metadata: { custom: { prompt: 'correct-grammar' } }
          }
        ]
      }
      const text = 'Here:\n\n```insert\nHello\n```'
      const { container } = renderAnswer(
        { ...answer(text, 'complete'), parentId: 'q1' },
        actions
      )

      fireEvent.click(screen.getByRole('button', { name: 'Insert' }))

      expect(getCards(container)).toHaveLength(0)
      expect(actions[0].onClick).toHaveBeenCalledWith(text)
    })

    it('splits an answer to a request of the app', () => {
      mockThread = {
        messages: [
          {
            id: 'q1',
            role: 'user',
            metadata: { custom: { instructions: 'Be funny' } }
          }
        ]
      }
      const { container } = renderAnswer(
        { ...answer(blocks, 'complete'), parentId: 'q1' },
        actions
      )

      expect(getCards(container)).toHaveLength(2)
    })
  })

  describe('the feedback of a click', () => {
    beforeEach(() => {
      jest.useFakeTimers()
    })

    afterEach(() => {
      jest.useRealTimers()
    })

    it('shows a check for 1.5 s after an action', () => {
      renderAnswer(answer('Bonjour', 'complete'), actions)
      const insert = screen.getByRole('button', { name: 'Insert' })
      expect(within(insert).queryByTestId('scribe-check')).toBe(null)

      fireEvent.click(insert)

      expect(within(insert).queryByTestId('scribe-check')).toBeInTheDocument()
      expect(insert).toHaveAccessibleName('Insert')
      expect(
        within(screen.getByRole('button', { name: 'Replace' })).queryByTestId(
          'scribe-check'
        )
      ).toBe(null)

      act(() => jest.advanceTimersByTime(1499))
      expect(within(insert).queryByTestId('scribe-check')).toBeInTheDocument()

      act(() => jest.advanceTimersByTime(1))
      expect(within(insert).queryByTestId('scribe-check')).toBe(null)
    })

    it('starts the 1.5 s again on a second click', () => {
      renderAnswer(answer('Bonjour', 'complete'), actions)
      const insert = screen.getByRole('button', { name: 'Insert' })

      fireEvent.click(insert)
      act(() => jest.advanceTimersByTime(1000))
      fireEvent.click(insert)
      act(() => jest.advanceTimersByTime(1000))

      expect(within(insert).queryByTestId('scribe-check')).toBeInTheDocument()

      act(() => jest.advanceTimersByTime(500))
      expect(within(insert).queryByTestId('scribe-check')).toBe(null)
    })

    it('shows a check for 1.5 s once the answer is copied', async () => {
      renderAnswer(answer('Bonjour', 'complete'), actions)

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
      })

      const copied = screen.getByRole('button', { name: 'Copied' })
      expect(within(copied).queryByTestId('scribe-check')).toBeInTheDocument()

      act(() => jest.advanceTimersByTime(1500))
      expect(screen.queryByRole('button', { name: 'Copied' })).toBe(null)
      expect(screen.queryByRole('button', { name: 'Copy' })).toBeInTheDocument()
    })

    it('shows no check, and logs it, when the copy fails', async () => {
      const error = new Error('NotAllowedError')
      copyAnswer.mockRejectedValue(error)
      renderAnswer(answer('Bonjour', 'complete'), actions)

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
      })

      expect(screen.queryByRole('button', { name: 'Copy' })).toBeInTheDocument()
      expect(screen.queryByTestId('scribe-check')).toBe(null)
      expect(Minilog().error).toHaveBeenCalledWith(
        'The answer could not be copied',
        error
      )
    })

    it('shows no check when there was nothing to copy to', async () => {
      copyAnswer.mockResolvedValue(false)
      renderAnswer(answer('Bonjour', 'complete'), actions)

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
      })

      expect(screen.queryByRole('button', { name: 'Copy' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Copied' })).toBe(null)
      expect(screen.queryByTestId('scribe-check')).toBe(null)
      expect(Minilog().error).not.toHaveBeenCalled()
    })
  })

  it('tells when the answer failed, with what came, and lets the user try again', () => {
    renderAnswer(answer('Bonj', 'incomplete', { isError: true }), actions)

    expect(screen.queryByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again later.'
    )
    expect(screen.queryByText('Bonj')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Insert' })).toBe(null)
    expect(
      screen.queryByRole('button', { name: 'Try again' })
    ).toBeInTheDocument()
  })

  it('does not offer to try again when the agent of the conversation is gone', () => {
    renderAnswer(
      answer('', 'incomplete', { isError: true, isAssistantGone: true }),
      actions
    )

    expect(screen.queryByRole('button', { name: 'Try again' })).toBe(null)
  })

  it('does not offer to try again an answer to the result of a call', () => {
    // The stack takes the result of a call once
    mockThread = { messages: [{ id: 'call', role: 'assistant' }] }

    renderAnswer(
      { ...answer('', 'incomplete', { isError: true }), parentId: 'call' },
      actions
    )

    expect(screen.queryByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBe(null)
  })

  it('offers to try again a server error only', () => {
    const failed = kind =>
      answer('', 'incomplete', { isError: true, error: { kind } })

    const { unmount } = renderAnswer(failed('server'), actions)
    expect(
      screen.queryByRole('button', { name: 'Try again' })
    ).toBeInTheDocument()
    unmount()

    const auth = renderAnswer(failed('auth'), actions)
    expect(screen.queryByRole('alert')).toHaveTextContent(
      'Authorization error. Please check your Cozy permissions.'
    )
    expect(screen.queryByRole('button', { name: 'Try again' })).toBe(null)
    auth.unmount()

    renderAnswer(failed('context_too_large'), actions)
    expect(screen.queryByRole('alert')).toHaveTextContent(
      'The included context is too large for the AI'
    )
    expect(screen.queryByRole('button', { name: 'Try again' })).toBe(null)
  })

  it('tells that the AI quota is reached, and does not offer to try again', () => {
    renderAnswer(
      answer('', 'incomplete', { isError: true, error: { kind: 'quota' } }),
      actions
    )

    expect(screen.queryByRole('alert')).toHaveTextContent(
      /^You have reached your AI usage limit\.$/
    )
    expect(screen.queryByRole('button', { name: 'Try again' })).toBe(null)
  })

  it('tells which limit of the AI quota is reached, and when it resets, and does not offer to try again', () => {
    renderAnswer(
      answer('', 'incomplete', {
        isError: true,
        error: {
          kind: 'quota',
          window: 'month',
          resetsAt: '2027-01-01T00:00:00Z'
        }
      }),
      actions
    )

    expect(screen.queryByRole('alert')).toHaveTextContent(
      'You have reached your monthly AI limit. You can use the AI again on January 1, 2027 at 12:00 AM.'
    )
    expect(screen.queryByRole('button', { name: 'Try again' })).toBe(null)
  })

  it('asks the answer again with the prompt of the request', () => {
    mockThread = {
      messages: [
        { id: 'q1', role: 'user', metadata: { custom: { prompt: 'fix' } } }
      ]
    }
    renderAnswer(
      { ...answer('', 'incomplete', { isError: true }), parentId: 'q1' },
      actions
    )

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(mockReload).toHaveBeenCalledWith({
      runConfig: { custom: { prompt: 'fix' } }
    })
  })

  it('tells when the answer is empty, and lets the user try again', () => {
    renderAnswer(answer('', 'complete', { isEmpty: true }), actions)

    expect(
      screen.queryByText(en.chat.errors.empty_response)
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Insert' })).toBe(null)
    expect(
      screen.queryByRole('button', { name: 'Try again' })
    ).toBeInTheDocument()
  })

  it('lets the user try again only the last answer of the conversation', () => {
    renderAnswer(
      { ...answer('', 'complete', { isEmpty: true }), isLast: false },
      actions
    )
    expect(screen.queryByRole('button', { name: 'Try again' })).toBe(null)
  })

  it('tells when the document was truncated', () => {
    renderAnswer(
      answer('Bonjour', 'complete', { documentNotice: 'truncated' }),
      actions
    )

    expect(screen.queryByRole('status')).toHaveTextContent(
      'Document too long — only part of it was sent to the assistant.'
    )
    expect(screen.queryByRole('alert')).toBe(null)
    expect(screen.queryByText('Bonjour')).toBeInTheDocument()
  })

  it('tells when the document could not be read', () => {
    renderAnswer(
      answer('Bonjour', 'complete', { documentNotice: 'unavailable' }),
      actions
    )

    expect(screen.queryByRole('alert')).toHaveTextContent(
      "Couldn't read the document — your message was sent without it."
    )
    expect(screen.queryByText('Bonjour')).toBeInTheDocument()
  })

  it('does not ask again an answer of a past conversation', () => {
    renderAnswer(
      answer('', 'complete', { isEmpty: true, isPast: true }),
      actions
    )
    expect(
      screen.queryByText(en.chat.errors.empty_response)
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBe(null)
  })

  describe('the call of a capability the LLM proposes', () => {
    const insertSlide = { name: 'insert_slide', label: 'Insert' }
    const action = { name: 'insert_slide', params: { title: 'Risks' } }

    it('shows it in place of an answer, without the actions of the answer', () => {
      renderAnswer(answer('', 'complete', { action }), actions, [insertSlide])

      expect(screen.getByTestId('capability').textContent).toBe(
        'a1 insert_slide Risks '
      )
      expect(screen.queryByText(en.chat.errors.empty_response)).toBe(null)
      expect(screen.queryByRole('button')).toBe(null)
    })

    it('shows it under an answer, with the answer for its content', () => {
      renderAnswer(answer('Here', 'complete', { action }), actions, [
        insertSlide
      ])

      expect(screen.getByTestId('capability').textContent).toBe(
        'a1 insert_slide Risks Here'
      )
      expect(
        screen.queryByRole('button', { name: 'Insert' })
      ).toBeInTheDocument()
    })

    it('waits for the answer to be complete', () => {
      renderAnswer(answer('Here', 'running', { action }), actions, [
        insertSlide
      ])

      expect(screen.queryByTestId('capability')).toBe(null)
    })

    it('shows only the card of a next step, even with blank text', () => {
      const step = { ...insertSlide, confirm: false }
      const first = { ...answer('', 'complete', { action }), id: 's0' }
      const next = answer('\n', 'complete', { action })
      mockThread = { messages: [first, next] }

      const { container } = renderAnswer(next, actions, [step])

      expect(container.firstChild).toBe(screen.getByTestId('capability'))
    })

    it('leaves out a call of a capability the app does not have', () => {
      renderAnswer(answer('', 'complete', { action }), [], [])

      expect(screen.queryByTestId('capability')).toBe(null)
      expect(
        screen.queryByText(en.chat.errors.empty_response)
      ).toBeInTheDocument()
      expect(screen.queryByRole('button')).toBe(null)
    })
  })
})
