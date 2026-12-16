import PlaylistCard from "../PlaylistCard/PlaylistCard";
import styles from "./PlaylistList.module.css";

export default function PlaylistList({ playlists = [] }) {
  return (
    <ul className={styles.list}>
      {playlists.map((playlist) => (
        <li key={playlist.id}>
          <PlaylistCard
            id={playlist.id}
            title={playlist.title}
            songCount={playlist.songCount}
          />
        </li>
      ))}
    </ul>
  );
}
