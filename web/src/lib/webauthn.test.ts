import { describe, expect, it } from 'vitest'
import { ApiError, UnexpectedResponseError } from '~/api/mutator'
import { STRINGS } from '~/lib/strings'
import {
  b64urlToBuffer,
  bufferToB64url,
  isPasskeyCancelled,
  isWebAuthnAvailable,
  parseCreationOptions,
  parseRequestOptions,
  passkeyErrorText,
  toAssertionJson,
  toRegistrationJson,
} from './webauthn'

function arrayOf(buffer: BufferSource): number[] {
  const view = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  return Array.from(view)
}

function fakeCredential(response: object): PublicKeyCredential {
  return {
    id: 'abc',
    rawId: new Uint8Array([1, 2, 3]).buffer,
    type: 'public-key',
    getClientExtensionResults: () => ({}),
    response,
  } as unknown as PublicKeyCredential
}

describe('base64url', () => {
  it('roundtrip byte acak tanpa padding maupun alphabet non-url', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255])
    const encoded = bufferToB64url(bytes.buffer)
    expect(encoded).not.toMatch(/[+/=]/)
    expect(arrayOf(b64urlToBuffer(encoded))).toEqual(Array.from(bytes))
  })

  it('mendecode alphabet url-safe tanpa padding', () => {
    expect(arrayOf(b64urlToBuffer('_w'))).toEqual([255])
    expect(bufferToB64url(new Uint8Array([255]).buffer)).toBe('_w')
  })
})

describe('parseCreationOptions', () => {
  it('membuka bungkus publicKey dan mengubah semua bidang biner', () => {
    const options = parseCreationOptions({
      publicKey: {
        challenge: 'AQID',
        rp: { id: 'localhost', name: 'Expense' },
        user: { id: 'BAUG', name: 'a@b.c', displayName: 'A' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
        excludeCredentials: [{ id: 'BwgJ', type: 'public-key', transports: ['internal'] }],
      },
    })
    expect(arrayOf(options.challenge)).toEqual([1, 2, 3])
    expect(arrayOf(options.user.id)).toEqual([4, 5, 6])
    expect(options.excludeCredentials?.[0]?.id).toBeInstanceOf(ArrayBuffer)
    expect(options.authenticatorSelection).toEqual({ residentKey: 'required', userVerification: 'preferred' })
    expect(options.pubKeyCredParams).toEqual([{ type: 'public-key', alg: -7 }])
    expect(options.rp).toEqual({ id: 'localhost', name: 'Expense' })
  })

  it('menerima opsi sebagai string JSON (bentuk yang diketik OpenAPI)', () => {
    const options = parseCreationOptions(
      '{"publicKey":{"challenge":"AQID","rp":{"id":"localhost","name":"E"},"user":{"id":"BAUG","name":"a","displayName":"a"},"pubKeyCredParams":[]}}',
    )
    expect(arrayOf(options.challenge)).toEqual([1, 2, 3])
    expect(arrayOf(options.user.id)).toEqual([4, 5, 6])
  })

  it('menolak payload yang bukan JSON valid', () => {
    expect(() => parseCreationOptions('bukan-json')).toThrow(UnexpectedResponseError)
  })

  it('menolak JSON tanpa challenge', () => {
    expect(() => parseCreationOptions({})).toThrow(UnexpectedResponseError)
  })
})

describe('parseRequestOptions', () => {
  it('mengubah challenge dan allowCredentials, meneruskan rpId', () => {
    const options = parseRequestOptions({
      publicKey: {
        challenge: 'AQID',
        rpId: 'localhost',
        userVerification: 'preferred',
        allowCredentials: [{ id: 'BwgJ', type: 'public-key' }],
      },
    })
    expect(arrayOf(options.challenge)).toEqual([1, 2, 3])
    expect(options.rpId).toBe('localhost')
    expect(options.userVerification).toBe('preferred')
    expect(arrayOf(options.allowCredentials?.[0]?.id as BufferSource)).toEqual([7, 8, 9])
  })

  it('menolak payload tanpa challenge', () => {
    expect(() => parseRequestOptions('[]')).toThrow(UnexpectedResponseError)
  })
})

describe('toRegistrationJson', () => {
  it('menserialisasi hasil navigator.credentials.create ke format webauthn-json', () => {
    const json = toRegistrationJson(
      fakeCredential({
        clientDataJSON: new Uint8Array([9]).buffer,
        attestationObject: new Uint8Array([8]).buffer,
        getTransports: () => ['internal'],
      }),
    )
    expect(json).toEqual({
      id: 'abc',
      rawId: 'AQID',
      type: 'public-key',
      clientExtensionResults: {},
      response: { clientDataJSON: 'CQ', attestationObject: 'CA', transports: ['internal'] },
    })
  })
})

describe('toAssertionJson', () => {
  it('menserialisasi assertion dengan userHandle null', () => {
    const json = toAssertionJson(
      fakeCredential({
        clientDataJSON: new Uint8Array([9]).buffer,
        authenticatorData: new Uint8Array([7]).buffer,
        signature: new Uint8Array([6]).buffer,
        userHandle: null,
      }),
    )
    expect(json.response).toEqual({
      clientDataJSON: 'CQ',
      authenticatorData: 'Bw',
      signature: 'Bg',
      userHandle: null,
    })
  })

  it('meng-encode userHandle yang ada', () => {
    const json = toAssertionJson(
      fakeCredential({
        clientDataJSON: new Uint8Array([9]).buffer,
        authenticatorData: new Uint8Array([7]).buffer,
        signature: new Uint8Array([6]).buffer,
        userHandle: new Uint8Array([10]).buffer,
      }),
    )
    expect(json.response.userHandle).toBe('Cg')
  })
})

describe('isWebAuthnAvailable', () => {
  it('false pada jsdom (tanpa PublicKeyCredential)', () => {
    expect(isWebAuthnAvailable()).toBe(false)
  })
})

describe('isPasskeyCancelled', () => {
  it('memperlakukan NotAllowedError dan AbortError sebagai pembatalan', () => {
    expect(isPasskeyCancelled(new DOMException('x', 'NotAllowedError'))).toBe(true)
    expect(isPasskeyCancelled(new DOMException('x', 'AbortError'))).toBe(true)
    expect(isPasskeyCancelled(new DOMException('x', 'InvalidStateError'))).toBe(false)
    expect(isPasskeyCancelled(new Error('x'))).toBe(false)
  })
})

describe('passkeyErrorText', () => {
  it('memetakan error WebAuthn dan API ke pesan', () => {
    expect(passkeyErrorText(new DOMException('x', 'NotAllowedError'))).toBe(STRINGS.passkey.cancelled)
    expect(passkeyErrorText(new DOMException('x', 'InvalidStateError'))).toBe(STRINGS.passkey.invalidState)
    expect(passkeyErrorText(new DOMException('x', 'NotSupportedError'))).toBe(STRINGS.passkey.notSupported)
    expect(passkeyErrorText(new DOMException('x', 'SecurityError'))).toBe(STRINGS.passkey.security)
    expect(passkeyErrorText(new ApiError(409, { code: 'CONFLICT', message: 'Passkey sudah terdaftar' }))).toBe(
      'Passkey sudah terdaftar',
    )
    expect(passkeyErrorText(new Error('?'))).toBe(STRINGS.errors.unknown)
  })
})
