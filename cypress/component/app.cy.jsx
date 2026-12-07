import { MemoryRouter } from "react-router";
import App from "../../src/app/App";
import { AuthProvider } from "../../src/context/AuthProvider";
import { playlist, track, user } from "./fixtures";

function mountApp(route) {
  cy.mount(
    <MemoryRouter initialEntries={[route]} useTransitions={false}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  cy.intercept({ method: "GET", pathname: "/api/tracks" }, { tracks: [track] });
  cy.intercept("GET", "/api/likes", { likedTrackIds: [] });
});

describe("App", () => {
  it("returns guests to their requested private page after demo login", () => {
    cy.intercept("GET", "/api/auth/me", {
      statusCode: 401,
      body: { message: "Log in to continue." },
    });
    cy.intercept("GET", "/api/playlists", { playlists: [] });
    cy.intercept("POST", "/api/auth/demo", { user }).as("login");
    mountApp("/profile");
    cy.contains("h1", "Log in to keep listening").should("be.visible");
    cy.contains("button", "Continue as demo listener").click();
    cy.wait("@login");
    cy.contains("h1", "Profile").should("be.visible");
    cy.contains("dd", user.email).should("be.visible");
  });

  it("navigates to a new playlist created from the sidebar", () => {
    let saved = false;
    cy.intercept("GET", "/api/auth/me", { user });
    cy.intercept("GET", "/api/playlists", (request) => {
      request.reply({ playlists: saved ? [playlist] : [] });
    });
    cy.intercept("POST", "/api/playlists", (request) => {
      saved = true;
      request.reply(201, { playlist });
    }).as("create");
    mountApp("/");
    cy.contains("h1", track.title).should("be.visible");
    cy.get('[aria-label="Create playlist"]').click();
    cy.wait("@create");
    cy.contains("h1", playlist.title).should("be.visible");
    cy.contains("aside a", playlist.title).should(
      "have.attr",
      "href",
      "/playlist/road-trip",
    );
  });

  it("saves a track to an existing playlist and dismisses the confirmation", () => {
    const emptyPlaylist = { ...playlist, trackIds: [], songCount: 0 };
    let currentPlaylist = emptyPlaylist;
    cy.intercept("GET", "/api/auth/me", { user });
    cy.intercept("GET", "/api/playlists", (request) => {
      request.reply({ playlists: [currentPlaylist] });
    });
    cy.intercept("POST", "/api/playlists/road-trip/tracks", (request) => {
      currentPlaylist = playlist;
      request.reply(200, { playlist });
    }).as("add");
    mountApp("/");
    cy.get('[aria-label="Add Night Drive to playlist"]').click();
    cy.get("dialog[open]").contains("button", playlist.title).click();
    cy.wait("@add")
      .its("request.body")
      .should("deep.equal", { trackId: track.id });
    cy.get("dialog[open]").should("not.exist");
    cy.get("[role=status]").should("contain.text", "to playlist.");
    cy.get('[aria-label="Dismiss notification"]').click();
    cy.get("[role=status]").should("not.exist");
  });

  it("surfaces a playlist creation failure on the current page", () => {
    cy.intercept("GET", "/api/auth/me", { user });
    cy.intercept("GET", "/api/playlists", { playlists: [] });
    cy.intercept("POST", "/api/playlists", {
      statusCode: 503,
      body: { message: "Library temporarily unavailable." },
    });
    mountApp("/");
    cy.get('[aria-label="Create playlist"]').click();
    cy.get("[role=alert]").should(
      "contain.text",
      "Library temporarily unavailable.",
    );
    cy.contains("h1", track.title).should("be.visible");
  });

  it("opens and closes the soundbar and delegates search to the search page", () => {
    cy.intercept("GET", "/api/auth/me", { user });
    cy.intercept("GET", "/api/playlists", { playlists: [] });
    cy.intercept(
      { method: "GET", pathname: "/api/tracks", query: { q: "Night" } },
      {
        tracks: [track],
      },
    ).as("search");
    mountApp("/");
    cy.get('[aria-label="Soundbar stem mixer"]').click();
    cy.get("dialog[open]").should("contain.text", "No track playing");
    cy.get('[aria-label="Close Soundbar"]').click();
    cy.get("dialog[open]").should("not.exist");
    cy.get('[aria-label="Search tracks"]').focus();
    cy.contains("h1", "Search").should("be.visible");
    cy.get('[aria-label="Search music"]').type("Night");
    cy.wait("@search");
    cy.contains("h2", 'Results for "Night" (1)').should("be.visible");
  });

  it("asks guests to sign in before saving a favorite", () => {
    cy.intercept("GET", "/api/auth/me", { statusCode: 401 });
    cy.intercept("GET", "/api/playlists", { playlists: [] });
    cy.intercept("POST", "/api/likes", { likedTrackIds: [] }).as("like");
    mountApp("/");

    cy.get('[aria-label="Featured Song"]').within(() => {
      cy.get('[aria-label="Like Night Drive"]').click();
    });
    cy.contains("h1", "Log in to keep listening").should("be.visible");
    cy.get("@like.all").should("have.length", 0);
  });

  it("creates a playlist with the selected track in one request", () => {
    let playlists = [];
    cy.intercept("GET", "/api/auth/me", { user });
    cy.intercept("GET", "/api/playlists", (request) => {
      request.reply({ playlists });
    });
    cy.intercept("POST", "/api/playlists", (request) => {
      playlists = [playlist];
      request.reply(201, { playlist });
    }).as("createWithTrack");
    mountApp("/");

    cy.get('[aria-label="Add Night Drive to playlist"]').click();
    cy.get("dialog[open]").should(
      "contain.text",
      "Create a playlist to save this song.",
    );
    cy.contains("button", "Create playlist and add song").click();
    cy.wait("@createWithTrack")
      .its("request.body")
      .should("deep.equal", { trackId: track.id });
    cy.get("dialog[open]").should("not.exist");
    cy.contains("h1", playlist.title).should("be.visible");
    cy.get('[aria-label="Tracks in playlist"]').should(
      "contain.text",
      track.title,
    );
  });

  it("retries the favorites request and updates the favorite after saving", () => {
    let likedTrackIds = [];
    cy.intercept("GET", "/api/auth/me", { user });
    cy.intercept("GET", "/api/playlists", { playlists: [] });
    cy.intercept("GET", "/api/likes", (request) => {
      request.reply({ likedTrackIds });
    });
    cy.intercept(
      { method: "GET", url: "/api/likes", times: 1 },
      {
        statusCode: 503,
        body: { message: "Favorites are unavailable." },
      },
    );
    cy.intercept("POST", "/api/likes", (request) => {
      likedTrackIds = [track.id];
      request.reply(200, { likedTrackIds });
    }).as("saveFavorite");
    mountApp("/");

    cy.get("[role=alert]").should("contain.text", "Favorites are unavailable.");
    cy.contains("button", "Try again").click();
    cy.get("[role=alert]").should("not.exist");
    cy.get('[aria-label="Featured Song"]').within(() => {
      cy.get('[aria-label="Like Night Drive"]').click();
    });
    cy.wait("@saveFavorite")
      .its("request.body")
      .should("deep.equal", { trackId: track.id });
    cy.get(
      '[aria-label="Featured Song"] [aria-label="Unlike Night Drive"]',
    ).should("have.attr", "aria-pressed", "true");
  });

  it("returns to the library after deleting a playlist", () => {
    let playlists = [playlist];
    cy.intercept("GET", "/api/auth/me", { user });
    cy.intercept("GET", "/api/playlists", (request) => {
      request.reply({ playlists });
    });
    cy.intercept("DELETE", `/api/playlists/${playlist.id}`, (request) => {
      playlists = [];
      request.reply(204);
    }).as("deletePlaylist");
    mountApp(`/playlist/${playlist.id}`);

    cy.contains("button", "Delete playlist").click();
    cy.contains("button", "Delete permanently").click();
    cy.wait("@deletePlaylist").its("response.statusCode").should("eq", 204);
    cy.contains("h1", "Your Library").should("be.visible");
    cy.contains("main a", playlist.title).should("not.exist");
  });

  it("clears private navigation after signing out of the profile", () => {
    let authenticated = true;
    cy.intercept("GET", "/api/auth/me", { user });
    cy.intercept("GET", "/api/playlists", (request) => {
      request.reply({ playlists: authenticated ? [playlist] : [] });
    });
    cy.intercept("POST", "/api/auth/logout", (request) => {
      authenticated = false;
      request.reply(204);
    }).as("logout");
    mountApp("/profile");

    cy.contains("aside a", playlist.title).should("be.visible");
    cy.contains("main button", "Log Out").click();
    cy.wait("@logout").its("response.statusCode").should("eq", 204);
    cy.contains("main h1", "Log in to keep listening").should("be.visible");
    cy.get('[aria-label="Open profile"]').should("not.exist");
    cy.contains("aside a", playlist.title).should("not.exist");
  });
});
