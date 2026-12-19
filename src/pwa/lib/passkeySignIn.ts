import { apiClient, assertApiOk, unwrapApiResponse } from '@/lib/api/client';
import { base64UrlToBytes, bufferToBase64Url } from '../encoding';

interface RawCredentialDescriptor {
  id: string;
  type: PublicKeyCredentialType;
  transports?: AuthenticatorTransport[];
}

interface RawRequestOptions extends Omit<PublicKeyCredentialRequestOptions, 'challenge' | 'allowCredentials'> {
  challenge: string;
  allowCredentials?: RawCredentialDescriptor[];
}

export async function signInWithPasskey(): Promise<void> {
  const raw = unwrapApiResponse(
    await apiClient.GET('/auth/passkey/options'),
    'Failed to start passkey sign in',
  );
  if (!raw) throw new Error('Failed to start passkey sign in');

  const options = raw as unknown as RawRequestOptions;
  const credential = (await navigator.credentials.get({
    publicKey: {
      ...options,
      challenge: base64UrlToBytes(options.challenge),
      allowCredentials: options.allowCredentials?.map((c) => ({ ...c, id: base64UrlToBytes(c.id) })),
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error('Sign in was cancelled');

  const assertion = credential.response as AuthenticatorAssertionResponse;
  const verifyRes = await apiClient.POST('/auth/passkey/verify', {
    body: {
      id: credential.id,
      rawId: bufferToBase64Url(credential.rawId),
      type: credential.type as 'public-key',
      response: {
        clientDataJSON: bufferToBase64Url(assertion.clientDataJSON),
        authenticatorData: bufferToBase64Url(assertion.authenticatorData),
        signature: bufferToBase64Url(assertion.signature),
        ...(assertion.userHandle ? { userHandle: bufferToBase64Url(assertion.userHandle) } : {}),
      },
    },
  });
  assertApiOk(verifyRes, 'Failed to verify passkey');
}
