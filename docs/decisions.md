# Decisions

Decisions taken on twake-assistant, oldest first. Append only: a decision that changes gets a new entry that replaces the old one and cites it. Entry format: the `twake-decisions` skill of [linagora/twake-guidelines](https://github.com/linagora/twake-guidelines/blob/main/skills/twake-decisions/SKILL.md).

Categories: UX, UI, Product, Architecture, Infra, Tech.

## 2026-11-23, [Architecture] A call the LLM writes as text is read as a call

- Decision: until cozy-stack sends a call without a result as a tool call in the history, the assistant reads an answer of the form `(Proposed to the user: <tool> {params})`, for a tool of the request, as the call of that tool, and shows nothing of that text; this workaround goes once the stack is fixed.
- Decided by: Paul Tran-Van, in a session with an agent (Claude Code), 2026-11-23
- Why: the LLM imitates the text the stack writes the past calls as, and the scribe showed that text raw, with Insert and Replace.
- Scope: desktop and mobile, the answers of the scribe and of the assistant, live and in past conversations.

## 2026-11-20, [UI] The scribe panel has the chat style of the assistant

- Decision: the scribe, in the side panel of Drive and in OnlyOffice, looks like the conversation of the assistant: the bouncing dots while an answer comes (not the animated logo), the rounded bubble of the assistant for the requests, the composer of the assistant, the messages fading out under the header and above the composer, and 16px under the bottom of the panel.
- Decided by: the design team, feedback to Paul Tran-Van on 2026-11-20, applied in [#181](https://github.com/linagora/twake-assistant/pull/181)
- Why: the same assistant should look the same everywhere.
- Scope: desktop and mobile, the scribe in its panel and compact layouts.

## 2026-11-20, [UI] The scribe keeps its running label beside the dots

- Decision: while an answer comes, the scribe shows the label of the prompt ("Processing…", "Translating to French…") beside the dots, where the assistant shows the dots alone.
- Decided by: agent ([#181](https://github.com/linagora/twake-assistant/pull/181)), to be confirmed by the design team
- Why: the label tells which prompt is running.
- Scope: desktop and mobile, the scribe in its panel and compact layouts.

## 2026-11-23, [Product] The scribe asks for tables in Markdown with their row of dashes

- Decision: the instructions of the scribe ask the LLM to write a table as a Markdown table, its header row followed by a row of dashes, one `---` per column, and forbid a horizontal rule, where they forbade a separator line.
- Decided by: Paul Tran-Van, in a session with an agent (Claude Code), 2026-11-23
- Why: without the row of dashes, the lines of a table are no table: the scribe showed them as code, and the app would write them as code.
- Scope: desktop and mobile, the scribe in every language.

## 2026-11-23, [Architecture] An insert block may have its info string on the next line

- Decision: a fence without an info string whose next line is `insert` opens an insert block, as a fence whose info string is `insert` does.
- Decided by: Paul Tran-Van, in a session with an agent (Claude Code), 2026-11-23
- Why: the LLM of production writes the info string on the line after the fence, and its blocks, tables included, showed as code.
- Scope: desktop and mobile, the answers of the scribe.

## 2026-11-24, [Tech] A request with tools asks the answer whole

- Decision: when the request gives the LLM tools, the assistant asks the chat for the answer whole (`stream: false`): it shows at once, not as it is written.
- Decided by: Paul Tran-Van, in a session with an agent (Claude Code), 2026-11-24
- Why: the production openRAG (vLLM, Mistral) garbles the arguments of a tool call it streams, not of one it does not: the stack could read none of its calls.
- Scope: desktop and mobile, the requests with tools (the scribe of Drive in spreadsheets and presentations, the capabilities of the apps).

## 2026-11-24, [Architecture] The instructions go as a system message again, with tools and without the documents

- Decision: the assistant sends its instructions in the `instructions` field of the chat in every case, a result included; it no longer puts them at the head of the query without the documents and with tools. It still reads back the queries saved that way.
- Decided by: Paul Tran-Van, in a session with an agent (Claude Code), 2026-11-24
- Why: linagora/cozy-stack#5291, deployed on staging and production, joins the system messages for the LLM; at the head of the query, the instructions outweighed the tools, and the production LLM seldom called one.
- Scope: desktop and mobile, the scribe and the assistant, without the documents and with tools.

## 2026-12-07, [Architecture] A refusal of the AI quota is told by the fields of its error event

- Decision: the assistant takes an error event of the chat for a refusal of the AI quota when its `type` is `ai_quota_exceeded`, and reads the window that is spent and when it resets from its `window` and `resets_at` fields, never from its message, each one only when it is usable (a window it knows, an instant); an error whose message holds a 429 and that has no such type stays a rate limit.
- Decided by: agent, proposed in this pull request, to be confirmed by the maintainers
- Why: those fields are what cozy-stack gives the apps for a refusal, its message is not meant for users, and a refusal of the gateway itself may still reach the app as a plain error.
- Scope: desktop and mobile, the scribe and the assistant.

## 2026-12-07, [UX] A refusal of the AI quota is no outage, and is not retried

- Decision: the alert of an answer that the AI quota refuses says that the AI usage limit is reached, not that the service is unavailable, and neither the scribe nor the assistant offers to try it again (no Try again, no Retry).
- Decided by: agent, proposed in this pull request, to be confirmed by the maintainers and the design team
- Why: asking again does not help before the limit resets.
- Scope: desktop and mobile, the scribe and the assistant, every language of the app.

## 2026-12-07, [UX] The alert of a refusal of the AI quota names the limit that is reached

- Decision: the alert names the limit that is reached (the 5-hour session, the week, the month, the year or the organization), and says only that a limit is reached when the stack does not name one; the organization text tells that the user's year is used up and that the organization has none left for the user.
- Decided by: agent, proposed in this pull request, to be confirmed by the maintainers and the design team for the wording
- Why: the user knows which limit is the one to wait for.
- Scope: desktop and mobile, the scribe and the assistant, every language of the app.

## 2026-12-07, [UX] The alert of a refusal of the AI quota says when it resets

- Decision: the alert says when the user can use the AI again, as a date and a time rounded up to the minute, in the language of the texts of the app (English when it has none in the language of the user) and the time zone of the user; a time that the stack does not give is left out of the text.
- Decided by: agent, proposed in this pull request, to be confirmed by the maintainers and the design team for the wording
- Why: the user knows when asking again will work, and a time written before the instant would be too early.
- Scope: desktop and mobile, the scribe and the assistant, every language of the app.
