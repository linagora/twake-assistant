# Twake Assistant

The AI assistant of Twake Workplace, as a standalone Cozy app. Chat with an
assistant that answers from the documents of your Twake Workplace, or open it
from another app as a scribe that writes for that app.

- [Usage](#usage)
- [Requirements](#requirements)
- [Feature flags](#feature-flags)
- [Develop](#develop)
- [Documentation](#documentation)

## Usage

### As an app

| Route                         | Opens                 |
| ----------------------------- | --------------------- |
| `#/assistant/:conversationId` | That conversation     |
| Anything else                 | A new conversation    |

### From another app

Another app opens the assistant with the `OPEN` intent on
`io.cozy.ai.chat.conversations`, in a modal or a side panel. It always opens
as a scribe:

- it offers prompts about the text of the app,
- it hands its answers back for the app to insert them,
- it calls the capabilities of the app (what the app can do beside taking an
  answer) when a request needs one.

See [the Assistant intent](docs/assistant-intent.md) for the protocol.

## Requirements

On the instance:

- the flag `cozy.assistant.enabled`,
- a RAG server configured in cozy-stack (`rag:` in `cozy.yml`).

For the scribe:

- a cozy-stack that knows the `documents`, `instructions` and `actions`
  options of `POST /ai/chat/conversations/:id`,
- `cozy-interapp` 0.20.0 or later in the app that opens it, to receive the
  answers.

## Feature flags

| Flag                                          | Effect                                          |
| --------------------------------------------- | ----------------------------------------------- |
| `cozy.assistant.enabled`                      | Turns the assistant on (required)               |
| `cozy.assistant.create-assistant.enabled`     | Create assistants and change their folder       |
| `cozy.assistant.search-conversation.enabled`  | Search the conversations                        |
| `cozy.assistant.conversation-sharing.enabled` | Share a conversation                            |
| `cozy.assistant.websearch.enabled`            | Web search in the composer                      |
| `cozy.assistant.source-knowledge.mail.enabled` | Mail as a knowledge source (needs Twake Mail) |
| `cozy.assistant.autoprovision`                | Assistants to create, see below                 |

### Autoprovisioned assistants

`cozy.assistant.autoprovision` lists assistants to create, each on a folder
of the Drive. The app sets them up when it opens, and a daily service follows
the changes of the flag. Each assistant gets a `rag-index` trigger that
indexes its folder.

```json
[
  { "name": "Projects", "dirName": "Projects", "default": true },
  { "name": "My Drive", "dirId": "io.cozy.files.root-dir" },
  { "name": "Meetings", "dirId": "io.cozy.apps/meet", "autoCreateFolder": true }
]
```

| Field              | Meaning                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `name`             | Name of the assistant. Its id derives from it.                                                                                                   |
| `id`               | Overrides the derived id, to point at an assistant created outside the flag.                                                                     |
| `dirId`            | A folder id, or a magic folder like `io.cozy.apps/meet`.                                                                                         |
| `dirName`          | A path from the root. With `dirId`, it is the fallback when `dirId` does not resolve, and the assistant stays on it afterwards.                  |
| `autoCreateFolder` | Create the folder when it is missing, instead of retrying later. For a magic folder, creates a folder at the root named after `name` (or `dirName`), referenced by its app. |
| `default`          | The first entry with `default: true` is where new conversations start, and replaces the built-in assistant in the menu.                         |

## Develop

Node 24 (see `.nvmrc`) and yarn.

```sh
yarn install
yarn build
cozy-stack apps install assistant file://$PWD/build --domain cozy.localhost:8080
```

| Command      | Does                          |
| ------------ | ----------------------------- |
| `yarn watch` | Rebuild on change             |
| `yarn lint`  | Lint and check the formatting |
| `yarn fmt`   | Format the code               |
| `yarn test`  | Run the tests                 |

Run `yarn lint` and `yarn test` before committing.

For a full local stack (cozy-stack, CouchDB, Mailpit, a fake RAG server and
seeded accounts), see the header of
[`scripts/qa-environment/start.sh`](scripts/qa-environment/start.sh).

## Documentation

- [The Assistant intent](docs/assistant-intent.md): how another app opens the
  assistant and talks to it.
- [Decisions](docs/decisions.md): the decisions taken on the project and why.

## License

[AGPL-3.0](LICENSE)
