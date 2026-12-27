import { LoaderCircle } from 'lucide-react'
import { useState } from 'react'

import { LinkedText } from '@/components/linked-text'
import { Turnstile } from '@/components/submit/turnstile'
import { Button } from '@/components/ui/button'
import { turnstileSiteKey, type ResendResult } from '@/lib/submission-client'
import { cn } from '@/lib/utils'

/**
 * Mails a working link in place of one that no longer works: an edit link
 * that address changes retired, or an expired verification link. Not in
 * Figma; laid out like the form's send button.
 */
export function ResendMail({
  labels,
  send,
}: {
  labels: { submit: string; sending: string }
  send: (turnstileToken: string | null) => Promise<ResendResult>
}) {
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)
  // A token is spent on every send, so each send gets a fresh widget.
  const [turnstileRound, setTurnstileRound] = useState(0)
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<ResendResult | null>(null)
  const failed = result?.status === 'error'
  const done = result !== null && !failed

  return (
    <div className="flex flex-col items-start gap-5 pt-2.5">
      {turnstileSiteKey && !done && (
        <Turnstile
          key={turnstileRound}
          siteKey={turnstileSiteKey}
          onToken={setTurnstileToken}
        />
      )}
      <Button
        disabled={sending || done}
        onClick={() => {
          setSending(true)
          void send(turnstileToken).then((sent) => {
            setResult(sent)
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
        {sending ? labels.sending : labels.submit}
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
