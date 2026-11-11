import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api/client";

export function usePlaylists(userId) {
  const [result, setResult] = useState(null);
  const [reload, setReload] = useState(0);
  const [pendingUserId, setPendingUserId] = useState(null);
  const changeRequest = useRef(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPlaylists() {
      try {
        const data = await apiRequest("/playlists", {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setResult({ userId, reload, playlists: data.playlists, error: null });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({ userId, reload, playlists: [], error });
        }
      }
    }

    const timer = setTimeout(loadPlaylists, 0);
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

  async function changePlaylist(path, method, body) {
    if (changeRequest.current) {
      throw new DOMException("A request is already in progress.", "AbortError");
    }

    const controller = new AbortController();
    changeRequest.current = controller;
    setPendingUserId(userId);

    try {
      const data = await apiRequest(path, {
        method,
        body,
        signal: controller.signal,
      });
      controller.signal.throwIfAborted();
      refetch();
      return data?.playlist;
    } finally {
      if (changeRequest.current === controller) {
        changeRequest.current = null;
      }
      if (!changeRequest.current) setPendingUserId(null);
    }
  }

  function createPlaylist(title, trackId) {
    const body = {};
    if (title !== undefined) body.title = title;
    if (trackId !== undefined) body.trackId = trackId;
    return changePlaylist("/playlists", "POST", body);
  }

  function updatePlaylist(id, changes) {
    return changePlaylist(
      `/playlists/${encodeURIComponent(id)}`,
      "PATCH",
      changes,
    );
  }

  function deletePlaylist(id) {
    return changePlaylist(`/playlists/${encodeURIComponent(id)}`, "DELETE");
  }

  function addTrack(id, trackId) {
    return changePlaylist(
      `/playlists/${encodeURIComponent(id)}/tracks`,
      "POST",
      {
        trackId,
      },
    );
  }

  function removeTrack(id, trackId) {
    return changePlaylist(
      `/playlists/${encodeURIComponent(id)}/tracks/${encodeURIComponent(trackId)}`,
      "DELETE",
    );
  }

  const isCurrent = result?.userId === userId && result?.reload === reload;
  const isPending = Boolean(userId) && pendingUserId === userId;

  return {
    playlists: result && result.userId === userId ? result.playlists : [],
    isLoading: !isCurrent,
    error: isCurrent ? result.error : null,
    refetch,
    isPending,
    createPlaylist,
    updatePlaylist,
    deletePlaylist,
    addTrack,
    removeTrack,
  };
}

export default usePlaylists;
