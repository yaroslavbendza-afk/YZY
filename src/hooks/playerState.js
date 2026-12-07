export const initialState = {
  currentTrack: null,
  queue: [],
  isPlaying: false,
  progress: 0,
  volume: 1,
  isShuffle: false,
  isRepeat: false,
  speed: 1,
  audioMode: "stems",
};

export function formatTime(seconds) {
  const time = Math.floor(seconds);
  return `${Math.floor(time / 60)}:${String(time % 60).padStart(2, "0")}`;
}

export function getDuration(track) {
  if (!track) return 0;
  if (Number.isFinite(track.durationSeconds)) return track.durationSeconds;
  const parts = (track.duration || "0:00").split(":");
  return Number(parts[0]) * 60 + Number(parts[1]);
}

export function isPlayableTrack(track) {
  return Boolean(
    track?.audioSrc || Object.values(track?.stems ?? {}).some(Boolean),
  );
}

export function playSong(state, track, tracks) {
  if (!isPlayableTrack(track)) return state;

  let queue = tracks.filter(isPlayableTrack);
  if (!queue.some((song) => song.id === track.id)) {
    queue = [track];
  }

  let sameQueue = state.queue.length === queue.length;
  for (let i = 0; i < queue.length && sameQueue; i++) {
    if (state.queue[i].id !== queue[i].id) sameQueue = false;
  }

  if (state.currentTrack?.id === track.id && sameQueue) {
    return togglePlayback({ ...state, queue }, tracks);
  }

  return {
    ...state,
    currentTrack: track,
    queue,
    progress: 0,
    isPlaying: true,
  };
}

export function togglePlayback(state, tracks) {
  if (!state.currentTrack)
    return playSong(state, tracks.find(isPlayableTrack), tracks);

  let progress = state.progress;
  if (progress >= getDuration(state.currentTrack)) progress = 0;

  return { ...state, isPlaying: !state.isPlaying, progress };
}

export function changeSong(state, direction, tracks, random = Math.random()) {
  if (!state.currentTrack)
    return playSong(state, tracks.find(isPlayableTrack), tracks);
  if (!state.queue.length) return state;

  const currentIndex = state.queue.findIndex(
    (track) => track.id === state.currentTrack.id,
  );
  let nextIndex = currentIndex + direction;

  if (state.isShuffle && state.queue.length > 1) {
    const offset = 1 + Math.floor(random * (state.queue.length - 1));
    nextIndex = (Math.max(currentIndex, 0) + offset) % state.queue.length;
  }

  if (nextIndex >= state.queue.length) {
    if (state.isRepeat) {
      nextIndex = 0;
    } else {
      return {
        ...state,
        isPlaying: false,
        progress: getDuration(state.currentTrack),
      };
    }
  }

  if (nextIndex < 0) {
    nextIndex = 0;
    if (state.isRepeat) nextIndex = state.queue.length - 1;
  }

  return {
    ...state,
    currentTrack: state.queue[nextIndex],
    progress: 0,
    isPlaying: true,
  };
}

export function advancePlayback(state, elapsed, random = Math.random()) {
  if (!state.isPlaying || !state.currentTrack) return state;

  const progress = state.progress + elapsed * state.speed;
  if (progress >= getDuration(state.currentTrack)) {
    return changeSong(state, 1, state.queue, random);
  }
  return { ...state, progress };
}

export function seekPlayback(state, value) {
  let progress = Number(value) || 0;
  progress = Math.max(0, Math.min(progress, getDuration(state.currentTrack)));
  return { ...state, progress };
}

export function changeVolume(state, value) {
  const volume = Math.max(0, Math.min(1, Number(value) || 0));
  return { ...state, volume };
}

export function changeSpeed(state, value) {
  const speed = Math.max(0.5, Math.min(2, Number(value) || 1));
  return { ...state, speed };
}
