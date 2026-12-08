describe("Personal library across accounts", () => {
  it("saves a search result and keeps the playlist and favorite private", () => {
    const runId = crypto.randomUUID();
    const owner = {
      name: "Library Owner",
      email: "owner-" + runId + "@example.com",
      password: "library-test-123",
    };
    const visitor = {
      name: "Other Listener",
      email: "visitor-" + runId + "@example.com",
      password: "library-test-123",
    };
    const searchResults = '[aria-label="Search results"]';
    const playlistTracks = '[aria-label="Tracks in playlist"]';
    const favorites = '[aria-label="Favorite tracks"]';

    cy.request("POST", "/api/auth/register", owner)
      .its("status")
      .should("eq", 201);
    cy.intercept("GET", "/api/tracks?q=eden").as("searchTracks");
    cy.intercept("POST", "/api/likes").as("saveFavorite");
    cy.intercept("POST", "/api/playlists").as("savePlaylist");
    cy.visit("/search");

    cy.get('[aria-label="Search music"]').type("eden");
    cy.wait("@searchTracks").its("response.statusCode").should("eq", 200);
    cy.get(searchResults).contains("h4", "EDEN BBY").should("be.visible");
    cy.get(searchResults).find('[aria-label="Like EDEN BBY"]').click();
    cy.wait("@saveFavorite")
      .its("response.body.likedTrackIds")
      .should("deep.equal", ["eden-bby"]);
    cy.get(searchResults)
      .find('[aria-label="Unlike EDEN BBY"]')
      .should("have.attr", "aria-pressed", "true");

    cy.get(searchResults)
      .find('[aria-label="Add EDEN BBY to playlist"]')
      .click();
    cy.get("dialog[open]")
      .contains("button", "Create playlist and add song")
      .click();
    cy.wait("@savePlaylist").its("response.statusCode").should("eq", 201);
    cy.location("pathname")
      .should("match", /^\/playlist\/custom-/)
      .as("privatePath", { type: "static" });
    cy.get(playlistTracks).contains("h4", "EDEN BBY").should("be.visible");

    cy.contains("header button", "Log Out").click();
    cy.contains("header a", "Log In").should("be.visible");
    cy.request("POST", "/api/auth/register", visitor)
      .its("status")
      .should("eq", 201);
    cy.visit("/library");
    cy.get('header [aria-label="Open profile"]').should(
      "contain.text",
      visitor.name,
    );
    cy.get("@privatePath").then((path) => {
      cy.get('[aria-label="All Playlists"]')
        .find('a[href="' + path + '"]')
        .should("not.exist");
    });
    cy.contains('[role="tab"]', "Liked Songs").click();
    cy.get(favorites).should("contain.text", "No liked songs yet.");
    cy.get("@privatePath").then((path) => cy.visit(path));
    cy.contains("main h1", "Playlist not found").should("be.visible");

    cy.contains("header button", "Log Out").click();
    cy.contains("header a", "Log In").click();
    cy.get("#auth-email").type(owner.email);
    cy.get("#auth-password").type(owner.password, { log: false });
    cy.contains("main button", /^Log In$/).click();
    cy.get('header [aria-label="Open profile"]').should(
      "contain.text",
      owner.name,
    );
    cy.get("@privatePath").then((path) => {
      cy.get('aside a[href="' + path + '"]').click();
    });
    cy.get(playlistTracks).contains("h4", "EDEN BBY").should("be.visible");
    cy.get('aside nav a[href="/library"]').click();
    cy.contains('[role="tab"]', "Liked Songs").click();
    cy.get(favorites)
      .find('[aria-label="Unlike EDEN BBY"]')
      .should("be.visible");
  });
});
