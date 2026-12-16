import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api/client";

export function useLikes(userId) {
  const [result, setResult] = useState(null);
  const [reload, setReload] = useState(0);
  const [pendingUserId, setPendingUserId] = useState(null);
  const changeRequest = useRef(null);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();

    async function loadLikes() {
      try {
        const data = await apiRequest("/likes", { signal: controller.signal });
        if (!controller.signal.aborted) {
          setResult({
            userId,
            reload,
            likedTrackIds: data.likedTrackIds,
            error: null,
          });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({ userId, reload, likedTrackIds: [], error });
        }
      }
    }

    const timer = setTimeout(loadLikes, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [userId, reload]);

  useEffect(() => {
    return () => {
      changeRequest.current?.abort();
      changeRequest.current = null;
    };
  }, [userId]);

  function refetch() {
    setReload((previous) => previous + 1);
  }

  const likedTrackIds =
    userId && result?.userId === userId ? result.likedTrackIds : [];
  const isCurrent = result?.userId === userId && result?.reload === reload;
  const isLoading = Boolean(userId) && !isCurrent;
  const isSaving = Boolean(userId) && pendingUserId === userId;

  async function toggleLike(trackId) {
    if (changeRequest.current || isLoading) {
      throw new DOMException("A request is already in progress.", "AbortError");
    }

    const controller = new AbortController();
    changeRequest.current = controller;
    setPendingUserId(userId);

    try {
      let data;
      if (likedTrackIds.includes(trackId)) {
        data = await apiRequest(`/likes/${encodeURIComponent(trackId)}`, {
          method: "DELETE",
          signal: controller.signal,
        });
      } else {
        data = await apiRequest("/likes", {
          method: "POST",
          body: { trackId },
          signal: controller.signal,
        });
      }
      controller.signal.throwIfAborted();
      refetch();
      return data.likedTrackIds;
    } finally {
      if (changeRequest.current === controller) {
        changeRequest.current = null;
      }
      if (!changeRequest.current) setPendingUserId(null);
    }
  }

  return {
    likedTrackIds,
    isLoading,
    error: userId && isCurrent ? result.error : null,
    refetch,
    toggleLike,
    isPending: isSaving || isLoading,
  };
}

export default useLikes;
