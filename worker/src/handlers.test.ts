import { afterEach, describe, expect, it } from 'vitest'

import { deadlines } from '@/lib/deadlines'

import type { SessionTypeId } from '@/lib/session-type-ids'
import type { SubmissionValues } from '@/lib/submission'

import type { EmailMessage } from './gmail'
import {
  createSubmission,
  HttpError,
  loadEdit,
  resendEdit,
  resendVerification,
  saveEdit,
  verify,
  type Deps,
} from './handlers'
import { MemoryStore, validValues } from './test-utils'
import { createEditToken, createLegacyEditToken } from './tokens'

const open = Date.parse('2026-11-01T12:00:00+08:00')
const closed = Date.parse('2027-01-16T00:00:00+08:00')

function setup(now = open) {
  const stores = new Map<SessionTypeId, MemoryStore>()
  const sent: EmailMessage[] = []
  const mailed = new Map<string, number>()
  const tokens: unknown[] = []
  const deps: Deps = {
    async store(type) {
      if (!stores.has(type)) stores.set(type, new MemoryStore(type))
      return stores.get(type)!
    },
    async send(message) {
      sent.push(message)
    },
    async mailQuota(address) {
      const count = (mailed.get(address) ?? 0) + 1
      if (count > 3) return 'mail-limit'
      mailed.set(address, count)
      return 'ok'
    },
    // Each test passes the check unless it swaps this out.
    async isHuman(token) {
      tokens.push(token)
      return true
    },
    secret: 'test-secret',
    siteUrl: 'https://sitcon.org/2027/cfp/',
    now,
  }
  const store = (type: SessionTypeId) => stores.get(type)!
  return { deps, sent, store, tokens }
}

const robot: Partial<Deps> = { isHuman: async () => false }

/** The token in the last email's button link. */
function lastToken(sent: EmailMessage[], param: 'token' | 'edit') {
  const link = /https:\/\/sitcon\.org\/2027\/cfp\/\S+/.exec(sent.at(-1)!.text)
  return new URL(link![0]).searchParams.get(param)!
}

async function rejects(promise: Promise<unknown>, status: number) {
  const error = await promise.then(
    () => null,
    (error: unknown) => error,
  )
  expect(error).toBeInstanceOf(HttpError)
  expect((error as HttpError).status).toBe(status)
  return error as HttpError
}

async function submitAndVerify(
  deps: Deps,
  sent: EmailMessage[],
  values: SubmissionValues = validValues('normal'),
) {
  await createSubmission({ type: 'normal', values }, deps)
  await verify({ token: lastToken(sent, 'token') }, deps)
  return `Bearer ${lastToken(sent, 'edit')}`
}

describe('submitting', () => {
  it('saves an unverified row and emails only a link', async () => {
    const { deps, sent, store } = setup()
    const values = validValues('normal', { title: 'SECRET TITLE' })
    expect(await createSubmission({ type: 'normal', values }, deps)).toEqual({
      status: 'pending',
      email: 'speaker@example.com',
    })
    expect(store('normal').summary()).toEqual([[1, '未驗證']])
    expect(sent).toHaveLength(1)
    expect(sent[0].to).toBe('speaker@example.com')
    expect(sent[0].text).toContain(
      'https://sitcon.org/2027/cfp/submit/verify?token=',
    )
    // The verification email never echoes what was typed into the form.
    expect(sent[0].text + sent[0].html).not.toContain('SECRET TITLE')
  })

  it('returns field errors from the shared validation', async () => {
    const { deps } = setup()
    const error = await rejects(
      createSubmission(
        { type: 'normal', values: validValues('normal', { title: '' }) },
        deps,
      ),
      422,
    )
    expect(Object.keys(error.body.errors!)).toEqual(['title'])
  })

  it('rejects unknown types and closes at the deadline', async () => {
    await rejects(
      createSubmission({ type: 'x', values: {} }, setup().deps),
      400,
    )
    await rejects(
      createSubmission(
        { type: 'normal', values: validValues('normal') },
        setup(closed).deps,
      ),
      403,
    )
  })

  it('limits verification emails per address, before saving', async () => {
    const { deps, sent, store } = setup()
    const body = { type: 'normal', values: validValues('normal') }
    for (let i = 0; i < 3; i++) await createSubmission(body, deps)
    const error = await rejects(createSubmission(body, deps), 429)
    expect(error.body.error).toBe('mail-limit')
    expect(store('normal').rows).toHaveLength(3)
    expect(sent).toHaveLength(3)
  })

  it('needs a passed Turnstile check, before saving or mailing', async () => {
    const { deps, sent, store, tokens } = setup()
    const values = validValues('normal')
    await createSubmission(
      { type: 'normal', values, turnstileToken: 't' },
      deps,
    )
    expect(tokens).toEqual(['t'])

    const error = await rejects(
      createSubmission({ type: 'normal', values }, { ...deps, ...robot }),
      403,
    )
    expect(error.body.error).toBe('captcha')
    expect(store('normal').rows).toHaveLength(1)
    expect(sent).toHaveLength(1)
  })
})

describe('verifying', () => {
  it('verifies once and emails the copy with an edit link', async () => {
    const { deps, sent, store } = setup()
    const values = validValues('normal', { title: 'My <talk>' })
    await createSubmission({ type: 'normal', values }, deps)
    const token = lastToken(sent, 'token')

    const result = await verify({ token }, deps)
    expect(result).toMatchObject({ status: 'verified', type: 'normal' })
    expect(store('normal').summary()).toEqual([[1, '已驗證']])
    expect(sent).toHaveLength(2)
    expect(sent[1].subject).toContain('My <talk>')
    expect(sent[1].html).toContain('My &lt;talk&gt;')
    expect(sent[1].html).not.toContain('My <talk>')
    expect(sent[1].text).toContain(
      'https://sitcon.org/2027/cfp/submit/normal?edit=',
    )

    // Opening the link again (or a mail scanner) sends nothing more.
    await verify({ token }, deps)
    expect(sent).toHaveLength(2)
  })

  it('rejects tampered and expired links', async () => {
    const { deps, sent } = setup()
    await createSubmission(
      { type: 'normal', values: validValues('normal') },
      deps,
    )
    const token = lastToken(sent, 'token')
    await rejects(verify({ token: `${token}x` }, deps), 400)
    await rejects(
      verify({ token }, { ...deps, now: open + 49 * 60 * 60 * 1000 }),
      410,
    )
  })

  it('still verifies after the deadline, for submissions sent before it', async () => {
    const { deps, sent } = setup(Date.parse('2027-01-15T23:00:00+08:00'))
    await createSubmission(
      { type: 'normal', values: validValues('normal') },
      deps,
    )
    const late = { ...deps, now: Date.parse('2027-01-16T01:00:00+08:00') }
    await expect(
      verify({ token: lastToken(sent, 'token') }, late),
    ).resolves.toMatchObject({ status: 'verified' })
  })
})

describe('editing', () => {
  it('loads the current version', async () => {
    const { deps, sent } = setup()
    const values = validValues('normal', { title: 'First' })
    const auth = await submitAndVerify(deps, sent, values)
    const draft = await loadEdit(auth, deps)
    expect(draft.type).toBe('normal')
    expect(draft.id).toMatch(/^G-/)
    expect(draft.values.title).toBe('First')
  })

  it('appends a verified version from the same address', async () => {
    const { deps, sent, store } = setup()
    const auth = await submitAndVerify(deps, sent)
    const result = await saveEdit(
      auth,
      {
        values: validValues('normal', {
          title: 'Second',
          contactEmail: 'SPEAKER@example.com',
        }),
      },
      deps,
    )
    expect(result.status).toBe('updated')
    expect(store('normal').summary()).toEqual([
      [1, '已取代'],
      [2, '已驗證'],
    ])
    expect(sent.at(-1)!.subject).toContain('Second')
    expect((await loadEdit(auth, deps)).values.title).toBe('Second')
  })

  it('verifies a new address before the version counts', async () => {
    const { deps, sent, store } = setup()
    const auth = await submitAndVerify(deps, sent)
    const values = validValues('normal', {
      title: 'Moved',
      contactEmail: 'new@example.com',
    })
    expect(await saveEdit(auth, { values }, deps)).toEqual({
      status: 'pending',
      email: 'new@example.com',
    })
    expect(sent.at(-1)!.to).toBe('new@example.com')
    expect(store('normal').summary()).toEqual([
      [1, '已驗證'],
      [2, '未驗證'],
    ])
    // Until then, the edit link still opens the verified version.
    expect((await loadEdit(auth, deps)).values.title).not.toBe('Moved')

    await verify({ token: lastToken(sent, 'token') }, deps)
    expect(store('normal').summary()).toEqual([
      [1, '已取代'],
      [2, '已驗證'],
    ])
    expect(sent.at(-1)!.to).toBe('new@example.com')
  })

  it("retires the old address's link once a new one is verified", async () => {
    const { deps, sent, store } = setup()
    const old = await submitAndVerify(deps, sent)
    const values = validValues('normal', { contactEmail: 'new@example.com' })
    await saveEdit(old, { values }, deps)
    await verify({ token: lastToken(sent, 'token') }, deps)
    const current = `Bearer ${lastToken(sent, 'edit')}`

    // The old mailbox can neither read the submission nor save over it,
    // even keeping the new address (which would skip verification).
    const error = await rejects(loadEdit(old, deps), 401)
    expect(error.body.error).toBe('link-replaced')
    const saved = await rejects(saveEdit(old, { values }, deps), 401)
    expect(saved.body.error).toBe('link-replaced')
    expect(store('normal').rows).toHaveLength(2)

    const draft = await loadEdit(current, deps)
    expect(draft.values.contactEmail).toBe('new@example.com')
    expect((await saveEdit(current, { values }, deps)).status).toBe('updated')
  })

  it('honours links mailed before they named an address', async () => {
    const { deps, sent, store } = setup()
    await submitAndVerify(deps, sent)
    const [{ id }] = await store('normal').index()
    const legacy = `Bearer ${await createLegacyEditToken(deps.secret, id)}`
    // Same address throughout, in another case: still valid.
    await saveEdit(
      legacy,
      {
        values: validValues('normal', { contactEmail: 'Speaker@Example.com' }),
      },
      deps,
    )
    await expect(loadEdit(legacy, deps)).resolves.toBeTruthy()

    // A pending change keeps it valid; a verified one retires it.
    const values = validValues('normal', { contactEmail: 'new@example.com' })
    await saveEdit(legacy, { values }, deps)
    await expect(loadEdit(legacy, deps)).resolves.toBeTruthy()
    await verify({ token: lastToken(sent, 'token') }, deps)
    const error = await rejects(loadEdit(legacy, deps), 401)
    expect(error.body.error).toBe('link-replaced')

    // Even after moving back, the history shows another verified address.
    const current = `Bearer ${lastToken(sent, 'edit')}`
    await saveEdit(current, { values: validValues('normal') }, deps)
    await verify({ token: lastToken(sent, 'token') }, deps)
    await rejects(loadEdit(legacy, deps), 401)
  })

  it('keeps an older link from replacing a newer version', async () => {
    const { deps, sent, store } = setup()
    const auth = await submitAndVerify(deps, sent)
    await saveEdit(
      auth,
      { values: validValues('normal', { contactEmail: 'b@example.com' }) },
      deps,
    )
    const stale = lastToken(sent, 'token')
    await saveEdit(auth, { values: validValues('normal') }, deps)
    expect(store('normal').summary()).toEqual([
      [1, '已取代'],
      [2, '未驗證'],
      [3, '已驗證'],
    ])
    const before = sent.length
    await verify({ token: stale }, deps)
    expect(store('normal').summary()).toEqual([
      [1, '已取代'],
      [2, '已取代'],
      [3, '已驗證'],
    ])
    expect(sent).toHaveLength(before)
  })

  it('needs a passed Turnstile check to save an edit', async () => {
    const { deps, sent, store } = setup()
    const auth = await submitAndVerify(deps, sent)
    const values = validValues('normal', { contactEmail: 'other@example.com' })
    const error = await rejects(
      saveEdit(auth, { values }, { ...deps, ...robot }),
      403,
    )
    expect(error.body.error).toBe('captcha')
    expect(store('normal').rows).toHaveLength(1)
    // Loading the draft needs no check: it sends nothing.
    await expect(loadEdit(auth, { ...deps, ...robot })).resolves.toBeTruthy()
  })

  it('rejects bad tokens and closes at the deadline', async () => {
    const { deps, sent } = setup()
    const auth = await submitAndVerify(deps, sent)
    await rejects(loadEdit(null, deps), 401)
    await rejects(loadEdit(`${auth}x`, deps), 401)
    await rejects(loadEdit(auth, { ...deps, now: closed }), 403)
    await rejects(
      saveEdit(
        auth,
        { values: validValues('normal') },
        { ...deps, now: closed },
      ),
      403,
    )
  })

  it('has nothing to open before the first verification', async () => {
    const { deps, sent, store } = setup()
    await createSubmission(
      { type: 'normal', values: validValues('normal') },
      deps,
    )
    const [{ id }] = await store('normal').index()
    const auth = `Bearer ${await createEditToken(deps.secret, id, 'speaker@example.com')}`
    await rejects(loadEdit(auth, deps), 404)
    expect(sent).toHaveLength(1)
  })
})

describe('resending a verification link', () => {
  const later = open + 49 * 60 * 60 * 1000

  async function expired(now = later) {
    const setupResult = setup()
    const { deps, sent } = setupResult
    await createSubmission(
      { type: 'normal', values: validValues('normal') },
      deps,
    )
    const token = lastToken(sent, 'token')
    return { ...setupResult, token, deps: { ...deps, now } }
  }

  it('mails a working link for the same version', async () => {
    const { deps, sent, store, token, tokens } = await expired()
    await rejects(verify({ token }, deps), 410)
    // The answer names no address.
    expect(
      await resendVerification({ token, turnstileToken: 't' }, deps),
    ).toEqual({ status: 'resent' })
    expect(tokens.at(-1)).toBe('t')
    expect(sent).toHaveLength(2)
    expect(sent[1].to).toBe('speaker@example.com')
    expect(store('normal').summary()).toEqual([[1, '未驗證']])

    await verify({ token: lastToken(sent, 'token') }, deps)
    expect(store('normal').summary()).toEqual([[1, '已驗證']])
  })

  it('works after the deadline, as verifying does', async () => {
    const { deps, sent, store, token } = await expired(closed)
    await resendVerification({ token }, deps)
    await verify({ token: lastToken(sent, 'token') }, deps)
    expect(store('normal').summary()).toEqual([[1, '已驗證']])
  })

  it('mails nothing once the version is verified', async () => {
    const { deps, sent, token } = await expired()
    await verify({ token }, { ...deps, now: open })
    const mails = sent.length
    expect(await resendVerification({ token }, deps)).toEqual({
      status: 'not-needed',
    })
    expect(sent).toHaveLength(mails)
  })

  it('goes to the address of its own version, unless a newer one is verified', async () => {
    const { deps, sent } = setup()
    const auth = await submitAndVerify(deps, sent)
    const moved = validValues('normal', { contactEmail: 'new@example.com' })
    await saveEdit(auth, { values: moved }, deps)
    const token = lastToken(sent, 'token')
    const expiredDeps = { ...deps, now: later }
    await resendVerification({ token }, expiredDeps)
    expect(sent.at(-1)!.to).toBe('new@example.com')

    await saveEdit(auth, { values: validValues('normal') }, expiredDeps)
    const mails = sent.length
    expect(await resendVerification({ token }, expiredDeps)).toEqual({
      status: 'not-needed',
    })
    expect(sent).toHaveLength(mails)
  })

  it('needs a passed Turnstile check and counts against the mail quota', async () => {
    const { deps, sent, token } = await expired()
    const robotError = await rejects(
      resendVerification({ token }, { ...deps, ...robot }),
      403,
    )
    expect(robotError.body.error).toBe('captcha')
    expect(sent).toHaveLength(1)

    await resendVerification({ token }, deps)
    await resendVerification({ token }, deps)
    const error = await rejects(resendVerification({ token }, deps), 429)
    expect(error.body.error).toBe('mail-limit')
    expect(sent).toHaveLength(3)
  })

  it('rejects bad tokens and deleted submissions', async () => {
    const { deps, sent, store, token } = await expired()
    await rejects(resendVerification(null, deps), 400)
    await rejects(resendVerification({ token: `${token}x` }, deps), 400)
    store('normal').rows = []
    await rejects(resendVerification({ token }, deps), 404)
    expect(sent).toHaveLength(1)
  })
})

describe('resending an edit link', () => {
  /** A submission that moved address, behind a link mailed before #105. */
  async function movedWithLegacyLink() {
    const setupResult = setup()
    const { deps, sent, store } = setupResult
    await submitAndVerify(deps, sent)
    const [{ id }] = await store('normal').index()
    const legacy = `Bearer ${await createLegacyEditToken(deps.secret, id)}`
    const values = validValues('normal', { contactEmail: 'new@example.com' })
    await saveEdit(legacy, { values }, deps)
    await verify({ token: lastToken(sent, 'token') }, deps)
    await rejects(loadEdit(legacy, deps), 401)
    return { ...setupResult, legacy }
  }

  it('mails a working link to the current address', async () => {
    const { deps, sent, store, legacy, tokens } = await movedWithLegacyLink()
    const mails = sent.length
    const result = await resendEdit(legacy, { turnstileToken: 't' }, deps)

    // The answer names no address: the link may be the old mailbox's.
    expect(result).toEqual({ status: 'resent' })
    expect(sent).toHaveLength(mails + 1)
    expect(sent.at(-1)!.to).toBe('new@example.com')
    expect(tokens.at(-1)).toBe('t')
    const fresh = `Bearer ${lastToken(sent, 'edit')}`
    expect((await loadEdit(fresh, deps)).values.contactEmail).toBe(
      'new@example.com',
    )
    // Nothing is saved, and the retired link stays retired.
    expect(store('normal').rows).toHaveLength(2)
    await rejects(loadEdit(legacy, deps), 401)
  })

  it('mails the copy of the current version, not of a pending one', async () => {
    const { deps, sent, legacy } = await movedWithLegacyLink()
    const fresh = `Bearer ${lastToken(sent, 'edit')}`
    await saveEdit(
      fresh,
      {
        values: validValues('normal', {
          title: 'Pending',
          contactEmail: 'later@example.com',
        }),
      },
      deps,
    )
    await resendEdit(legacy, {}, deps)
    expect(sent.at(-1)!.to).toBe('new@example.com')
    expect(sent.at(-1)!.text).not.toContain('Pending')
  })

  it('needs a passed Turnstile check and counts against the mail quota', async () => {
    const { deps, sent, legacy } = await movedWithLegacyLink()
    const mails = sent.length
    await rejects(resendEdit(legacy, {}, { ...deps, ...robot }), 403)
    expect(sent).toHaveLength(mails)

    // new@example.com has had its verification email; two more fit the day.
    await resendEdit(legacy, {}, deps)
    await resendEdit(legacy, {}, deps)
    const error = await rejects(resendEdit(legacy, {}, deps), 429)
    expect(error.body.error).toBe('mail-limit')
    expect(sent).toHaveLength(mails + 2)
  })

  it('rejects bad tokens, unverified submissions and the deadline', async () => {
    const { deps, sent, legacy } = await movedWithLegacyLink()
    await rejects(resendEdit(null, {}, deps), 401)
    await rejects(resendEdit(`${legacy}x`, {}, deps), 401)
    await rejects(resendEdit(legacy, {}, { ...deps, now: closed }), 403)

    const other = setup()
    await createSubmission(
      { type: 'normal', values: validValues('normal') },
      other.deps,
    )
    const [{ id }] = await other.store('normal').index()
    const auth = `Bearer ${await createEditToken(other.deps.secret, id, 'speaker@example.com')}`
    await rejects(resendEdit(auth, {}, other.deps), 404)
    expect(sent.at(-1)!.to).toBe('new@example.com')
  })
})

describe('the SITCON × Yourator Demo 展 deadline', () => {
  const join = '是，我想參加，也可以在 1/9 到場'
  const skip = '否，只投稿 SITCON 2027 年會'
  const joinColumn = '是否參加 SITCON × Yourator Demo 展'
  const setupColumn = 'SITCON × Yourator Demo 展可布置時段'
  const announced = deadlines.yourator
  afterEach(() => {
    deadlines.yourator = announced
  })

  async function submitDemo(
    deps: Deps,
    sent: EmailMessage[],
    values = validValues('demo'),
  ) {
    await createSubmission({ type: 'demo', values }, deps)
    await verify({ token: lastToken(sent, 'token') }, deps)
    return `Bearer ${lastToken(sent, 'edit')}`
  }

  it('leaves the section empty in submissions sent after it', async () => {
    const { deps, store } = setup()
    deadlines.yourator = new Date(open - 1000)
    await createSubmission(
      { type: 'demo', values: validValues('demo', { yourator: join }) },
      deps,
    )
    expect(store('demo').rows[0][joinColumn]).toBe('')
    expect(store('demo').rows[0][setupColumn]).toBe('')
  })

  it('keeps the answers of the version edited after it', async () => {
    const { deps, sent, store } = setup()
    const auth = await submitDemo(
      deps,
      sent,
      validValues('demo', {
        yourator: join,
        youratorSetup: ['1/9（六）10:00 前'],
      }),
    )
    deadlines.yourator = new Date(open + 1000)
    const later = { ...deps, now: open + 2000 }
    await saveEdit(
      auth,
      { values: validValues('demo', { yourator: skip, title: 'New title' }) },
      later,
    )
    const latest = store('demo').rows.at(-1)!
    expect(latest['題目【公開】']).toBe('New title')
    expect(latest[joinColumn]).toBe(join)
    expect(latest[setupColumn]).toBe('1/9（六）10:00 前')
  })
})

describe('the organizers’ own columns', () => {
  it('carry 無效 to the versions an edit appends', async () => {
    const { deps, sent, store } = setup()
    const auth = await submitAndVerify(deps, sent)
    store('normal').rows[0]['無效'] = '撤稿'

    await saveEdit(
      auth,
      { values: validValues('normal', { title: 'B' }) },
      deps,
    )
    expect(store('normal').rows[1]['無效']).toBe('撤稿')

    // Also an edit to a new address, which waits for verification.
    const moved = validValues('normal', { contactEmail: 'new@example.com' })
    await saveEdit(auth, { values: moved }, deps)
    expect(store('normal').rows[2]['無效']).toBe('撤稿')
  })

  it('never come from what the form sends', async () => {
    const { deps, sent, store } = setup()
    const auth = await submitAndVerify(deps, sent)
    await saveEdit(
      auth,
      { values: { ...validValues('normal'), 無效: '' } },
      deps,
    )
    store('normal').rows[1]['無效'] = '撤稿'
    await saveEdit(
      auth,
      { values: { ...validValues('normal'), 無效: '' } },
      deps,
    )
    expect(store('normal').rows[2]['無效']).toBe('撤稿')
  })
})
