import { useEffect, useState } from "react";
import {
  initialState,
  playSong,
  togglePlayback,
  changeSong,
  advancePlayback,
  seekPlayback,
  changeVolume,
  changeSpeed,
} from "./playerState.js";

export default function usePlayer(tracks = []) {
  const [player, setPlayer] = useState(initialState);

  useEffect(() => {
    if (!player.isPlaying) return;

    let previousTime = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const elapsed = (now - previousTime) / 1000;
      const random = Math.random();
      setPlayer((current) => advancePlayback(current, elapsed, random));
      previousTime = now;
    }, 250);

    return () => window.clearInterval(timer);
  }, [player.isPlaying]);

  function playTrack(track, queue = tracks) {
    setPlayer((current) => playSong(current, track, queue));
  }

  function togglePlay() {
    setPlayer((current) => togglePlayback(current, tracks));
  }

  function moveTrack(direction) {
    const random = Math.random();
    setPlayer((current) => changeSong(current, direction, tracks, random));
  }

  function setProgress(value) {
    setPlayer((current) => seekPlayback(current, value));
  }

  function setVolume(value) {
    setPlayer((current) => changeVolume(current, value));
  }

  function setSpeed(value) {
    setPlayer((current) => changeSpeed(current, value));
  }

  function toggleShuffle() {
    setPlayer((current) => ({ ...current, isShuffle: !current.isShuffle }));
  }

  function toggleRepeat() {
    setPlayer((current) => ({ ...current, isRepeat: !current.isRepeat }));
  }

  return {
    ...player,
    queueTrackIds: player.queue.map((track) => track.id),
    playTrack,
    togglePlay,
    previousTrack: () => moveTrack(-1),
    nextTrack: () => moveTrack(1),
    setProgress,
    setVolume,
    setSpeed,
    toggleShuffle,
    toggleRepeat,
  };
}
