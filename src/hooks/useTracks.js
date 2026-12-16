import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";

export function useTracks({ query = "", genre = "" } = {}) {
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState(null);

  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  if (genre && genre !== "All") params.set("genre", genre);
  const suffix = params.toString();
  const path = suffix ? `/tracks?${suffix}` : "/tracks";

  useEffect(() => {
    const controller = new AbortController();

    async function loadTracks() {
      try {
        const data = await apiRequest(path, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setResult({ path, reload, tracks: data.tracks, error: null });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({ path, reload, tracks: [], error });
        }
      }
    }

    const timer = setTimeout(loadTracks, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [path, reload]);

  function refetch() {
    setReload((previous) => previous + 1);
  }

  const isCurrent = result?.path === path && result?.reload === reload;

  return {
    tracks: isCurrent ? result.tracks : [],
    isLoading: !isCurrent,
    error: isCurrent ? result.error : null,
    refetch,
  };
}

export default useTracks;
