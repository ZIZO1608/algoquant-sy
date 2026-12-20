// The only file that knows ManyChat: reading its webhook and sending through its API.
// To move to Meta's own Instagram API later, replace this file and keep the rest.

import { timingSafeEqual } from "node:crypto";
import { seal, unseal } from "./ai.mjs";
import { getSettings, setSetting } from "./db.mjs";

const API = "https://api.manychat.com";
const str = (v, max) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, max) : "");

/** `retry`: the message certainly did not go out, so sending again can't send it twice. */
export class SendError extends Error {
  constructor(message, retry = false) {
    super(message);
    this.retry = retry;
  }
}

/** A secret kept encrypted in settings, like the OpenRouter key. */
const sealedSetting = (name) => ({
  get: () => {
    const v = getSettings()[name];
    return v ? unseal(v) : "";
  },
  set: (v) => setSetting(name, v ? seal(v) : ""),
});
export const apiToken = sealedSetting("manychat_token_sealed");
export const webhookSecret = sealedSetting("manychat_secret_sealed");

export function secretMatches(given) {
  const want = Buffer.from(webhookSecret.get());
  const got = Buffer.from(String(given || ""));
  return want.length > 0 && want.length === got.length && timingSafeEqual(want, got);
}

/**
 * Reads the External Request body: ManyChat's "Full Contact Data", or our own { id, name, username, text }.
 * Returns null without a contact id. The id is kept as text because it can be larger than a JavaScript number holds.
 */
export function readWebhook(raw) {
  let b;
  try {
    b = JSON.parse(raw.replace(/("(?:id|subscriber_id)"\s*:\s*)(\d+)/g, '$1"$2"'));
  } catch {
    return null;
  }
  const id = str(b?.id ?? b?.subscriber_id, 30);
  if (!/^\d{1,25}$/.test(id)) return null;
  // a field ManyChat could not fill in arrives as {{its name}}
  const field = (v, max) => str(v, max).replace(/^\{\{.*\}\}$/s, "");
  const text = field(b.text ?? b.last_input_text, 3000);
  const chat = field(b.live_chat_url, 300);
  return {
    id,
    name: field(b.name, 120) || [field(b.first_name, 60), field(b.last_name, 60)].filter(Boolean).join(" "),
    username: field(b.username ?? b.ig_username, 80).replace(/^@/, ""),
    chatUrl: /^https:\/\/(?:app\.)?manychat\.com\//.test(chat) ? chat : "",
    // photos and voice notes arrive empty or as a link to Meta's file server
    text: !text || /^https?:\/\/\S*(?:fbcdn|fbsbx|cdninstagram)\.\S+$/i.test(text) ? "[attachment]" : text,
  };
}

/** Instagram refuses a text over 1000 bytes (Arabic letters take 2): split at sentence ends, then words. */
export function splitText(text, max = 950) {
  const size = (s) => Buffer.byteLength(s);
  const out = [];
  let cur = "";
  const add = (piece) => {
    if (size(cur + piece) <= max) {
      cur += piece;
      return;
    }
    if (cur.trim()) out.push(cur.trim());
    cur = "";
    if (size(piece) <= max) {
      cur = piece;
      return;
    }
    const words = piece.split(/(?<=\s)/);
    if (words.length > 1) words.forEach(add);
    else for (const ch of piece) add(ch);
  };
  text.split(/(?<=[.!؟?\n])/).forEach(add);
  if (cur.trim()) out.push(cur.trim());
  return out;
}

async function call(path, token, rawBody) {
  let r;
  try {
    r = await fetch(API + path, {
      method: rawBody ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...(rawBody ? { "Content-Type": "application/json" } : {}) },
      body: rawBody,
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) {
    // no connection was made, so nothing was sent; after a timeout nobody knows
    const never = ["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT"].includes(e?.cause?.code);
    throw new SendError(never ? "Could not reach ManyChat." : "ManyChat did not answer in time. The message may or may not have arrived: check the chat.", never);
  }
  const j = await r.json().catch(() => null);
  if (r.status === 429) throw new SendError("ManyChat is limiting how fast we send.", true);
  if (r.status === 401 || r.status === 403) throw new SendError("ManyChat refused the API token. Make a new one and save it.");
  if (!r.ok || j?.status !== "success") {
    const detail = [j?.message, j?.details && JSON.stringify(j.details)].filter(Boolean).join(" ").slice(0, 300);
    throw new SendError(`ManyChat ${r.status}: ${detail || "no details"}`);
  }
  return j;
}

/** Checks a token and returns the connected account's name. */
export async function accountName(token) {
  const j = await call("/fb/page/getInfo", token);
  return str(j.data?.name, 120) || str(j.data?.username, 120) || "connected";
}

/** Sends one reply (in one call, so a long one never goes out half). Throws SendError. */
export async function sendText(contactId, text) {
  const token = apiToken.get();
  if (!token) throw new SendError("There is no ManyChat API token yet.");
  if (!/^\d{1,25}$/.test(contactId)) throw new SendError("This contact has no valid ManyChat id.");
  const data = { version: "v2", content: { type: "instagram", messages: splitText(text).slice(0, 10).map((t) => ({ type: "text", text: t })) } };
  // the id goes in as written: JSON.stringify(Number(id)) would round a long one
  await call("/fb/sending/sendContent", token, `{"subscriber_id":${contactId.replace(/^0+(?=\d)/, "")},"data":${JSON.stringify(data)}}`);
}
