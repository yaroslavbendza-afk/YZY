import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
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

const demoAccounts = JSON.parse(
  readFileSync(new URL("./demo-accounts.json", import.meta.url), "utf8"),
);

export function createAuth(store) {
  function identifyUser(req, res, next) {
    const token = getAuthCookie(req);
    if (!token) return next();

    const tokenHash = sessionHash(token);
    const { accounts, sessions } = store.read();
    const session = sessions.find(
      (item) => item.tokenHash === tokenHash && item.expiresAt > Date.now(),
    );
    if (session) {
      req.user =
        accounts.find((account) => account.id === session.userId) ??
        demoAccounts.find((account) => account.id === session.userId);
    }
    next();
  }

  function requireUser(req, res, next) {
    if (!req.user) throw new ApiError(401, "Log in to continue.");
    next();
  }

  function startSession(res, user, previousToken, newAccount = false) {
    const { token, session } = createSession(user.id);
    const previousHash = previousToken ? sessionHash(previousToken) : null;
    store.update((data) => {
      if (newAccount) {
        if (
          [...demoAccounts, ...data.accounts].some(
            (account) => account.email === user.email,
          )
        ) {
          throw new ApiError(409, "An account with this email already exists.");
        }
        data.accounts.push(user);
      }
      data.sessions = data.sessions.filter(
        (item) =>
          item.expiresAt > Date.now() && item.tokenHash !== previousHash,
      );
      data.sessions.push(session);
    });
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
    startSession(res, user, getAuthCookie(req), true);
    res.status(201).json({ user: publicUser(user) });
  });

  router.post("/login", async (req, res) => {
    const { email, password } = req.body;
    const normalizedEmail =
      typeof email === "string" ? email.trim().toLowerCase() : "";
    const account = store
      .read()
      .accounts.find((item) => item.email === normalizedEmail);
    let user = demoAccounts.find(
      (demo) => demo.email === normalizedEmail && demo.password === password,
    );
    if (account && (await verifyPassword(password, account.passwordHash)))
      user = account;
    if (!user) throw new ApiError(401, "Email or password is incorrect.");

    startSession(res, user, getAuthCookie(req));
    res.json({ user: publicUser(user) });
  });

  router.post("/demo", (req, res) => {
    const user = demoAccounts[0];
    startSession(res, user, getAuthCookie(req));
    res.json({ user: publicUser(user) });
  });

  router.get("/me", requireUser, (req, res) =>
    res.json({ user: publicUser(req.user) }),
  );

  router.post("/logout", (req, res) => {
    const token = getAuthCookie(req);
    if (req.user && token) {
      const tokenHash = sessionHash(token);
      store.update((data) => {
        data.sessions = data.sessions.filter(
          (item) => item.tokenHash !== tokenHash,
        );
      });
    }
    clearAuthCookie(res);
    res.status(204).end();
  });

  return { router, identifyUser, requireUser };
}
