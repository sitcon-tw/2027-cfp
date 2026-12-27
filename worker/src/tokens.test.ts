import { describe, expect, it } from 'vitest'

import {
  addressTag,
  createEditToken,
  createLegacyEditToken,
  createVerifyToken,
  newSubmissionId,
  readEditToken,
  readVerifyToken,
  submissionType,
} from './tokens'

const secret = 'test-secret'
const now = Date.parse('2026-11-01T00:00:00Z')

describe('submission IDs', () => {
  it('carry their session type', () => {
    for (const type of ['normal', 'undefined', 'demo'] as const) {
      const id = newSubmissionId(type)
      expect(id).toMatch(/^[GOD]-[0-9A-HJKMNP-TV-Z]{8}$/)
      expect(submissionType(id)).toBe(type)
    }
    expect(submissionType('X-12345678')).toBeNull()
    expect(submissionType('G-1234567I')).toBeNull()
  })
})

describe('verify tokens', () => {
  it('round-trip until they expire', async () => {
    const token = await createVerifyToken(secret, 'G-7K3M9Q2X', 3, now + 1000)
    expect(await readVerifyToken(secret, token, now)).toEqual({
      status: 'ok',
      id: 'G-7K3M9Q2X',
      version: 3,
    })
    expect(await readVerifyToken(secret, token, now + 1000)).toEqual({
      status: 'expired',
      id: 'G-7K3M9Q2X',
      version: 3,
    })
  })

  it('reject tampering and other secrets', async () => {
    const token = await createVerifyToken(secret, 'G-7K3M9Q2X', 1, now + 1000)
    const tampered = token.replace('.1.', '.2.')
    expect(await readVerifyToken(secret, tampered, now)).toEqual({
      status: 'invalid',
    })
    expect(await readVerifyToken('other', token, now)).toEqual({
      status: 'invalid',
    })
    expect(await readVerifyToken(secret, 'garbage', now)).toEqual({
      status: 'invalid',
    })
  })

  it('are not edit tokens, and the other way round', async () => {
    const verify = await createVerifyToken(secret, 'G-7K3M9Q2X', 1, now + 1000)
    const edit = await createEditToken(secret, 'G-7K3M9Q2X', 'a@example.com')
    expect(await readEditToken(secret, verify)).toBeNull()
    expect(await readVerifyToken(secret, edit, now)).toEqual({
      status: 'invalid',
    })
  })
})

describe('edit tokens', () => {
  it('name the address they were mailed to, without revealing it', async () => {
    const edit = await createEditToken(secret, 'G-7K3M9Q2X', ' A@Example.com ')
    expect(edit).not.toContain('example')
    expect(await readEditToken(secret, edit)).toEqual({
      id: 'G-7K3M9Q2X',
      address: await addressTag('a@example.com'),
    })
    expect(await addressTag('a@example.com')).not.toBe(
      await addressTag('b@example.com'),
    )
  })

  it('read legacy links without an address', async () => {
    const legacy = await createLegacyEditToken(secret, 'G-7K3M9Q2X')
    expect(await readEditToken(secret, legacy)).toEqual({
      id: 'G-7K3M9Q2X',
      address: null,
    })
  })

  it('reject tampering', async () => {
    const edit = await createEditToken(secret, 'G-7K3M9Q2X', 'a@example.com')
    const [, id, , signature] = edit.split('.')
    const other = await addressTag('b@example.com')
    expect(
      await readEditToken(secret, ['e2', id, other, signature].join('.')),
    ).toBeNull()
    expect(await readEditToken(secret, `e1.${id}.${signature}`)).toBeNull()
    expect(await readEditToken('other', edit)).toBeNull()
  })
})
