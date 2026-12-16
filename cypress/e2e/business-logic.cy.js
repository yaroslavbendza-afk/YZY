import { firstAccount, prepareMockAccount } from "./mock-account";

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
    prepareMockAccount();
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
    cy.get('[aria-label="Like Guilt Trip"]').first().click();
    cy.get('[aria-label="Unlike Guilt Trip"]').should("exist");
    cy.get('[aria-label="Add Guilt Trip to playlist"]').first().click();
    cy.get("dialog[open]").should("contain", "Add to playlist");
    cy.get("dialog[open]").contains("button", title).click();
    cy.get("dialog[open]").should("not.exist");
    cy.get("@playlistPath").then((path) => cy.visit(path));
    cy.get("main").should("contain", "1 songs");
    cy.get('[aria-label="Tracks in playlist"]').should("contain", "Guilt Trip");
    cy.reload();
    cy.get("main h1").should("have.text", title);
    cy.get('[aria-label="Tracks in playlist"]').should("contain", "Guilt Trip");

    cy.get('aside nav a[href="/library"]').click();
    cy.get("main").contains("button", "Liked Songs").click();
    cy.get('main [aria-label="Unlike Guilt Trip"]').should("exist");
    cy.reload();
    cy.get("main").contains("button", "Liked Songs").click();
    cy.get('main [aria-label="Unlike Guilt Trip"]').click();
    cy.get('main [aria-label="Unlike Guilt Trip"]').should("not.exist");
    cy.reload();
    cy.get("main").contains("button", "Liked Songs").click();
    cy.get('main [aria-label="Unlike Guilt Trip"]').should("not.exist");

    cy.get("@playlistPath").then((path) => cy.visit(path));
    cy.get('[aria-label="Remove Guilt Trip from playlist"]').click();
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
    cy.get('[aria-label="Like Guilt Trip"]').first().click();
    cy.location("pathname").should("eq", "/auth");
    cy.get("main h1").should("have.text", "Log in to keep listening");
  });

  it("creates a playlist with its song in one request and retries a failed save", () => {
    prepareMockAccount();
    cy.intercept(
      { method: "POST", url: "/api/playlists", times: 1 },
      {
        statusCode: 503,
        body: { message: "Saving temporarily unavailable." },
      },
    ).as("failedCreate");
    cy.visit("/");
    cy.get('[aria-label="Add Guilt Trip to playlist"]').first().click();
    cy.get("dialog[open]")
      .contains("button", "Create playlist and add song")
      .click();
    cy.wait("@failedCreate")
      .its("request.body")
      .should("deep.equal", { trackId: "1" });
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
    cy.get('[aria-label="Tracks in playlist"]').should("contain", "Guilt Trip");
    cy.get('aside a[href^="/playlist/custom-"]').should("have.length", 1);
    cy.reload();
    cy.get('[aria-label="Tracks in playlist"]').should("contain", "Guilt Trip");
  });

  it("keeps the selected genre queue and uses play labels when switching queues", () => {
    cy.visit("/");
    cy.get('[aria-label="Filters and View Controls"]')
      .contains("button", "Classics")
      .click();
    cy.get('main [aria-label="Play Guilt Trip"]').click();
    cy.get('footer button[aria-label="Next"]').click();
    cy.get("footer").should("contain", "Flashing Lights");
    cy.get('main [aria-label="Pause Flashing Lights"]').should("exist");
    cy.get('aside a[href="/search"]').click();
    cy.get('[aria-label="Search music"]').type("Kanye");
    cy.get(
      '[aria-label="Search results"] [aria-label="Play Flashing Lights"]',
    ).click();
    cy.get(
      '[aria-label="Search results"] [aria-label="Pause Flashing Lights"]',
    ).click();
    cy.get('footer button[aria-label="Play"]').should("exist");
    cy.get('footer button[aria-label="Play"]').click();
    cy.get('footer button[aria-label="Next"]').click();
    cy.get('footer button[aria-label="Play"]').should("exist");
    cy.get("footer").should("contain", "Flashing Lights");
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
    cy.get('section[aria-label="Featured Song"]').should(
      "contain",
      "Guilt Trip",
    );
    cy.get("main").should("contain", "Popular songs");
  });

  it("aborts an old search when the query changes and displays the latest results", () => {
    cy.intercept("GET", "/api/tracks?q=Kanye", (request) => {
      request.continue((response) => response.setDelay(1200));
    });
    cy.intercept("GET", "/api/tracks?q=Drake").as("latestSearch");
    cy.visit("/search?q=Kanye", {
      onBeforeLoad(win) {
        const originalFetch = win.fetch.bind(win);
        win.kanyeSearchStarted = false;
        win.kanyeSearchAborts = 0;
        win.fetch = (url, options) => {
          if (String(url).includes("/api/tracks?q=Kanye")) {
            win.kanyeSearchStarted = true;
            options?.signal?.addEventListener("abort", () => {
              win.kanyeSearchAborts += 1;
            });
          }
          return originalFetch(url, options);
        };
      },
    });
    cy.window().its("kanyeSearchStarted").should("eq", true);
    cy.window().then((win) => {
      const previousAborts = win.kanyeSearchAborts;
      cy.get('[aria-label="Search music"]').clear().type("Drake");
      cy.window()
        .its("kanyeSearchAborts")
        .should("be.greaterThan", previousAborts);
    });
    cy.wait("@latestSearch");
    cy.get('[aria-label="Search results"]')
      .should("contain", "You Broke My Heart")
      .and("not.contain", "Flashing Lights");
    cy.location("search").should("eq", "?q=Drake");
  });
});
