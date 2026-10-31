import { getLoginUrl, getRegisterUrl, loginOptions, registerOptions } from '~/api/generated/pet'
import type { LoginResponse, Passkey } from '~/api/generated/model'
import { ApiError, NetworkError, UnexpectedResponseError, request } from '~/api/mutator'
import { STRINGS } from '~/lib/strings'

/**
 * Util WebAuthn (passkey): base64url ↔ ArrayBuffer, konversi opsi server ke
 * bentuk yang dimengerti `navigator.credentials`, dan serialisasi PublicKeyCredential
 * ke format webauthn-json (sama dengan FakeAuthenticator pada uji integrasi API).
 *
 * Dua kekhususan kontrak di sini — jangan diseragamkan dengan client Orval:
 * - Respons `register/options` dan `login/options` bertipe `string` di OpenAPI
 *   (controller mengembalikan JSON mentah lewat StringHttpMessageConverter),
 *   padahal nilai runtime adalah object `{"publicKey": {...}}`. `parse*Options`
 *   menerima keduanya.
 * - Body POST `register`/`login` harus JSON object tunggal; generated client
 *   melakukan `JSON.stringify(string)` sehingga ter-encode dobel dan dibaca
 *   server sebagai string literal (gagal diverifikasi). Keduanya dikirim lewat
 *   `request()` dengan objeknya.
 */

type RawDescriptor = Omit<PublicKeyCredentialDescriptor, 'id'> & { id: string }

type RawCreationOptions = {
  challenge: string
  rp: { id?: string; name: string }
  user: { id: string; name: string; displayName: string }
  pubKeyCredParams: PublicKeyCredentialParameters[]
  timeout?: number
  excludeCredentials?: RawDescriptor[]
  authenticatorSelection?: AuthenticatorSelectionCriteria
  attestation?: AttestationConveyancePreference
}

type RawRequestOptions = {
  challenge: string
  rpId?: string
  timeout?: number
  allowCredentials?: RawDescriptor[]
  userVerification?: UserVerificationRequirement
}

export type PasskeyRegistrationJson = {
  id: string
  rawId: string
  type: string
  clientExtensionResults: AuthenticationExtensionsClientOutputs
  response: {
    clientDataJSON: string
    attestationObject: string
    transports: string[]
  }
}

export type PasskeyAssertionJson = {
  id: string
  rawId: string
  type: string
  clientExtensionResults: AuthenticationExtensionsClientOutputs
  response: {
    clientDataJSON: string
    authenticatorData: string
    signature: string
    userHandle: string | null
  }
}

/** Peramban punya API WebAuthn (jsdom dan peramban lawas tidak). */
export function isWebAuthnAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential === 'function' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials?.create === 'function'
  )
}

export function bufferToB64url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function b64urlToBuffer(value: string): ArrayBuffer {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes.buffer
}

function parsePublicKeyOptions(raw: string | object): unknown {
  let parsed: unknown
  try {
    parsed = typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw
  } catch {
    throw new UnexpectedResponseError()
  }
  if (!parsed || typeof parsed !== 'object') throw new UnexpectedResponseError()
  const wrapper = parsed as { publicKey?: unknown }
  const options = wrapper.publicKey ?? parsed
  if (!options || typeof options !== 'object') throw new UnexpectedResponseError()
  return options
}

function toDescriptors(descriptors?: RawDescriptor[]): PublicKeyCredentialDescriptor[] | undefined {
  return descriptors?.map((item) => ({ ...item, id: b64urlToBuffer(item.id) }))
}

/** Bungkus JSON `{"publicKey": ...}` → PublicKeyCredentialCreationOptions siap dipakai browser. */
export function parseCreationOptions(raw: string | object): PublicKeyCredentialCreationOptions {
  const options = parsePublicKeyOptions(raw) as RawCreationOptions
  if (typeof options.challenge !== 'string' || !options.user) throw new UnexpectedResponseError()
  return {
    ...options,
    challenge: b64urlToBuffer(options.challenge),
    user: { ...options.user, id: b64urlToBuffer(options.user.id) },
    excludeCredentials: toDescriptors(options.excludeCredentials),
  }
}

/** Bungkus JSON `{"publicKey": ...}` → PublicKeyCredentialRequestOptions siap dipakai browser. */
export function parseRequestOptions(raw: string | object): PublicKeyCredentialRequestOptions {
  const options = parsePublicKeyOptions(raw) as RawRequestOptions
  if (typeof options.challenge !== 'string') throw new UnexpectedResponseError()
  return {
    ...options,
    challenge: b64urlToBuffer(options.challenge),
    allowCredentials: toDescriptors(options.allowCredentials),
  }
}

export function toRegistrationJson(credential: PublicKeyCredential): PasskeyRegistrationJson {
  const response = credential.response as AuthenticatorAttestationResponse
  return {
    id: credential.id,
    rawId: bufferToB64url(credential.rawId),
    type: credential.type,
    clientExtensionResults: credential.getClientExtensionResults(),
    response: {
      clientDataJSON: bufferToB64url(response.clientDataJSON),
      attestationObject: bufferToB64url(response.attestationObject),
      transports: response.getTransports(),
    },
  }
}

export function toAssertionJson(credential: PublicKeyCredential): PasskeyAssertionJson {
  const response = credential.response as AuthenticatorAssertionResponse
  return {
    id: credential.id,
    rawId: bufferToB64url(credential.rawId),
    type: credential.type,
    clientExtensionResults: credential.getClientExtensionResults(),
    response: {
      clientDataJSON: bufferToB64url(response.clientDataJSON),
      authenticatorData: bufferToB64url(response.authenticatorData),
      signature: bufferToB64url(response.signature),
      userHandle: response.userHandle === null ? null : bufferToB64url(response.userHandle),
    },
  }
}

/** Ambil opsi pendaftaran (server: POST /passkey/register/options). */
export async function startRegistration(): Promise<PublicKeyCredentialCreationOptions> {
  return parseCreationOptions(await registerOptions())
}

/** Ambil opsi assertion untuk login sekali-tap (server: POST /passkey/login/options). */
export async function startLogin(): Promise<PublicKeyCredentialRequestOptions> {
  return parseRequestOptions(await loginOptions())
}

/** Ceromoni pendaftaran penuh: opsi → navigator.credentials.create → POST /passkey/register. */
export async function createPasskey(): Promise<Passkey> {
  const publicKey = await startRegistration()
  const credential = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null
  if (!credential) throw new DOMException('Passkey dibatalkan', 'NotAllowedError')
  return request<Passkey>(getRegisterUrl(), { method: 'POST', body: toRegistrationJson(credential) })
}

/** Ceromoni login penuh: opsi → navigator.credentials.get → POST /passkey/login. */
export async function performPasskeyLogin(): Promise<LoginResponse> {
  const publicKey = await startLogin()
  const credential = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential | null
  if (!credential) throw new DOMException('Passkey dibatalkan', 'NotAllowedError')
  return request<LoginResponse>(getLoginUrl(), { method: 'POST', body: toAssertionJson(credential) })
}

/** Pembatalan (Escape/tutup prompt) bukan kesalahan — penangan memilih diam atau toast netral. */
export function isPasskeyCancelled(error: unknown): boolean {
  return error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'AbortError')
}

export function passkeyErrorText(error: unknown): string {
  if (isPasskeyCancelled(error)) return STRINGS.passkey.cancelled
  if (error instanceof ApiError || error instanceof NetworkError || error instanceof UnexpectedResponseError) {
    return error.message
  }
  if (error instanceof DOMException) {
    if (error.name === 'InvalidStateError') return STRINGS.passkey.invalidState
    if (error.name === 'NotSupportedError') return STRINGS.passkey.notSupported
    if (error.name === 'SecurityError') return STRINGS.passkey.security
  }
  return STRINGS.errors.unknown
}
