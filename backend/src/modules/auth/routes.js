import { randomUUID } from "node:crypto";
import { Router } from "express";
import { ApiError } from "../../http/errors.js";
import { textField } from "../../http/validation.js";
import {
  clearAuthCookie,
  createSession,
  getAuthCookie,
  hashPassword,
  publicUser,
  sessionHash,
  setAuthCookie,
  verifyPassword,
} from "./credentials.js";

import { demoAccounts } from "./demo-accounts.js";

export function createAuth(store) {
  async function identifyUser(req, res, next) {
    const token = getAuthCookie(req);
    if (!token) return next();

    req.user = await store.findSessionUser(sessionHash(token));
    next();
  }

  function requireUser(req, res, next) {
    if (!req.user) throw new ApiError(401, "Log in to continue.");
    next();
  }

  async function startSession(res, user, previousToken, account) {
    const { token, session } = createSession(user.id);
    const previousHash = previousToken ? sessionHash(previousToken) : null;
    if (!(await store.saveSession(session, previousHash, account))) {
      throw new ApiError(409, "An account with this email already exists.");
    }
    setAuthCookie(res, token);
  }

  const router = Router();

  router.post("/register", async (req, res) => {
    const name = textField(req.body.name, "Name", 100);
    const email = textField(req.body.email, "Email", 254).toLowerCase();
    const { password } = req.body;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ApiError(400, "Enter a valid email address.");
    }
    if (
      typeof password !== "string" ||
      password.length < 8 ||
      password.length > 128
    ) {
      throw new ApiError(400, "Password must contain 8–128 characters.");
    }
    const passwordHash = await hashPassword(password);
    const user = { id: `user-${randomUUID()}`, name, email, passwordHash };
    await startSession(res, user, getAuthCookie(req), user);
    res.status(201).json({ user: publicUser(user) });
  });

  router.post("/login", async (req, res) => {
    const { email, password } = req.body;
    const normalizedEmail =
      typeof email === "string" ? email.trim().toLowerCase() : "";
    const account = normalizedEmail.includes("\u0000")
      ? undefined
      : await store.findAccount(normalizedEmail);
    let user = demoAccounts.find(
      (demo) => demo.email === normalizedEmail && demo.password === password,
    );
    if (account && (await verifyPassword(password, account.passwordHash)))
      user = account;
    if (!user) throw new ApiError(401, "Email or password is incorrect.");

    await startSession(res, user, getAuthCookie(req));
    res.json({ user: publicUser(user) });
  });

  router.post("/demo", async (req, res) => {
    const user = demoAccounts[0];
    await startSession(res, user, getAuthCookie(req));
    res.json({ user: publicUser(user) });
  });

  router.get("/me", requireUser, (req, res) =>
    res.json({ user: publicUser(req.user) }),
  );

  router.post("/logout", async (req, res) => {
    const token = getAuthCookie(req);
    if (req.user && token) {
      await store.deleteSession(sessionHash(token));
    }
    clearAuthCookie(res);
    res.status(204).end();
  });

  return { router, identifyUser, requireUser };
}
