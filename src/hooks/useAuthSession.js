import { useEffect, useRef, useState } from "react";
import { apiRequest, AUTH_EXPIRED_EVENT } from "../api/client";

export function useAuthSession() {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPending, setIsPending] = useState(false);
  const [restorationError, setRestorationError] = useState(null);
  const [reload, setReload] = useState(0);
  const sessionRequest = useRef(null);
  const authRequest = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    sessionRequest.current = controller;

    async function restoreSession() {
      try {
        const data = await apiRequest("/auth/me", {
          signal: controller.signal,
          suppressAuthEvent: true,
        });
        if (!controller.signal.aborted) {
          setUser(data.user);
          setRestorationError(null);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          const sessionError = error.status === 401 ? null : error;
          setUser(null);
          setRestorationError(sessionError);
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    function expireSession() {
      controller.abort();
      authRequest.current?.abort();
      authRequest.current = null;
      setUser(null);
      setIsLoading(false);
      setIsPending(false);
      setRestorationError(null);
    }

    const timer = setTimeout(restoreSession, 0);
    window.addEventListener(AUTH_EXPIRED_EVENT, expireSession);
    return () => {
      clearTimeout(timer);
      controller.abort();
      authRequest.current?.abort();
      authRequest.current = null;
      window.removeEventListener(AUTH_EXPIRED_EVENT, expireSession);
    };
  }, [reload]);

  async function authenticate(path, body) {
    if (authRequest.current) return;
    sessionRequest.current?.abort();
    const controller = new AbortController();
    authRequest.current = controller;
    setIsPending(true);
    setRestorationError(null);

    try {
      const data = await apiRequest(path, {
        method: "POST",
        body,
        signal: controller.signal,
        suppressAuthEvent: true,
      });
      controller.signal.throwIfAborted();
      const currentUser = data?.user ?? null;
      setUser(currentUser);
      return currentUser;
    } finally {
      if (authRequest.current === controller) {
        authRequest.current = null;
        setIsPending(false);
        setIsLoading(false);
      }
    }
  }

  function login(credentials) {
    return authenticate("/auth/login", credentials);
  }

  function register(credentials) {
    return authenticate("/auth/register", credentials);
  }

  function loginDemo() {
    return authenticate("/auth/demo", {});
  }

  function logout() {
    return authenticate("/auth/logout", {});
  }

  function retrySession() {
    setIsLoading(true);
    setReload((previous) => previous + 1);
  }

  return {
    user,
    isLoading,
    isPending,
    restorationError,
    login,
    register,
    loginDemo,
    logout,
    retrySession,
  };
}
