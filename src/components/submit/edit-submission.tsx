import { useNavigate } from '@tanstack/react-router'
import { LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'

import content from '@/content.json'
import { LinkedText } from '@/components/linked-text'
import { SubmissionForm } from '@/components/submit/submission-form'
import { SubmissionNotice } from '@/components/submit/submission-notice'
import { Turnstile } from '@/components/submit/turnstile'
import { Button } from '@/components/ui/button'
import { deadlines } from '@/lib/deadlines'
import { formatDateTime } from '@/lib/schedule'
import type { SessionTypeId } from '@/lib/session-types'
import {
  isMockSubmission,
  loadEditDraft,
  resendEditLink,
  turnstileSiteKey,
  type EditLoadResult,
  type ResendResult,
} from '@/lib/submission-client'
import { cn } from '@/lib/utils'

const text = content.submit_page.edit

/**
 * The form behind an emailed edit link: loads the latest verified version and
 * sends the next one. Remount it (`key`) for another token.
 */
export function EditSubmission({
  type,
  token,
}: {
  type: SessionTypeId
  token: string
}) {
  const [result, setResult] = useState<EditLoadResult | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    let active = true
    void loadEditDraft(token).then((loaded) => {
      if (active) setResult(loaded)
    })
    return () => {
      active = false
    }
  }, [token])

  // A link opened under another type's tab moves to the submission's own.
  const draftType = result?.status === 'ok' ? result.draft.type : null
  useEffect(() => {
    if (draftType && draftType !== type) {
      void navigate({
        to: '/submit/$type',
        params: { type: draftType },
        search: { edit: token },
        replace: true,
      })
    }
  }, [draftType, type, token, navigate])

  if (!result || (result.status === 'ok' && result.draft.type !== type)) {
    return (
      <SubmissionNotice
        live
        title={text.loadingTitle}
        description={text.loadingDescription}
      />
    )
  }
  switch (result.status) {
    case 'invalid':
      return (
        <SubmissionNotice
          live
          title={text.invalidTitle}
          description={text.invalidDescription}
        />
      )
    case 'replaced':
      return (
        <SubmissionNotice
          live
          title={text.replacedTitle}
          description={text.replacedDescription}
        >
          <ResendEditLink token={token} />
        </SubmissionNotice>
      )
    case 'closed':
      return (
        <SubmissionNotice
          live
          title={content.submit_closed.title}
          description={content.submit_closed.description.replace(
            '{deadline}',
            deadlines.submission ? formatDateTime(deadlines.submission) : '',
          )}
        />
      )
    case 'error':
      return (
        <SubmissionNotice
          live
          title={text.errorTitle}
          description={
            isMockSubmission ? text.mockDescription : text.errorDescription
          }
        />
      )
  }

  return (
    <>
      <div className="px-2.5 py-7.5">
        <p
          role="status"
          className="mx-auto max-w-content p-2.5 text-center text-h3 font-bold text-balance"
        >
          {text.notice.replace('{id}', result.draft.id)}
        </p>
      </div>
      <SubmissionForm type={type} edit={{ token, draft: result.draft }} />
    </>
  )
}

/**
 * Mails a working edit link to the submission's current address, for a link
 * that address changes retired (including the new mailbox's own, when it was
 * mailed before links named an address). Not in Figma; laid out like the
 * form's send button.
 */
function ResendEditLink({ token }: { token: string }) {
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)
  // A token is spent on every send, so each send gets a fresh widget.
  const [turnstileRound, setTurnstileRound] = useState(0)
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<ResendResult | null>(null)
  const sent = result?.status === 'resent'
  const failed = result?.status === 'error'

  return (
    <div className="flex flex-col items-start gap-5 pt-2.5">
      {turnstileSiteKey && !sent && (
        <Turnstile
          key={turnstileRound}
          siteKey={turnstileSiteKey}
          onToken={setTurnstileToken}
        />
      )}
      <Button
        disabled={sending || sent}
        onClick={() => {
          setSending(true)
          void resendEditLink(token, turnstileToken).then((resent) => {
            setResult(resent)
            setSending(false)
            setTurnstileToken(null)
            setTurnstileRound((round) => round + 1)
          })
        }}
      >
        {sending && (
          <LoaderCircle
            aria-hidden
            className="size-6 motion-safe:animate-spin"
          />
        )}
        {sending ? text.resend.sending : text.resend.submit}
      </Button>
      <p
        role={failed ? 'alert' : 'status'}
        className={cn('text-body', failed ? 'text-red' : 'text-light')}
      >
        {result && <LinkedText text={result.message} />}
      </p>
    </div>
  )
}
