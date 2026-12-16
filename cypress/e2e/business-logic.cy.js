import { firstAccount, prepareDemoAccount } from "./demo-account";

describe("Server business logic", () => {
  beforeEach(() => {
    cy.clearCookies();
  });

  it("rejects a wrong password and logs in using a test account", () => {
    const { email, password } = firstAccount;
    cy.visit("/auth");
    cy.get("#auth-email").clear().type(email);
    cy.get("#auth-password").type("wrong-password");
    cy.get("form").contains("button", "Log In").click();
    cy.get('[role="alert"]').should(
      "contain",
      "Email or password is incorrect",
    );
    cy.location("pathname").should("eq", "/auth");
    cy.get("#auth-password").clear().type(password);
    cy.get("form").contains("button", "Log In").click();
    cy.location("pathname").should("eq", "/");
    cy.get('header a[aria-label="Open profile"]').click();
    cy.get("main").should("contain", email);
    cy.reload();
    cy.get("main h1").should("have.text", "Profile");
  });

  it("persists playlist changes and liked songs, then removes and deletes them", () => {
    prepareDemoAccount();
    const title = "My saved road trip";
    cy.visit("/");
    cy.get('[aria-label="Create playlist"]').click();
    cy.location("pathname")
      .should("match", /^\/playlist\/custom-/)
      .as("playlistPath", { type: "static" });
    cy.get("main h1").should("have.text", "My Playlist #1");
    cy.get("main").contains("button", "Rename playlist").click();
    cy.get("#playlist-name").clear().type(title);
    cy.get("main").contains("button", "Save changes").click();
    cy.get("main h1").should("have.text", title);
    cy.get('aside a[href="/"]').click();
    cy.get('[aria-label="Like EDEN BBY"]').first().click();
    cy.get('[aria-label="Unlike EDEN BBY"]').should("exist");
    cy.get('[aria-label="Add EDEN BBY to playlist"]').first().click();
    cy.get("dialog[open]").should("contain", "Add to playlist");
    cy.get("dialog[open]").contains("button", title).click();
    cy.get("dialog[open]").should("not.exist");
    cy.get("@playlistPath").then((path) => cy.visit(path));
    cy.get("main").should("contain", "1 songs");
    cy.get('[aria-label="Tracks in playlist"]').should("contain", "EDEN BBY");
    cy.reload();
    cy.get("main h1").should("have.text", title);
    cy.get('[aria-label="Tracks in playlist"]').should("contain", "EDEN BBY");

    cy.get('aside nav a[href="/library"]').click();
    cy.get("main").contains("button", "Liked Songs").click();
    cy.get('main [aria-label="Unlike EDEN BBY"]').should("exist");
    cy.reload();
    cy.get("main").contains("button", "Liked Songs").click();
    cy.get('main [aria-label="Unlike EDEN BBY"]').click();
    cy.get('main [aria-label="Unlike EDEN BBY"]').should("not.exist");
    cy.reload();
    cy.get("main").contains("button", "Liked Songs").click();
    cy.get('main [aria-label="Unlike EDEN BBY"]').should("not.exist");

    cy.get("@playlistPath").then((path) => cy.visit(path));
    cy.get('[aria-label="Remove EDEN BBY from playlist"]').click();
    cy.get("main").should("contain", "0 songs");
    cy.get("main").contains("button", "Play All").should("be.disabled");
    cy.get("main").contains("button", "Delete playlist").click();
    cy.contains("button", "Delete permanently").click();
    cy.location("pathname").should("eq", "/library");
    cy.get("main").should("not.contain", title);
    cy.get("aside").should("not.contain", title);
    cy.get("@playlistPath").then((path) => cy.visit(path));
    cy.get("main h1").should("have.text", "Playlist not found");
  });

  it("redirects guests before creating playlists or saving likes", () => {
    cy.visit("/");
    cy.get('[aria-label="Create playlist"]').click();
    cy.location("pathname").should("eq", "/auth");
    cy.visit("/");
    cy.get('[aria-label="Like EDEN BBY"]').first().click();
    cy.location("pathname").should("eq", "/auth");
    cy.get("main h1").should("have.text", "Log in to keep listening");
  });

  it("creates a playlist with its song in one request and retries a failed save", () => {
    prepareDemoAccount();
    cy.intercept(
      { method: "POST", url: "/api/playlists", times: 1 },
      {
        statusCode: 503,
        body: { message: "Saving temporarily unavailable." },
      },
    ).as("failedCreate");
    cy.visit("/");
    cy.get('[aria-label="Add EDEN BBY to playlist"]').first().click();
    cy.get("dialog[open]")
      .contains("button", "Create playlist and add song")
      .click();
    cy.wait("@failedCreate")
      .its("request.body")
      .should("deep.equal", { trackId: "eden-bby" });
    cy.get('dialog [role="alert"]').should(
      "contain",
      "Saving temporarily unavailable.",
    );
    cy.get('aside a[href^="/playlist/custom-"]').should("not.exist");
    cy.get("dialog[open]")
      .contains("button", "Create playlist and add song")
      .click();
    cy.location("pathname").should("match", /^\/playlist\/custom-/);
    cy.get("main").should("contain", "1 songs");
    cy.get('[aria-label="Tracks in playlist"]').should("contain", "EDEN BBY");
    cy.get('aside a[href^="/playlist/custom-"]').should("have.length", 1);
    cy.reload();
    cy.get('[aria-label="Tracks in playlist"]').should("contain", "EDEN BBY");
  });

  it("keeps the selected genre queue and uses play labels when switching queues", () => {
    const tracks = [
      { id: "seed", title: "Other Test", genre: "RAP" },
      { id: "one", title: "First Test", genre: "CLASSICS" },
      { id: "two", title: "Second Test", genre: "CLASSICS" },
    ].map((track) => ({
      artist: "Test artist",
      duration: "0:24",
      audioSrc: "/assets/audio/night-drive/drums.wav",
      ...track,
    }));
    cy.intercept("GET", /\/api\/tracks$/, { body: { tracks } }).as(
      "testCatalog",
    );
    cy.intercept("GET", "/api/tracks?q=Second", {
      body: { tracks: [tracks[2]] },
    });
    cy.visit("/");
    cy.wait("@testCatalog");
    cy.get('[aria-label="Filters and View Controls"]')
      .contains("button", "Classics")
      .click();
    cy.get('main [aria-label="Play First Test"]').click();
    cy.get('footer button[aria-label="Next"]').click();
    cy.get("footer").should("contain", "Second Test");
    cy.get('main [aria-label="Pause Second Test"]').should("exist");
    cy.get('aside a[href="/search"]').click();
    cy.get('[aria-label="Search music"]').type("Second");
    cy.get(
      '[aria-label="Search results"] [aria-label="Play Second Test"]',
    ).click();
    cy.get(
      '[aria-label="Search results"] [aria-label="Pause Second Test"]',
    ).click();
    cy.get('footer button[aria-label="Play"]').should("exist");
    cy.get('footer button[aria-label="Play"]').click();
    cy.get('footer button[aria-label="Next"]').click();
    cy.get('footer button[aria-label="Play"]').should("exist");
    cy.get("footer").should("contain", "Second Test");
  });

  it("shows a failed fetch and retries the catalog request", () => {
    let failRequests = true;
    cy.intercept("GET", "/api/tracks", (request) => {
      if (failRequests) {
        request.reply({
          statusCode: 503,
          body: { message: "Catalog temporarily unavailable." },
        });
      } else request.continue();
    });
    cy.visit("/");
    cy.get('main [role="alert"]').should(
      "contain",
      "Catalog temporarily unavailable.",
    );
    cy.then(() => {
      failRequests = false;
    });
    cy.get("main").contains("button", "Try again").click();
    cy.get('main [role="alert"]').should("not.exist");
    cy.get('section[aria-label="Featured Song"]').should("contain", "EDEN BBY");
  });

  it("aborts an old search when the query changes and displays the latest results", () => {
    cy.intercept("GET", "/api/tracks?q=Removed", (request) => {
      request.continue((response) => response.setDelay(1200));
    });
    cy.intercept("GET", "/api/tracks?q=Carti").as("latestSearch");
    cy.visit("/search?q=Removed", {
      onBeforeLoad(win) {
        const originalFetch = win.fetch.bind(win);
        win.oldSearchStarted = false;
        win.oldSearchAborts = 0;
        win.fetch = (url, options) => {
          if (String(url).includes("/api/tracks?q=Removed")) {
            win.oldSearchStarted = true;
            options?.signal?.addEventListener("abort", () => {
              win.oldSearchAborts += 1;
            });
          }
          return originalFetch(url, options);
        };
      },
    });
    cy.window().its("oldSearchStarted").should("eq", true);
    cy.window().then((win) => {
      const previousAborts = win.oldSearchAborts;
      cy.get('[aria-label="Search music"]').clear().type("Carti");
      cy.window()
        .its("oldSearchAborts")
        .should("be.greaterThan", previousAborts);
    });
    cy.wait("@latestSearch");
    cy.get('[aria-label="Search results"]')
      .should("contain", "EDEN BBY")
      .and("not.contain", "Guilt Trip");
    cy.location("search").should("eq", "?q=Carti");
  });
});
