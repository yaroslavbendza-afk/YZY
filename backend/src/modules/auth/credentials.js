import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const deriveKey = promisify(scrypt);

export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const key = await deriveKey(password, salt, 64);
  return `${salt}:${key.toString("hex")}`;
}

export async function verifyPassword(password, passwordHash) {
  if (typeof password !== "string" || password.length > 128) return false;
  const [salt, hash] = passwordHash.split(":");
  const expected = Buffer.from(hash, "hex");
  const actual = await deriveKey(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function sessionHash(token) {
  return createHash("sha256").update(token).digest("hex");
}

export function createSession(userId) {
  const token = randomBytes(32).toString("hex");
  return {
    token,
    session: {
      tokenHash: sessionHash(token),
      userId,
      expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
    },
  };
}

const cookieName = "yzy_session";

export function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

export function getAuthCookie(request) {
  const cookies = (request.headers.cookie || "").split(";");
  const cookie = cookies.find((item) =>
    item.trim().startsWith(`${cookieName}=`),
  );
  return cookie?.trim().slice(cookieName.length + 1);
}

export function setAuthCookie(response, token) {
  response.setHeader(
    "Set-Cookie",
    `${cookieName}=${token}; Path=/api; HttpOnly; SameSite=Strict`,
  );
}

export function clearAuthCookie(response) {
  response.setHeader(
    "Set-Cookie",
    `${cookieName}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0`,
  );
}
