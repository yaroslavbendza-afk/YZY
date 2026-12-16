import { useState } from "react";
import { MemoryRouter } from "react-router";
import Footer from "../../src/components/layout/Footer/Footer";
import Header from "../../src/components/layout/Header/Header";
import Sidebar from "../../src/components/layout/Sidebar/Sidebar";
import { playlist, track, user } from "./fixtures";

function HeaderSearch({ onSearch }) {
  const [query, setQuery] = useState("");
  return (
    <Header
      searchQuery={query}
      onSearchChange={(text) => {
        setQuery(text);
        onSearch(text);
      }}
    />
  );
}

function VolumeControl({ onVolumeChange }) {
  const [volume, setVolume] = useState(0.65);
  return (
    <Footer
      currentTrack={track}
      volume={volume}
      onVolumeChange={(value) => {
        setVolume(value);
        onVolumeChange(value);
      }}
    />
  );
}

describe("Header", () => {
  it("updates the search value and offers guest authentication links", () => {
    const search = cy.stub().as("search");
    cy.mount(
      <MemoryRouter>
        <HeaderSearch onSearch={search} />
      </MemoryRouter>,
    );
    cy.get('[aria-label="Search tracks"]')
      .type("rap")
      .should("have.value", "rap");
    cy.get("@search").should("have.been.calledWithExactly", "rap");
    cy.contains("a", "Sign Up").should(
      "have.attr",
      "href",
      "/auth?mode=signup",
    );
    cy.contains("a", "Log In").should("have.attr", "href", "/auth");
  });

  it("shows the signed-in profile and calls logout", () => {
    const logout = cy.stub().as("logout");
    cy.mount(
      <MemoryRouter>
        <Header isLoggedIn userProfile={user} onLogout={logout} />
      </MemoryRouter>,
    );
    cy.get('[aria-label="Open profile"]').should(
      "have.attr",
      "href",
      "/profile",
    );
    cy.contains("a", user.name).should("be.visible");
    cy.contains("button", "Log Out").click();
    cy.get("@logout").should("have.been.calledOnce");
  });

  it("submits the existing query without redirecting on focus", () => {
    const search = cy.stub().as("search");
    cy.mount(
      <MemoryRouter initialEntries={["/search?q=hip-hop"]}>
        <Header searchQuery="hip-hop" onSearchChange={search} />
      </MemoryRouter>,
    );
    cy.get('[aria-label="Search tracks"]').focus();
    cy.get("@search").should("not.have.been.called");
    cy.get('form[role="search"]').then(([form]) => form.requestSubmit());
    cy.get("@search").should("have.been.calledOnceWithExactly", "hip-hop");
  });
});

describe("Sidebar", () => {
  it("shows playlists, highlights the library route and dispatches create", () => {
    const create = cy.stub().as("create");
    cy.mount(
      <MemoryRouter initialEntries={["/library"]}>
        <Sidebar playlists={[playlist]} onCreatePlaylist={create} />
      </MemoryRouter>,
    );
    cy.get("nav a[aria-current=page]").should("contain.text", "Library");
    cy.contains("a", playlist.title).should(
      "have.attr",
      "href",
      "/playlist/road-trip",
    );
    cy.get('[aria-label="Create playlist"]').click();
    cy.get("@create").should("have.been.calledOnce");
  });

  it("disables creation and displays the playlist request error", () => {
    const retry = cy.stub().as("retry");
    cy.mount(
      <MemoryRouter>
        <Sidebar
          isPending
          error={new Error("Library unavailable")}
          onRetry={retry}
        />
      </MemoryRouter>,
    );
    cy.get('[aria-label="Create playlist"]').should("be.disabled");
    cy.get("[role=alert]").should("contain.text", "Library unavailable");
    cy.contains("button", "Try again").click();
    cy.get("@retry").should("have.been.calledOnce");
  });
});

describe("Footer", () => {
  it("shows the idle state and disables seeking without a current track", () => {
    cy.mount(<Footer />);
    cy.contains("Nothing playing").should("be.visible");
    cy.get('[aria-label="Play"]').should("be.visible");
    cy.get('[aria-label="Track progress"]').should("be.disabled");
  });

  it("renders playback state and forwards transport and like actions", () => {
    const pause = cy.stub().as("pause");
    const next = cy.stub().as("next");
    const like = cy.stub().as("like");
    const soundbar = cy.stub().as("soundbar");
    cy.mount(
      <Footer
        currentTrack={track}
        isPlaying
        progress={6}
        isLiked
        isShuffle
        onTogglePlay={pause}
        onNextTrack={next}
        onToggleLike={like}
        onToggleSoundbar={soundbar}
      />,
    );
    cy.get('[aria-label="Track progress"]').should(
      "have.attr",
      "aria-valuetext",
      "0:06 of 0:24",
    );
    cy.get('[aria-label="Shuffle"]').should(
      "have.attr",
      "aria-pressed",
      "true",
    );
    cy.get('[aria-label="Pause"]').click();
    cy.get('[aria-label="Next"]').click();
    cy.get('[aria-label="Unlike Night Drive"]').click();
    cy.get('[aria-label="Soundbar stem mixer"]').click();
    cy.get("@pause").should("have.been.calledOnce");
    cy.get("@next").should("have.been.calledOnce");
    cy.get("@like").should("have.been.calledOnce");
    cy.get("@soundbar").should("have.been.calledOnce");
  });

  it("restores the previous volume after muting", () => {
    const volume = cy.stub().as("volume");
    cy.mount(<VolumeControl onVolumeChange={volume} />);
    cy.get('[aria-label="Mute"]').click();
    cy.get('[aria-label="Volume"]').should("have.attr", "aria-valuetext", "0%");
    cy.get('[aria-label="Unmute"]').click();
    cy.get('[aria-label="Volume"]').should(
      "have.attr",
      "aria-valuetext",
      "65%",
    );
    cy.get("@volume").should("have.been.calledWithExactly", 0);
    cy.get("@volume").should("have.been.calledWithExactly", 0.65);
  });

  it("seeks and changes volume with keyboard-accessible sliders", () => {
    const seek = cy.stub().as("seek");
    const volume = cy.stub().as("volume");
    cy.mount(
      <Footer
        currentTrack={track}
        progress={6}
        volume={0.5}
        onProgressChange={seek}
        onVolumeChange={volume}
      />,
    );
    cy.get('[aria-label="Track progress"]').focus();
    cy.press(Cypress.Keyboard.Keys.RIGHT);
    cy.get("@seek").should("have.been.calledOnceWithExactly", 6.1);
    cy.get('[aria-label="Volume"]').focus();
    cy.press(Cypress.Keyboard.Keys.LEFT);
    cy.get("@volume").should("have.been.calledOnceWithExactly", 0.49);
  });
});
