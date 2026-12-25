// Passwords are kept only as a salted scrypt hash: "scrypt:<salt>:<hash>", the same format as the owner's password.
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  return `scrypt:${salt.toString("hex")}:${(await derive(pw, salt, 64)).toString("hex")}`;
}

// compared against when there is no account, so "no such email" takes as long as "wrong password"
const nobody = hashPassword(randomBytes(16).toString("hex"));

export async function passwordOk(pw, stored) {
  const [, salt, hash] = (stored || (await nobody)).split(":");
  const want = Buffer.from(hash, "hex");
  const got = await derive(String(pw ?? ""), Buffer.from(salt, "hex"), 64);
  return timingSafeEqual(got, want) && Boolean(stored);
}
