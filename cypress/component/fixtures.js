export const user = {
  id: "test-listener",
  name: "Ada Listener",
  email: "ada@example.com",
};

export const track = {
  id: "test-track",
  index: "01",
  title: "Night Drive",
  artist: "YZY",
  genre: "HIP-HOP",
  duration: "0:24",
  durationSeconds: 24,
  imageSrc: "/assets/images/playlist-placeholder.svg",
  audioSrc: "/assets/audio/night-drive/drums.wav",
  stems: {
    bass: "/assets/audio/night-drive/bass.wav",
    drums: "/assets/audio/night-drive/drums.wav",
  },
};

export const playlist = {
  id: "road-trip",
  title: "Road Trip",
  description: "Songs for the road",
  songCount: 1,
  trackIds: [track.id],
  imageSrc: track.imageSrc,
  editable: true,
};
