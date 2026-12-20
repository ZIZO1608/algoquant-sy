// "Confirm with Face ID" while signing an agreement (server/passkey.mjs checks the answer).
const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export const passkeyAvailable = async () => {
  try {
    return Boolean(window.PublicKeyCredential) && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
};

/** Makes a key on this device, then signs the challenge with it. The phone asks twice: once for each. */
export async function confirmWithDevice(challenge: string, name: string) {
  const made = (await navigator.credentials.create({
    publicKey: {
      challenge: bytes(challenge),
      rp: { name: "AlgoQuant" },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name, displayName: name },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  const reg = made?.response as AuthenticatorAttestationResponse | undefined;
  const key = reg?.getPublicKey?.();
  if (!made || !reg || !key) throw new Error("no key");
  const got = (await navigator.credentials.get({
    publicKey: { challenge: bytes(challenge), allowCredentials: [{ type: "public-key", id: made.rawId }], userVerification: "required", timeout: 60_000 },
  })) as PublicKeyCredential | null;
  if (!got) throw new Error("not confirmed");
  const a = got.response as AuthenticatorAssertionResponse;
  return { challenge, alg: reg.getPublicKeyAlgorithm(), publicKey: b64(key), authenticatorData: b64(a.authenticatorData), clientDataJSON: b64(a.clientDataJSON), signature: b64(a.signature) };
}
