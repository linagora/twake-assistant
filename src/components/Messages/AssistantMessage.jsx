import { useMessage } from '@assistant-ui/react'
import React from 'react'
import { useParams } from 'react-router-dom'

import { useIsConversationAssistantGone } from '../KnowledgeBase/useIsConversationAssistantGone'
import AssistantMessageActions from './AssistantMessageActions'

import { Answer, getErrorKind, getText } from '@/components/Messages/Answer'

const AssistantMessage = () => {
  const { conversationId } = useParams()
  const isError = useMessage(s => s.metadata?.custom?.isError === true)
  const hasText = useMessage(message => getText(message) !== '')
  // Retrying fails again: the agent of the conversation is gone
  const isAssistantGone = useMessage(
    s => s.metadata?.custom?.isAssistantGone === true
  )
  // Retrying fails again until the limit resets
  const isQuotaRefused = useMessage(
    message => getErrorKind(message) === 'quota'
  )
  // A conversation whose agent was deleted is read-only. Not known yet
  // (null) while its agent loads: no Retry until then
  const isConversationAssistantGone =
    useIsConversationAssistantGone(conversationId)

  return (
    <Answer>
      <AssistantMessageActions
        canCopy={!isError && hasText}
        canRetry={
          !isAssistantGone &&
          !isQuotaRefused &&
          isConversationAssistantGone === false
        }
      />
    </Answer>
  )
}

export default AssistantMessage
