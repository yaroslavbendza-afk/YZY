import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createStemMixer, defaultMix } from "../audio/stemMixer.js";
import {
  initialState,
  isPlayableTrack,
  playSong,
  togglePlayback,
  changeSong,
  seekPlayback,
  changeVolume,
  changeSpeed,
} from "./playerState.js";

export default function usePlayer(tracks = [], userId) {
  const startingQueue = tracks.filter(isPlayableTrack);
  const [player, setPlayer] = useState(initialState);
  const [audioStatus, setAudioStatus] = useState("idle");
  const [waveforms, setWaveforms] = useState({});
  const [stemMix, setStemMix] = useState(defaultMix);
  const currentPlayer = useRef(initialState);
  const mixer = useRef(null);
  const currentMix = useRef(defaultMix);
  const playback = useRef({ version: 0 });
  const uploadOwner = useRef(null);

  function update(next) {
    currentPlayer.current = next;
    setPlayer(next);
  }

  function currentPosition() {
    const state = currentPlayer.current;
    const position = mixer.current?.position();
    return position == null ? state : seekPlayback(state, position);
  }

  function switchPlayback(next) {
    const track = next.currentTrack;
    if (track?.id !== currentPlayer.current.currentTrack?.id) {
      next = { ...next, audioMode: track?.audioSrc ? "original" : "stems" };
      setWaveforms({});
    }
    const version = ++playback.current.version;
    mixer.current?.stop();
    update(next);

    const stems = track?.stems;
    if (stems && currentMix.current.solo && !stems[currentMix.current.solo]) {
      updateMix({ ...currentMix.current, solo: null });
    }
    const sources =
      track?.audioSrc && next.audioMode === "original"
        ? { original: track.audioSrc }
        : stems;
    if (!next.isPlaying || !sources) {
      setAudioStatus("idle");
      return;
    }

    setAudioStatus("loading");
    void startAudio();

    async function startAudio() {
      try {
        mixer.current ??= createStemMixer();
        mixer.current.setSpeed(next.speed);
        mixer.current.setVolume(next.volume);
        mixer.current.setMix(currentMix.current);
        const peaks = await mixer.current.play(sources, next.progress, () => {
          if (version === playback.current.version) moveTrack(1);
        });
        if (version === playback.current.version) {
          setWaveforms((previous) => ({ ...previous, ...peaks }));
          setAudioStatus("playing");
        }
      } catch {
        if (version !== playback.current.version) return;
        mixer.current?.stop();
        update({ ...currentPlayer.current, isPlaying: false });
        setAudioStatus("error");
      }
    }
  }

  const updateProgress = useEffectEvent(() => {
    const current = currentPlayer.current;
    if (!current.isPlaying) return;
    const position = mixer.current?.position();
    if (position != null) update(seekPlayback(current, position));
  });

  useEffect(() => {
    if (!player.isPlaying) return;
    const timer = window.setInterval(() => updateProgress(), 100);
    return () => window.clearInterval(timer);
  }, [player.isPlaying]);

  useEffect(() => {
    const lifecycle = playback.current;
    return () => {
      lifecycle.version++;
      void mixer.current?.close();
      mixer.current = null;
    };
  }, []);

  const stopOldUpload = useEffectEvent(() => {
    if (!uploadOwner.current || uploadOwner.current === userId) return;
    uploadOwner.current = null;
    if (currentPlayer.current.currentTrack?.isUpload) {
      switchPlayback({
        ...currentPlayer.current,
        currentTrack: null,
        queue: [],
        progress: 0,
        isPlaying: false,
      });
      updateMix(defaultMix);
    }
    mixer.current?.clearCache();
  });

  useEffect(() => {
    stopOldUpload();
  }, [userId]);

  function playTrack(track, queue = tracks) {
    if (!isPlayableTrack(track)) return;
    if (track.isUpload) uploadOwner.current = userId;
    switchPlayback(playSong(currentPosition(), track, queue));
  }

  function togglePlay() {
    switchPlayback(togglePlayback(currentPosition(), startingQueue));
  }

  function moveTrack(direction) {
    switchPlayback(changeSong(currentPosition(), direction, startingQueue));
  }

  function setProgress(value) {
    const next = seekPlayback(currentPlayer.current, value);
    if (
      (next.currentTrack?.stems || next.currentTrack?.audioSrc) &&
      next.isPlaying
    )
      switchPlayback(next);
    else update(next);
  }

  function setVolume(value) {
    const next = changeVolume(currentPosition(), value);
    mixer.current?.setVolume(next.volume);
    update(next);
  }

  function setSpeed(value) {
    const next = changeSpeed(currentPosition(), value);
    mixer.current?.setSpeed(next.speed);
    update(next);
  }

  function updateMix(nextMix) {
    currentMix.current = nextMix;
    setStemMix(nextMix);
    mixer.current?.setMix(nextMix);
  }

  function setAudioMode(audioMode) {
    if (
      currentPlayer.current.audioMode === audioMode ||
      !currentPlayer.current.currentTrack?.audioSrc
    )
      return;
    switchPlayback({ ...currentPosition(), audioMode });
  }

  function changeStemMix(nextMix) {
    updateMix(nextMix);
    setAudioMode("stems");
  }

  return {
    ...player,
    audioStatus,
    waveforms,
    setAudioMode,
    stemMix,
    queueTrackIds: player.queue.map((track) => track.id),
    playTrack,
    togglePlay,
    previousTrack: () => moveTrack(-1),
    nextTrack: () => moveTrack(1),
    setProgress,
    setVolume,
    setSpeed,
    setStemLevel: (name, level) => {
      const mix = currentMix.current;
      changeStemMix({ ...mix, levels: { ...mix.levels, [name]: level } });
    },
    toggleStemMute: (name) => {
      const mix = currentMix.current;
      changeStemMix({
        ...mix,
        muted: { ...mix.muted, [name]: !mix.muted[name] },
      });
    },
    toggleStemSolo: (name) => {
      const mix = currentMix.current;
      changeStemMix({ ...mix, solo: mix.solo === name ? null : name });
    },
    resetMix: () => updateMix(defaultMix),
    toggleShuffle: () => {
      const state = currentPlayer.current;
      update({ ...state, isShuffle: !state.isShuffle });
    },
    toggleRepeat: () => {
      const state = currentPlayer.current;
      update({ ...state, isRepeat: !state.isRepeat });
    },
  };
}
