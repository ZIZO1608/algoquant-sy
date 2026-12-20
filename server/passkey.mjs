// "Confirm with Face ID": a WebAuthn check used once, while signing an agreement.
//
// The phone makes a key pair that only works after Face ID, a fingerprint or the device PIN, then signs a challenge
// that contains the agreement's fingerprint. We keep the public key and the signed data as evidence. It proves that
// the person holding the device approved this exact text; it does not prove their legal identity.
import { createHash, createPublicKey, randomBytes, verify } from "node:crypto";

const sha = (b) => createHash("sha256").update(b).digest();
const TTL = 5 * 60_000;
/** challenge -> { ref, hash, exp } */
const pending = new Map();
setInterval(() => {
  for (const [k, v] of pending) if (v.exp < Date.now()) pending.delete(k);
}, 60_000).unref();

/** A single-use challenge tied to one submission and one text. */
export function newChallenge(ref, textHash) {
  const challenge = sha(Buffer.concat([Buffer.from(textHash, "hex"), randomBytes(32)])).toString("base64url");
  if (pending.size > 5000) pending.clear();
  pending.set(challenge, { ref, hash: textHash, exp: Date.now() + TTL });
  return challenge;
}

/**
 * Checks the browser's answer. Returns { ok, evidence } or { ok: false }.
 * @param a { challenge, alg, publicKey (SPKI), authenticatorData, clientDataJSON, signature }, all base64url but alg
 * @param expect { ref, hash, origin, rpId }
 */
export function checkAssertion(a, expect) {
  try {
    const p = pending.get(a.challenge);
    pending.delete(a.challenge);
    if (!p || p.exp < Date.now() || p.ref !== expect.ref || p.hash !== expect.hash) return { ok: false };
    const raw = Buffer.from(a.clientDataJSON, "base64url");
    const client = JSON.parse(raw.toString("utf8"));
    if (client.type !== "webauthn.get" || client.challenge !== a.challenge || client.origin !== expect.origin) return { ok: false };
    const auth = Buffer.from(a.authenticatorData, "base64url");
    if (auth.length < 37 || !auth.subarray(0, 32).equals(sha(Buffer.from(expect.rpId)))) return { ok: false };
    // bit 0: someone was there; bit 2: Face ID, fingerprint or PIN passed
    if ((auth[32] & 0b101) !== 0b101) return { ok: false };
    const key = createPublicKey({ key: Buffer.from(a.publicKey, "base64url"), format: "der", type: "spki" });
    if (![-7, -257].includes(a.alg) || (a.alg === -7) !== (key.asymmetricKeyType === "ec")) return { ok: false };
    if (!verify("sha256", Buffer.concat([auth, sha(raw)]), key, Buffer.from(a.signature, "base64url"))) return { ok: false };
    return { ok: true, evidence: { alg: a.alg, publicKey: a.publicKey, authenticatorData: a.authenticatorData, clientDataJSON: a.clientDataJSON, signature: a.signature } };
  } catch {
    return { ok: false };
  }
}
