import assert from "node:assert/strict";
import { test } from "node:test";
import {
  initialState,
  playSong,
  togglePlayback,
  changeSong,
  advancePlayback,
  seekPlayback,
  changeVolume,
  changeSpeed,
} from "../src/hooks/playerState.js";

const catalog = [
  { id: "one", duration: "0:10" },
  { id: "two", duration: "0:20" },
  { id: "three", duration: "0:30" },
].map((track) => ({ ...track, audioSrc: `/audio/${track.id}.wav` }));

function play(track = catalog[0], queue = catalog, state = initialState) {
  return playSong(state, track, queue);
}

test("catalog placeholders neither start playback nor enter the queue", () => {
  const placeholder = { id: "placeholder", duration: "3:00" };
  const tracks = [placeholder, ...catalog];
  assert.equal(play(placeholder, tracks), initialState);
  const state = togglePlayback(initialState, tracks);
  assert.equal(state.currentTrack, catalog[0]);
  assert.deepEqual(state.queue, catalog);
});

test("a selected playlist uses its own ordered queue", () => {
  const queue = [catalog[2], catalog[0]];
  const state = changeSong(play(queue[0], queue), 1, catalog, 0);
  assert.equal(state.currentTrack.id, "one");
  assert.deepEqual(
    state.queue.map((track) => track.id),
    ["three", "one"],
  );
  assert.equal(state.progress, 0);
});

test("same track in the same queue pauses and resumes without losing position", () => {
  const playing = seekPlayback(play(), 4);
  const paused = play(catalog[0], [...catalog], playing);
  assert.equal(paused.isPlaying, false);
  assert.equal(paused.progress, 4);
  const resumed = play(catalog[0], catalog, paused);
  assert.equal(resumed.isPlaying, true);
  assert.equal(resumed.progress, 4);
});

test("same track from a different queue starts the new queue instead of pausing", () => {
  const oldQueue = seekPlayback(play(), 4);
  const newQueue = play(catalog[0], [catalog[0], catalog[2]], oldQueue);
  assert.equal(newQueue.isPlaying, true);
  assert.equal(newQueue.progress, 0);
  assert.deepEqual(
    newQueue.queue.map((track) => track.id),
    ["one", "three"],
  );
  const reordered = play(catalog[0], [catalog[2], catalog[0]], newQueue);
  assert.equal(reordered.isPlaying, true);
});

test("elapsed time respects speed and paused previews do not advance", () => {
  const faster = changeSpeed(play(), 2);
  const advanced = advancePlayback(faster, 2, 0);
  assert.equal(advanced.progress, 4);
  const paused = togglePlayback(advanced, catalog);
  assert.equal(advancePlayback(paused, 100, 0), paused);
});

test("track end advances within the queue and queue end stops without repeat", () => {
  const second = advancePlayback(play(), 10, 0);
  assert.equal(second.currentTrack.id, "two");
  const stopped = advancePlayback(play(catalog[2]), 30, 0);
  assert.equal(stopped.currentTrack.id, "three");
  assert.equal(stopped.isPlaying, false);
  assert.equal(stopped.progress, 30);
  const restarted = togglePlayback(stopped, catalog);
  assert.equal(restarted.progress, 0);
  assert.equal(restarted.isPlaying, true);
});

test("repeat wraps queue boundaries while previous stays first without repeat", () => {
  const first = changeSong(play(), -1, catalog, 0);
  assert.equal(first.currentTrack.id, "one");
  const repeating = { ...play(catalog[2]), isRepeat: true };
  assert.equal(advancePlayback(repeating, 30, 0).currentTrack.id, "one");
  const repeatFirst = { ...play(), isRepeat: true };
  assert.equal(
    changeSong(repeatFirst, -1, catalog, 0).currentTrack.id,
    "three",
  );
});

test("shuffle remains inside the selected queue and avoids the current track", () => {
  const queue = [catalog[0], catalog[2]];
  const shuffled = { ...play(queue[0], queue), isShuffle: true };
  for (const random of [0, 0.49, 0.9999]) {
    assert.equal(
      changeSong(shuffled, 1, catalog, random).currentTrack.id,
      "three",
    );
  }
});

test("seek and volume are bounded and empty catalogs do not start playback", () => {
  const state = play();
  assert.equal(seekPlayback(state, -3).progress, 0);
  assert.equal(seekPlayback(state, 300).progress, 10);
  assert.equal(changeVolume(state, -1).volume, 0);
  assert.equal(changeVolume(state, 2).volume, 1);
  assert.equal(togglePlayback(initialState, []), initialState);
});
