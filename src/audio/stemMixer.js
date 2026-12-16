import { separatedStemNames } from "../../shared/stemConfig.js";

export const stemNames = [...separatedStemNames, "melody"];
export const defaultMix = {
  levels: Object.fromEntries(stemNames.map((name) => [name, 100])),
  muted: {},
  solo: null,
};

function waveform(buffer) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) =>
    buffer.getChannelData(index),
  );
  const size = Math.max(1, Math.floor(buffer.length / 64));
  const step = Math.max(1, Math.floor(size / 200));
  const peaks = Array.from({ length: 64 }, (_, index) => {
    const end = Math.min((index + 1) * size, buffer.length);
    let peak = 0;
    for (let frame = index * size; frame < end; frame += step) {
      for (const channel of channels) {
        peak = Math.max(peak, Math.abs(channel[frame]));
      }
    }
    return peak;
  });
  const max = Math.max(0.1, ...peaks);
  return peaks.map((peak) => (peak / max) ** 0.65);
}

export function createStemMixer() {
  const AudioContext = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioContext)
    throw new Error("This browser does not support Web Audio.");

  const context = new AudioContext();
  const master = context.createGain();
  master.connect(context.destination);
  const buffers = new Map();
  let active = null;
  let speed = 1;
  let mix = defaultMix;

  async function loadBuffer(url, signal) {
    if (buffers.has(url)) return buffers.get(url);
    const response = await fetch(url, { signal });
    if (!response.ok)
      throw new Error(`Audio file returned HTTP ${response.status}.`);
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    signal.throwIfAborted();
    const audio = { buffer, waveform: waveform(buffer) };
    buffers.set(url, audio);
    if (buffers.size > 9) buffers.delete(buffers.keys().next().value);
    return audio;
  }

  function stop() {
    const previous = active;
    active = null;
    if (!previous) return;
    previous.controller.abort();
    for (const { source, gain } of previous.nodes) {
      source.onended = null;
      source.stop();
      source.disconnect();
      gain.disconnect();
    }
  }

  function gainFor(name) {
    if (name === "original") return 1;
    if (mix.solo) return mix.solo === name ? mix.levels[name] / 100 : 0;
    return mix.muted[name] ? 0 : mix.levels[name] / 100;
  }

  function position() {
    if (!active || active.startTime === null) return null;
    const elapsed = Math.max(0, context.currentTime - active.startTime);
    return active.offset + elapsed * speed;
  }

  async function play(sources, offset, onEnd) {
    stop();
    const controller = new AbortController();
    const playback = { controller, offset, startTime: null, nodes: [] };
    active = playback;
    const names = sources.original
      ? ["original"]
      : stemNames.filter((name) => sources[name]);

    const [, decoded] = await Promise.all([
      context.resume(),
      Promise.all(
        names.map((name) => loadBuffer(sources[name], controller.signal)),
      ),
    ]);
    controller.signal.throwIfAborted();

    const startTime = context.currentTime + 0.03;
    playback.startTime = startTime;
    playback.nodes = names.map((name, index) => {
      const source = context.createBufferSource();
      source.buffer = decoded[index].buffer;
      source.playbackRate.value = speed;
      const gain = context.createGain();
      gain.gain.value = gainFor(name);
      source.connect(gain);
      gain.connect(master);
      return { name, source, gain };
    });
    playback.nodes[0].source.onended = () => {
      if (active === playback) onEnd();
    };
    for (const { source } of playback.nodes) source.start(startTime, offset);
    return Object.fromEntries(
      names.map((name, index) => [name, decoded[index].waveform]),
    );
  }

  function setSpeed(nextSpeed) {
    const current = position();
    if (current !== null && context.currentTime >= active.startTime) {
      active.offset = current;
      active.startTime = context.currentTime;
    }
    speed = nextSpeed;
    for (const { source } of active?.nodes ?? []) {
      source.playbackRate.setValueAtTime(speed, context.currentTime);
    }
  }

  function setMix(nextMix) {
    mix = nextMix;
    for (const { name, gain } of active?.nodes ?? []) {
      gain.gain.setTargetAtTime(gainFor(name), context.currentTime, 0.015);
    }
  }

  function setVolume(volume) {
    master.gain.setTargetAtTime(volume, context.currentTime, 0.015);
  }

  function close() {
    stop();
    return context.close();
  }

  return {
    play,
    stop,
    position,
    setSpeed,
    setMix,
    setVolume,
    close,
    clearCache: () => buffers.clear(),
  };
}
