import { mkdirSync, writeFileSync } from "node:fs";

const sampleRate = 16_000;
const duration = 24;
const frames = sampleRate * duration;
const output = new URL("../public/assets/audio/night-drive/", import.meta.url);
const song = {
  bpm: 80,
  chords: [
    [45, 48, 52, 55],
    [41, 45, 48, 52],
    [48, 52, 55, 59],
    [43, 47, 50, 55],
  ],
  seed: 8,
};

function wave(frequency, seconds) {
  return Math.sin(2 * Math.PI * frequency * seconds);
}

function tone(note, time, harmonics = 0.18) {
  const frequency = 440 * 2 ** ((note - 69) / 12);
  return (
    (wave(frequency, time) + harmonics * wave(frequency * 2, time)) /
    (1 + harmonics)
  );
}

function envelope(time, length, attack, release) {
  return Math.max(0, Math.min(1, time / attack, (length - time) / release));
}

function renderSong({ bpm, chords, seed }) {
  const beat = 60 / bpm;
  const drums = new Float32Array(frames);
  const bass = new Float32Array(frames);
  const melody = new Float32Array(frames);
  let previousNoise = 0;

  for (let i = 0; i < frames; i++) {
    const time = i / sampleRate;
    const beats = time / beat;
    const bar = Math.floor(beats / 4);
    const chord = chords[bar % chords.length];
    const inBar = beats % 4;
    const step = Math.floor(inBar * 2);
    const beatTime = (beats % 1) * beat;
    const stepTime = (((beats * 2) % 1) * beat) / 2;
    const fade = envelope(time, duration, 0.025, 0.4);

    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 0x80000000 - 1;
    const cymbal =
      (noise - previousNoise) *
      Math.exp(-stepTime * 70) *
      (step % 2 ? 0.045 : 0.028);
    previousNoise = noise;
    const kick =
      step === 0 || step === 4 || (bar % 2 && step === 6)
        ? wave(1, 48 * beatTime + 3 * (1 - Math.exp(-beatTime * 30))) *
          Math.exp(-beatTime * 22) *
          0.3
        : 0;
    const snare =
      step === 2 || step === 6
        ? (noise * 0.09 + wave(175, beatTime) * 0.07) * Math.exp(-beatTime * 26)
        : 0;
    drums[i] = fade * (kick + snare + cymbal);

    const bassNote = chord[0] - (step === 7 ? 0 : 12);
    bass[i] =
      fade *
      tone(bassNote, stepTime, 0.24) *
      envelope(stepTime, beat * 0.46, 0.012, 0.085) *
      0.26;

    const leadNote = chord[(step + bar) % chord.length] + 12;
    const lead =
      tone(leadNote, stepTime, 0.32) *
      envelope(stepTime, beat * 0.46, 0.009, 0.12) *
      0.15;
    const barTime = inBar * beat;
    let pad = 0;
    for (const note of chord) pad += tone(note, barTime) * 0.021;
    melody[i] = fade * (lead + pad * envelope(barTime, beat * 4, 0.18, 0.32));
  }

  return { drums, bass, melody };
}

function toWav(samples) {
  const byteLength = samples.length * 2;
  const file = Buffer.alloc(44 + byteLength);
  file.write("RIFF", 0);
  file.writeUInt32LE(36 + byteLength, 4);
  file.write("WAVEfmt ", 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(sampleRate, 24);
  file.writeUInt32LE(sampleRate * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write("data", 36);
  file.writeUInt32LE(byteLength, 40);
  samples.forEach((sample, index) => {
    const scaled = Math.round(Math.max(-1, Math.min(1, sample)) * 32767);
    file.writeInt16LE(scaled, 44 + index * 2);
  });
  return file;
}

mkdirSync(output, { recursive: true });
for (const [name, samples] of Object.entries(renderSong(song))) {
  writeFileSync(new URL(`${name}.wav`, output), toWav(samples));
}
