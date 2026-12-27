import type { SessionTypeId } from '@/lib/session-type-ids'
import type { SubmissionErrors, SubmissionValues } from '@/lib/submission'

/**
 * The contract between the form and the submission API (`worker/`). Every
 * body is JSON; field errors carry the messages from `content.json`.
 *
 * - `POST /submissions` `{ type, values, turnstileToken }` → `202 SubmitPending`
 * - `POST /verify` `{ token }` → `200 VerifyResponse`
 * - `POST /verify/resend` `{ token, turnstileToken }` →
 *   `200 ResendVerificationResponse`
 * - `GET /edit` (edit token as `Authorization: Bearer …`) → `200 EditDraft`
 * - `PUT /edit` `{ values, turnstileToken }` (same header) →
 *   `200 SubmitPending | SubmitUpdated`
 * - `POST /edit/resend` `{ turnstileToken }` (same header) → `200 ResendResponse`
 *
 * Failures answer with `ApiError` and a 4xx/5xx status.
 */

export interface SubmitRequest {
  type: SessionTypeId
  values: SubmissionValues
  /** From the Cloudflare Turnstile widget; single use. */
  turnstileToken: string
}

/** Saved, waiting for the address to be verified through the emailed link. */
export interface SubmitPending {
  status: 'pending'
  email: string
}

/** An edit from the verified address: saved and verified straight away. */
export interface SubmitUpdated {
  status: 'updated'
  email: string
}

export interface VerifyRequest {
  token: string
}

export interface VerifyResponse {
  status: 'verified'
  type: SessionTypeId
  id: string
}

export interface ResendVerificationRequest {
  /** From the earlier verification link, expired or not. */
  token: string
  turnstileToken: string
}

/**
 * `resent`: a fresh link went to the address of the version the token is for.
 * `not-needed`: that version is already verified, or a newer one is.
 */
export interface ResendVerificationResponse {
  status: 'resent' | 'not-needed'
}

/** The latest verified version of a submission, to prefill the edit form. */
export interface EditDraft {
  id: string
  type: SessionTypeId
  values: SubmissionValues
}

export interface EditRequest {
  values: SubmissionValues
  turnstileToken: string
}

export interface ResendRequest {
  turnstileToken: string
}

/**
 * The copy and a fresh edit link went to the submission's current address,
 * which the answer doesn't name: the link that asked may be an old mailbox's.
 */
export interface ResendResponse {
  status: 'resent'
}

export type ApiErrorCode =
  /** Field errors in `errors`, keyed by field key. */
  | 'invalid'
  /** Malformed request or unknown session type. */
  | 'bad-request'
  /** The submission deadline has passed. */
  | 'closed'
  /** The Turnstile check is missing, expired or failed. */
  | 'captcha'
  /** Too many requests from this client, or emails to this address, a minute. */
  | 'rate-limited'
  /** This address has had its verification emails for the day. */
  | 'mail-limit'
  /** The verification or edit link is malformed or tampered with. */
  | 'invalid-token'
  /**
   * The edit link went to an address the submission no longer uses, or was
   * mailed before links named an address and the address has changed since.
   * `POST /edit/resend` mails a working link to the current address.
   */
  | 'link-replaced'
  /** The verification link has expired; `POST /verify/resend` mails a new one. */
  | 'expired'
  /** No submission for the link. */
  | 'not-found'
  | 'server'

export interface ApiError {
  error: ApiErrorCode
  errors?: SubmissionErrors
}

/** How long a verification link stays valid. */
export const verifyTokenHours = 48
