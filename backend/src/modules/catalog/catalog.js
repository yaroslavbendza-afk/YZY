import { separatedStemNames } from "../../../../shared/stemConfig.js";
import { ApiError } from "../../http/errors.js";

const edenAudio = "/assets/audio/eden-bby";

export const tracks = [
  {
    id: "eden-bby",
    index: "01",
    title: "EDEN BBY",
    artist: "Playboi Carti",
    genre: "HIP-HOP",
    duration: "3:56",
    durationSeconds: 236.094693877551,
    imageSrc: `${edenAudio}/cover.jpg`,
    audioSrc: `${edenAudio}/original.mp3`,
    stems: Object.fromEntries(
      separatedStemNames.map((name) => [name, `${edenAudio}/${name}.mp3`]),
    ),
  },
  {
    id: "1",
    index: "01",
    title: "Guilt Trip",
    artist: "Kanye West",
    genre: "CLASSICS",
    duration: "4:03",
    imageSrc: "/assets/images/guilt-trip.jpg",
  },
  {
    id: "2",
    index: "02",
    title: "Rockstar Made",
    artist: "Playboi Carti",
    genre: "RAP",
    duration: "3:07",
    imageSrc: "/assets/images/rockstar-made.jpg",
  },
  {
    id: "3",
    index: "03",
    title: "Relevant",
    artist: "Lil Uzi Vert",
    genre: "TRAP",
    duration: "2:02",
    imageSrc: "/assets/images/relevant.jpg",
  },
  {
    id: "4",
    index: "04",
    title: "RATHER LIE",
    artist: "Playboi Carti",
    genre: "RAP",
    duration: "3:21",
    imageSrc: "/assets/images/rather-lie.jpg",
  },
  {
    id: "5",
    index: "05",
    title: "Flashing Lights",
    artist: "Kanye West",
    genre: "CLASSICS",
    duration: "3:57",
    imageSrc: "/assets/images/flashing-lights.jpg",
  },
  {
    id: "6",
    index: "06",
    title: "You Broke My Heart",
    artist: "Drake",
    genre: "HIP-HOP",
    duration: "2:56",
    imageSrc: "/assets/images/you-broke-my-heart.jpg",
  },
  {
    id: "r1",
    index: "01",
    title: "Houdini",
    artist: "Eminem",
    genre: "RAP",
    duration: "3:47",
    imageSrc: "/assets/images/houdini.jpg",
  },
  {
    id: "r2",
    index: "02",
    title: "A Milli",
    artist: "Lil Wayne",
    genre: "CLASSICS",
    duration: "3:41",
    imageSrc: "/assets/images/a-milli.jpg",
  },
  {
    id: "r3",
    index: "03",
    title: "FE!N",
    artist: "Travis Scott ft. Playboi Carti",
    genre: "TRAP",
    duration: "3:11",
    imageSrc: "/assets/images/fein.jpg",
  },
  {
    id: "r4",
    index: "04",
    title: "Not Like Us",
    artist: "Kendrick Lamar",
    genre: "HIP-HOP",
    duration: "4:34",
    imageSrc: "/assets/images/not-like-us.jpg",
  },
  {
    id: "r5",
    index: "05",
    title: "Like That",
    artist: "Future & Metro Boomin",
    genre: "TRAP",
    duration: "4:27",
    imageSrc: "/assets/images/like-that.jpg",
  },
  {
    id: "r6",
    index: "06",
    title: "fukumean",
    artist: "Gunna",
    genre: "TRAP",
    duration: "2:05",
    imageSrc: "/assets/images/fukumean.jpg",
  },
];

const selections = [
  [
    "p1",
    "Roadtrip Mix",
    "Favorite highway anthems and rap classics.",
    ["1", "2", "3", "4", "5", "6"],
  ],
  ["p2", "Redesign Demo", "A short selection to discover YZY.", ["1", "2"]],
  ["p3", "Late Night Hip-Hop", "Late-night favorites.", ["6", "r4", "r5", "5"]],
  [
    "p4",
    "Workout Energy",
    "Rap and trap for your next workout.",
    ["2", "r3", "r5", "r6"],
  ],
  ["p5", "Chill Focus", "Stay focused with this selection.", ["3", "1", "5"]],
  ["p6", "Summer Vibe", "Your summer soundtrack.", ["5", "r1", "r2", "4"]],
];

export const curatedPlaylists = selections.map(
  ([id, title, description, trackIds]) => ({
    id,
    title,
    description,
    trackIds,
    imageSrc: tracks.find((track) => track.id === trackIds[0]).imageSrc,
  }),
);

export function requireTrack(trackId) {
  const track = tracks.find((item) => item.id === trackId);
  if (!track) throw new ApiError(404, "Track not found.");
  return track;
}

export function availableTrackIds(trackIds) {
  return trackIds.filter((id) => tracks.some((track) => track.id === id));
}
