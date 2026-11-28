import { useState } from "react";
import {
  Route,
  Routes,
  useLocation,
  useMatch,
  useNavigate,
  useSearchParams,
} from "react-router";
import Header from "../components/layout/Header/Header";
import Sidebar from "../components/layout/Sidebar/Sidebar";
import Footer from "../components/layout/Footer/Footer";
import SoundbarDrawer from "../components/soundbar/SoundbarDrawer/SoundbarDrawer";
import PlaylistPicker from "../components/playlist/PlaylistPicker/PlaylistPicker";
import RequestState from "../components/ui/RequestState/RequestState";
import HomePage from "../pages/HomePage/HomePage";
import SearchPage from "../pages/SearchPage/SearchPage";
import PlaylistPage from "../pages/PlaylistPage/PlaylistPage";
import LibraryPage from "../pages/LibraryPage/LibraryPage";
import AuthPage from "../pages/AuthPage/AuthPage";
import NotFoundPage from "../pages/NotFoundPage/NotFoundPage";
import ProfilePage from "../pages/ProfilePage/ProfilePage";
import StemStudio from "../pages/StemStudio/StemStudio";
import ProtectedRoute from "../components/auth/ProtectedRoute/ProtectedRoute";
import useAuth from "../hooks/useAuth";
import useTracks from "../hooks/useTracks";
import usePlaylists from "../hooks/usePlaylists";
import useLikes from "../hooks/useLikes";
import usePlayer from "../hooks/usePlayer";
import styles from "./App.module.css";

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const isSearchPage = Boolean(useMatch("/search"));
  const [searchParams] = useSearchParams();
  const searchQuery = isSearchPage ? searchParams.get("q") || "" : "";
  const auth = useAuth();
  const catalog = useTracks();
  const library = usePlaylists(auth.user?.id);
  const likes = useLikes(auth.user?.id);
  const player = usePlayer(catalog.tracks, auth.user?.id);
  const [isSoundbarOpen, setIsSoundbarOpen] = useState(false);
  const [trackToAdd, setTrackToAdd] = useState(null);
  const [notice, setNotice] = useState(null);
  const ownPlaylists = auth.user
    ? library.playlists.filter((playlist) => playlist.editable)
    : [];

  const requireLogin = () => {
    if (auth.user) return true;
    navigate("/auth", { state: { from: location } });
    return false;
  };

  const runAction = async (action) => {
    setNotice(null);
    try {
      return await action();
    } catch (error) {
      if (error.name === "AbortError") return null;
      setNotice({ message: error.message, isError: true });
      return null;
    }
  };

  const handleCreatePlaylist = async () => {
    if (!requireLogin()) return;
    const playlist = await runAction(() => library.createPlaylist());
    if (playlist) navigate(`/playlist/${playlist.id}`);
  };

  const handleSearchChange = (query) => {
    const params = new URLSearchParams(isSearchPage ? searchParams : undefined);
    if (query) params.set("q", query);
    else params.delete("q");
    navigate(
      { pathname: "/search", search: params.toString() },
      { replace: isSearchPage },
    );
  };

  const handleLogout = () =>
    runAction(async () => {
      await auth.logout();
      setTrackToAdd(null);
    });

  const handleToggleLike = (track) => {
    if (requireLogin()) runAction(() => likes.toggleLike(track.id));
  };

  const handleAddToPlaylist = (track) => {
    if (requireLogin()) setTrackToAdd(track);
  };

  async function handleDeletePlaylist(id) {
    await library.deletePlaylist(id);
    navigate("/library", { replace: true });
  }

  async function handleAddTrack(playlistId) {
    await library.addTrack(playlistId, trackToAdd.id);
    setNotice({ message: `Added “${trackToAdd.title}” to playlist.` });
    setTrackToAdd(null);
  }

  async function handleCreateWithTrack() {
    const playlist = await library.createPlaylist(undefined, trackToAdd.id);
    setTrackToAdd(null);
    navigate(`/playlist/${playlist.id}`);
  }

  const handleLogin = () => {
    setNotice(null);
    const from = location.state?.from;
    let destination = "/";
    if (
      from?.pathname?.startsWith("/") &&
      !from.pathname.startsWith("//") &&
      from.pathname !== "/auth"
    ) {
      destination = {
        pathname: from.pathname,
        search: from.search,
        hash: from.hash,
      };
    }
    navigate(destination, { replace: true });
  };

  function openStemPlayer(track, queue = [track]) {
    if (player.currentTrack?.id !== track.id || !player.isPlaying) {
      player.playTrack(track, queue);
    }
    setIsSoundbarOpen(true);
  }

  const trackProps = {
    tracks: catalog.tracks,
    currentTrack: player.currentTrack,
    queueTrackIds: player.queueTrackIds,
    isPlaying: player.isPlaying,
    onPlayTrack: player.playTrack,
    onTogglePlay: player.togglePlay,
    likedTrackIds: likes.likedTrackIds,
    onToggleLike: handleToggleLike,
    onAddToPlaylist: handleAddToPlaylist,
    isPending: likes.isPending || library.isPending || auth.isLoading,
  };

  const catalogState = {
    isLoading: catalog.isLoading,
    error: catalog.error,
    onRetry: catalog.refetch,
  };

  return (
    <div className={styles.appContainer}>
      <Header
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        isLoggedIn={Boolean(auth.user)}
        userProfile={auth.user}
        onLogout={handleLogout}
      />
      <div className={styles.mainLayout}>
        <Sidebar
          playlists={ownPlaylists}
          onCreatePlaylist={handleCreatePlaylist}
          isPending={library.isPending || auth.isLoading}
          isLoading={library.isLoading}
          error={library.error}
          onRetry={library.refetch}
        />
        <div className={styles.contentArea}>
          {notice && (
            <div
              className={styles.notice}
              role={notice.isError ? "alert" : "status"}
            >
              <span>{notice.message}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss notification"
              >
                ×
              </button>
            </div>
          )}
          {auth.user && likes.error && (
            <RequestState error={likes.error} onRetry={likes.refetch} />
          )}
          <Routes>
            <Route
              path="/"
              element={
                <HomePage
                  {...trackProps}
                  {...catalogState}
                  onOpenStemPlayer={openStemPlayer}
                />
              }
            />
            <Route
              path="/search"
              element={
                <SearchPage
                  {...trackProps}
                  searchQuery={searchQuery}
                  onSearchChange={handleSearchChange}
                />
              }
            />
            <Route
              path="/library"
              element={
                <LibraryPage
                  {...trackProps}
                  {...catalogState}
                  playlists={library.playlists}
                  isLoading={
                    catalog.isLoading ||
                    library.isLoading ||
                    auth.isLoading ||
                    likes.isLoading
                  }
                  error={catalog.error || library.error}
                  onRetry={() => {
                    catalog.refetch();
                    library.refetch();
                  }}
                  isLoggedIn={Boolean(auth.user)}
                  onCreatePlaylist={handleCreatePlaylist}
                />
              }
            />
            <Route
              path="/playlist/:playlistId"
              element={
                <PlaylistPage
                  {...trackProps}
                  playlists={library.playlists}
                  isLoading={
                    catalog.isLoading || library.isLoading || auth.isLoading
                  }
                  error={catalog.error || library.error}
                  onRetry={() => {
                    catalog.refetch();
                    library.refetch();
                  }}
                  onUpdatePlaylist={library.updatePlaylist}
                  onDeletePlaylist={handleDeletePlaylist}
                  onRemoveTrack={library.removeTrack}
                />
              }
            />
            <Route
              element={
                <ProtectedRoute
                  isLoggedIn={Boolean(auth.user)}
                  isLoading={auth.isLoading}
                />
              }
            >
              <Route
                path="/profile"
                element={
                  <ProfilePage
                    userProfile={auth.user}
                    onLogout={handleLogout}
                  />
                }
              />
              <Route
                path="/stems"
                element={
                  <StemStudio key={auth.user?.id} onPlay={openStemPlayer} />
                }
              />
            </Route>
            <Route path="/auth" element={<AuthPage onLogin={handleLogin} />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </div>
      </div>
      <Footer
        currentTrack={player.currentTrack}
        isPlaying={player.isPlaying}
        audioStatus={player.audioStatus}
        audioMode={player.audioMode}
        onTogglePlay={player.togglePlay}
        onPrevTrack={player.previousTrack}
        onNextTrack={player.nextTrack}
        progress={player.progress}
        onProgressChange={player.setProgress}
        volume={player.volume}
        onVolumeChange={player.setVolume}
        isShuffle={player.isShuffle}
        onToggleShuffle={player.toggleShuffle}
        isRepeat={player.isRepeat}
        onToggleRepeat={player.toggleRepeat}
        isLiked={likes.likedTrackIds.includes(player.currentTrack?.id)}
        onToggleLike={() =>
          player.currentTrack && handleToggleLike(player.currentTrack)
        }
        isPending={likes.isPending || auth.isLoading}
        onToggleSoundbar={() => setIsSoundbarOpen((prev) => !prev)}
        isSoundbarOpen={isSoundbarOpen}
      />
      <SoundbarDrawer
        isOpen={isSoundbarOpen}
        onClose={() => setIsSoundbarOpen(false)}
        currentTrack={player.currentTrack}
        isPlaying={player.isPlaying}
        audioStatus={player.audioStatus}
        audioMode={player.audioMode}
        waveforms={player.waveforms}
        progress={player.progress}
        onProgressChange={player.setProgress}
        onTogglePlay={player.togglePlay}
        onAudioModeChange={player.setAudioMode}
        mix={player.stemMix}
        onStemLevel={player.setStemLevel}
        onStemMute={player.toggleStemMute}
        onStemSolo={player.toggleStemSolo}
        onResetMix={player.resetMix}
        speed={player.speed}
        onSpeedChange={player.setSpeed}
      />
      {trackToAdd && auth.user && (
        <PlaylistPicker
          key={trackToAdd.id}
          track={trackToAdd}
          playlists={ownPlaylists}
          isLoading={library.isLoading}
          isPending={library.isPending}
          error={library.error}
          onRetry={library.refetch}
          onClose={() => setTrackToAdd(null)}
          onAdd={handleAddTrack}
          onCreate={handleCreateWithTrack}
        />
      )}
    </div>
  );
}
