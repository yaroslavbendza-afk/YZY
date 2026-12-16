CREATE TABLE IF NOT EXISTS accounts (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expiration_idx ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS tracks (
  id text PRIMARY KEY,
  position integer NOT NULL,
  track_index text NOT NULL,
  title text NOT NULL,
  artist text NOT NULL,
  genre text NOT NULL,
  duration text NOT NULL,
  image_src text NOT NULL,
  audio_src text,
  duration_seconds double precision,
  stems json
);

CREATE TABLE IF NOT EXISTS playlists (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  sequence bigint GENERATED ALWAYS AS IDENTITY
);

CREATE INDEX IF NOT EXISTS playlists_owner_idx ON playlists(owner_id, sequence);

CREATE TABLE IF NOT EXISTS playlist_tracks (
  playlist_id text REFERENCES playlists(id) ON DELETE CASCADE,
  track_id text REFERENCES tracks(id),
  position integer NOT NULL CHECK (position > 0),
  PRIMARY KEY (playlist_id, track_id),
  UNIQUE (playlist_id, position)
);

CREATE TABLE IF NOT EXISTS likes (
  user_id text REFERENCES accounts(id) ON DELETE CASCADE,
  track_id text REFERENCES tracks(id),
  sequence bigint GENERATED ALWAYS AS IDENTITY,
  PRIMARY KEY (user_id, track_id)
);

CREATE TABLE IF NOT EXISTS data_imports (
  name text PRIMARY KEY
);
