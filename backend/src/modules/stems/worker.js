import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import decode from "@audio/decode";
import separate from "@audio/neural-separate";
import {
  maxTrackSeconds,
  separatedStemNames,
} from "../../../../shared/stemConfig.js";

function toStereoWav(channels, sampleRate, scale) {
  const frames = channels[0].length;
  const bytes = frames * 4;
  const wav = Buffer.allocUnsafe(44 + bytes);
  wav.write("RIFF");
  wav.writeUInt32LE(36 + bytes, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(bytes, 40);
  for (let frame = 0; frame < frames; frame++) {
    wav.writeInt16LE(
      Math.round(channels[0][frame] * scale * 32767),
      44 + frame * 4,
    );
    wav.writeInt16LE(
      Math.round(channels[1][frame] * scale * 32767),
      46 + frame * 4,
    );
  }
  return wav;
}

function mixScale(stems, frames) {
  let peak = 1;
  for (let channel = 0; channel < 2; channel++) {
    for (let frame = 0; frame < frames; frame++) {
      let sum = 0;
      for (const stem of stems) {
        const sample = stem[channel][frame];
        if (!Number.isFinite(sample))
          throw new Error("SCNet returned invalid samples.");
        peak = Math.max(peak, Math.abs(sample));
        sum += sample;
      }
      peak = Math.max(peak, Math.abs(sum));
    }
  }
  return 1 / peak;
}

async function processTrack(input, directory) {
  let audio;
  try {
    audio = await decode(await readFile(input));
  } catch {
    return {
      error: "This file could not be decoded. Choose a valid MP3 or WAV.",
    };
  }
  const { channelData, sampleRate } = audio;
  const [left, right = left] = channelData;
  const seconds = (left?.length ?? 0) / sampleRate;
  if (
    !Number.isFinite(seconds) ||
    seconds < 1 ||
    seconds > maxTrackSeconds ||
    channelData.length > 2
  ) {
    return {
      error: `Choose a mono or stereo track between 1 and ${maxTrackSeconds} seconds.`,
    };
  }

  const { stems } = await separate([left, right], {
    model: "scnet",
    device: "node",
    sampleRate,
    step: 0.5,
    progress: ({ chunk, totalChunks }) => {
      process.send({ progress: Math.round((chunk / totalChunks) * 95) });
    },
  });
  const channels = separatedStemNames.map((name) => stems[name]);
  const scale = mixScale(channels, left.length);
  for (const [index, name] of separatedStemNames.entries()) {
    await writeFile(
      join(directory, `${name}.wav`),
      toStereoWav(channels[index], sampleRate, scale),
    );
  }
  return { seconds };
}

try {
  process.send(await processTrack(process.argv[2], process.argv[3]));
} catch (error) {
  console.error("SCNet worker:", error.message);
  process.send({
    error:
      "SCNet could not separate this track. Check the model cache and try again.",
  });
} finally {
  process.disconnect();
}
