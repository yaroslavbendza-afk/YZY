import { useEffect, useRef } from "react";
import { defaultMix } from "../../../audio/stemMixer.js";
import {
  formatTime,
  getDuration,
  isPlayableTrack,
} from "../../../hooks/playerState.js";
import styles from "./SoundbarDrawer.module.css";

const channelNames = {
  vocals: "Vocals",
  bass: "Bass",
  drums: "Drums",
  other: "Other",
  melody: "Melody",
};

const icons = {
  reset: "M4 8a5 5 0 1 1 0 3m0-7v4h4",
  close: "m5 5 8 8m0-8-8 8",
  play: "m7 4 7 5-7 5z",
  pause: "M7 4v10m4-10v10",
};

function Icon({ name }) {
  return (
    <svg
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={icons[name]} />
    </svg>
  );
}

function SignalPreview({
  track,
  status,
  isPlaying,
  isActive,
  progress,
  onProgressChange,
  onTogglePlay,
  peaks,
}) {
  const duration = getDuration(track);
  const position = duration ? progress / duration : 0;

  return (
    <section
      className={styles.preview}
      aria-label="Signal preview"
      data-active={isActive}
    >
      <div className={styles.previewHeader}>
        {track.imageSrc && (
          <img className={styles.artwork} src={track.imageSrc} alt="" />
        )}
        <div className={styles.trackInfo}>
          <h3>{track.title}</h3>
          <p className={styles.status} aria-live="polite">
            {status}
          </p>
        </div>
        <button
          type="button"
          className={styles.transport}
          onClick={onTogglePlay}
          aria-label={
            isPlaying ? "Pause in Stem Player" : "Play in Stem Player"
          }
        >
          <Icon name={isPlaying ? "pause" : "play"} />
        </button>
      </div>
      <div
        className={styles.signal}
        style={{ "--position": `${position * 100}%` }}
      >
        <div className={styles.waveform} aria-hidden="true">
          {peaks?.map((peak, index) => (
            <span
              key={index}
              style={{ "--peak": peak }}
              data-played={index / peaks.length < position}
            />
          ))}
        </div>
        {peaks && position > 0 && (
          <span className={styles.playhead} aria-hidden="true" />
        )}
        <input
          type="range"
          min="0"
          max={duration}
          step="any"
          value={progress}
          aria-label="Stem Player position"
          aria-valuetext={`${formatTime(progress)} / ${formatTime(duration)}`}
          onChange={(event) => onProgressChange(Number(event.target.value))}
        />
      </div>
      <div className={styles.timing} aria-hidden="true">
        <span>{formatTime(progress)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </section>
  );
}

function Slider({
  id,
  label,
  min = 0,
  max = 100,
  value,
  text,
  quiet,
  onChange,
  children,
}) {
  return (
    <div
      className={styles.control}
      data-quiet={quiet}
      role="group"
      aria-label={label}
    >
      <div className={styles.controlHeader}>
        <label htmlFor={id}>{label}</label>
        {children}
        <span className={styles.value}>{text}</span>
      </div>
      <input
        id={id}
        className={styles.slider}
        type="range"
        min={min}
        max={max}
        value={value}
        aria-label={label === "Speed" ? label : `${label} level`}
        aria-valuetext={text}
        style={{ "--fill": `${((value - min) / (max - min)) * 100}%` }}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

export default function SoundbarDrawer({
  isOpen = false,
  onClose,
  currentTrack = null,
  isPlaying = false,
  audioStatus = "idle",
  audioMode = "stems",
  waveforms = {},
  progress = 0,
  onProgressChange,
  onTogglePlay,
  onAudioModeChange,
  mix = defaultMix,
  onStemLevel,
  onStemMute,
  onStemSolo,
  onResetMix,
  speed = 1,
  onSpeedChange,
}) {
  const drawer = useRef(null);
  useEffect(() => {
    const dialog = drawer.current;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  const canPreview = isPlayableTrack(currentTrack);
  const names = Object.keys(channelNames).filter(
    (name) => currentTrack?.stems?.[name],
  );
  const hasStems = names.length > 0;
  const peaks =
    audioMode === "original"
      ? waveforms.original
      : (waveforms[mix.solo] ?? waveforms.original ?? waveforms[names[0]]);
  const status = {
    loading: audioMode === "original" ? "Loading audio…" : "Loading stems…",
    error: "Audio unavailable. Press Play to retry.",
    playing: audioMode === "original" ? "Playing original" : "Playing stems",
    idle: isPlaying ? "Starting playback…" : "Paused",
  };

  function closeOnBackdrop(event) {
    if (event.target !== event.currentTarget) return;
    const { left, right, top, bottom } =
      event.currentTarget.getBoundingClientRect();
    const { clientX, clientY } = event;
    if (clientX < left || clientX > right || clientY < top || clientY > bottom)
      onClose();
  }

  return (
    <dialog
      ref={drawer}
      className={styles.drawer}
      aria-labelledby="soundbar-title"
      onClose={onClose}
      onClick={closeOnBackdrop}
    >
      <header className={styles.header}>
        <h2 id="soundbar-title">Soundbar</h2>
        {canPreview && (
          <button
            type="button"
            className={styles.reset}
            aria-label="Reset mix"
            onClick={() => {
              onResetMix();
              onSpeedChange(1);
            }}
          >
            <Icon name="reset" />
            Reset
          </button>
        )}
        <button
          type="button"
          className={styles.close}
          onClick={onClose}
          aria-label="Close Soundbar"
        >
          <Icon name="close" />
        </button>
      </header>

      <div className={styles.content}>
        {canPreview ? (
          <SignalPreview
            track={currentTrack}
            status={status[audioStatus]}
            isActive={audioStatus === "playing"}
            isPlaying={isPlaying}
            progress={progress}
            onProgressChange={onProgressChange}
            onTogglePlay={onTogglePlay}
            peaks={peaks}
          />
        ) : (
          <p className={styles.empty}>No track playing</p>
        )}
        {hasStems && currentTrack.audioSrc && (
          <div className={styles.mode} role="group" aria-label="Audio source">
            <button
              type="button"
              aria-pressed={audioMode === "original"}
              onClick={() => onAudioModeChange("original")}
            >
              Original
            </button>
            <button
              type="button"
              aria-pressed={audioMode === "stems"}
              onClick={() => onAudioModeChange("stems")}
            >
              Stems
            </button>
          </div>
        )}
        {hasStems && (
          <section className={styles.channels} aria-label="Stems">
            {names.map((name) => (
              <Slider
                key={name}
                id={`stem-${name}`}
                label={channelNames[name]}
                value={mix.levels[name]}
                text={`${mix.levels[name]}%`}
                quiet={mix.solo ? mix.solo !== name : Boolean(mix.muted[name])}
                onChange={(level) => onStemLevel(name, level)}
              >
                <div className={styles.channelActions}>
                  <button
                    type="button"
                    aria-label={`Mute ${name}`}
                    aria-pressed={Boolean(mix.muted[name])}
                    onClick={() => onStemMute(name)}
                  >
                    Mute
                  </button>
                  <button
                    type="button"
                    aria-label={`Solo ${name}`}
                    aria-pressed={mix.solo === name}
                    onClick={() => onStemSolo(name)}
                  >
                    Solo
                  </button>
                </div>
              </Slider>
            ))}
          </section>
        )}
        {canPreview && (
          <Slider
            id="playback-speed"
            label="Speed"
            min={50}
            max={200}
            value={Math.round(speed * 100)}
            text={`${speed.toFixed(2)}×`}
            onChange={(value) => onSpeedChange(value / 100)}
          />
        )}
      </div>
    </dialog>
  );
}
