import { MemoryRouter, Route, Routes } from "react-router";
import HomePage from "../../src/pages/HomePage/HomePage";
import LibraryPage from "../../src/pages/LibraryPage/LibraryPage";
import NotFoundPage from "../../src/pages/NotFoundPage/NotFoundPage";
import PlaylistPage from "../../src/pages/PlaylistPage/PlaylistPage";
import SearchPage from "../../src/pages/SearchPage/SearchPage";
import { playlist, track } from "./fixtures";

function mountPlaylist(props = {}, id = playlist.id) {
  return cy.mount(
    <MemoryRouter initialEntries={[`/playlist/${id}`]}>
      <Routes>
        <Route
          path="/playlist/:playlistId"
          element={
            <PlaylistPage playlists={[playlist]} tracks={[track]} {...props} />
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("HomePage", () => {
  it("plays the featured track with its queue and opens the Stem Player", () => {
    const play = cy.stub().as("play");
    const open = cy.stub().as("open");
    cy.mount(
      <MemoryRouter>
        <HomePage tracks={[track]} onPlayTrack={play} onOpenStemPlayer={open} />
      </MemoryRouter>,
    );
    cy.contains("h1", track.title).should("be.visible");
    cy.get('[aria-label="Play Night Drive"]').click();
    cy.get("@play").should("have.been.calledOnceWithExactly", track, [track]);
    cy.contains("button", /^Stem Player$/).click();
    cy.get("@open").should("have.been.calledOnceWithExactly", track, [track]);
  });

  it("filters catalog previews by genre and switches to list view", () => {
    const rap = {
      ...track,
      id: "rap",
      title: "Rap Preview",
      genre: "RAP",
      stems: undefined,
      audioSrc: undefined,
    };
    const classic = {
      ...rap,
      id: "classic",
      title: "Classic Preview",
      genre: "CLASSICS",
    };
    cy.mount(
      <MemoryRouter>
        <HomePage tracks={[track, rap, classic]} />
      </MemoryRouter>,
    );
    cy.contains("h4", "Rap Preview").should("be.visible");
    cy.contains("h4", "Classic Preview").should("be.visible");
    cy.contains("button", /^Rap$/).click();
    cy.get('[aria-label="List view"]').click();
    cy.contains("article", "Rap Preview")
      .find("time")
      .should("have.text", rap.duration);
    cy.contains("h4", "Classic Preview").should("not.exist");
  });

  it("explains when the catalog is empty", () => {
    cy.mount(<HomePage />);
    cy.contains("h1", "No songs available").should("be.visible");
  });
});

describe("SearchPage", () => {
  it("uses a genre shortcut to update the query", () => {
    cy.intercept("GET", "/api/tracks", { tracks: [] });
    const search = cy.stub().as("search");
    cy.mount(<SearchPage onSearchChange={search} />);
    cy.contains("h2", "Browse All").should("be.visible");
    cy.contains("[role=button]", "Rap Anthems").click();
    cy.get("@search").should("have.been.calledOnceWithExactly", "Rap");
  });

  it("loads matching results, plays the result queue and clears the query", () => {
    cy.intercept(
      { method: "GET", pathname: "/api/tracks", query: { q: "Night" } },
      {
        tracks: [track],
      },
    ).as("results");
    const search = cy.stub().as("search");
    const play = cy.stub().as("play");
    cy.mount(
      <SearchPage
        searchQuery="Night"
        onSearchChange={search}
        onPlayTrack={play}
      />,
    );
    cy.wait("@results");
    cy.contains("h2", 'Results for "Night" (1)').should("be.visible");
    cy.get('[aria-label="Play Night Drive"]').click();
    cy.get("@play").should("have.been.calledOnceWithExactly", track, [track]);
    cy.get('[aria-label="Clear search"]').click();
    cy.get("@search").should("have.been.calledOnceWithExactly", "");
  });

  it("displays a no-results message after an empty response", () => {
    cy.intercept("GET", "/api/tracks?q=missing", { tracks: [] });
    cy.mount(<SearchPage searchQuery="missing" />);
    cy.contains('No results found for "missing"').should("be.visible");
  });
});

describe("LibraryPage", () => {
  it("lists playlists and builds playback from the liked tracks", () => {
    const create = cy.stub().as("create");
    const play = cy.stub().as("play");
    const unlike = cy.stub().as("unlike");
    cy.mount(
      <MemoryRouter>
        <LibraryPage
          isLoggedIn
          playlists={[playlist]}
          tracks={[track]}
          likedTrackIds={[track.id, "removed"]}
          onCreatePlaylist={create}
          onPlayTrack={play}
          onToggleLike={unlike}
        />
      </MemoryRouter>,
    );
    cy.contains("a", playlist.title).should(
      "have.attr",
      "href",
      "/playlist/road-trip",
    );
    cy.contains("button", "Create playlist").click();
    cy.get("@create").should("have.been.calledOnce");
    cy.contains("[role=tab]", "Liked Songs")
      .click()
      .should("have.attr", "aria-selected", "true");
    cy.contains("1 favorite songs").should("be.visible");
    cy.get('[aria-label="Play Liked Songs"]').click();
    cy.get("@play").should("have.been.calledOnceWithExactly", track, [track]);
    cy.get('[aria-label="Unlike Night Drive"]').click();
    cy.get("@unlike").should("have.been.calledOnceWithExactly", track);
  });

  it("shows a sign-in link and an empty favorites state for a guest", () => {
    cy.mount(
      <MemoryRouter>
        <LibraryPage />
      </MemoryRouter>,
    );
    cy.contains("a", "Log in").should("have.attr", "href", "/auth");
    cy.get('[aria-label="Play Liked Songs"]').should("be.disabled");
    cy.contains("[role=tab]", "Liked Songs").click();
    cy.contains("No liked songs yet").should("be.visible");
  });
});

describe("PlaylistPage", () => {
  it("shows tracks and starts the playlist queue", () => {
    const play = cy.stub().as("play");
    mountPlaylist({ onPlayTrack: play });
    cy.contains("h1", playlist.title).should("be.visible");
    cy.contains("h4", track.title).should("be.visible");
    cy.contains("button", "Play All").click();
    cy.get("@play").should("have.been.calledOnceWithExactly", track, [track]);
  });

  it("validates edits, trims fields and closes the editor after saving", () => {
    const save = cy.stub().resolves().as("save");
    mountPlaylist({ onUpdatePlaylist: save });
    cy.contains("button", "Rename playlist").click();
    cy.get("#playlist-name").clear().type("   ");
    cy.contains("button", "Save changes").click();
    cy.get("[role=alert]").should("have.text", "Enter a playlist name.");
    cy.get("@save").should("not.have.been.called");
    cy.get("#playlist-name").clear().type(" New title ");
    cy.get("#playlist-description").clear().type(" Updated notes ");
    cy.contains("button", "Save changes").click();
    cy.get("@save").should("have.been.calledOnceWithExactly", playlist.id, {
      title: "New title",
      description: "Updated notes",
    });
    cy.get("#playlist-name").should("not.exist");
  });

  it("asks for delete confirmation and surfaces a failed request", () => {
    const remove = cy
      .stub()
      .rejects(new Error("Cannot delete playlist."))
      .as("remove");
    mountPlaylist({ onDeletePlaylist: remove });
    cy.contains("button", "Delete playlist").click();
    cy.contains("button", "Cancel").click();
    cy.get("@remove").should("not.have.been.called");
    cy.contains("button", "Delete playlist").click();
    cy.contains("button", "Delete permanently").click();
    cy.get("@remove").should("have.been.calledOnceWithExactly", playlist.id);
    cy.get("[role=alert]").should("have.text", "Cannot delete playlist.");
  });

  it("shows the playlist-specific 404 when the ID is absent", () => {
    mountPlaylist({}, "missing");
    cy.contains("h1", "Playlist not found").should("be.visible");
    cy.contains("a", "Back to library").should("have.attr", "href", "/library");
  });
});

describe("NotFoundPage", () => {
  it("links back home and offers search on an unknown page", () => {
    cy.mount(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    );
    cy.get('[aria-label="Error 404"]').should("be.visible");
    cy.contains("h1", "Page not found").should("be.visible");
    cy.contains("a", "Back to home").should("have.attr", "href", "/");
    cy.contains("a", "Find your next track").should(
      "have.attr",
      "href",
      "/search",
    );
  });
});
