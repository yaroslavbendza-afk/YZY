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
});
