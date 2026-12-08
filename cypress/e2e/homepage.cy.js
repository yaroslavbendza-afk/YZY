describe("Playlist App - E2E Test Suite", () => {
  beforeEach(() => {
    cy.visit("/");
  });

  it("renders main semantic layout elements", () => {
    cy.get("header").should("exist");
    cy.get("aside").should("exist");
    cy.get("main").should("exist");
    cy.get("footer").should("exist");
  });

  it("displays website branding and search input", () => {
    cy.get("header").contains("YZY");
    cy.get('input[type="search"]').should("exist");
  });

  it("features EDEN BBY above the restored catalog previews", () => {
    cy.get("main h1").should("have.text", "EDEN BBY");
    cy.get('[aria-label="Play EDEN BBY"]').should("have.length", 1);
    cy.contains("main h4", "Guilt Trip").click();
    cy.get("footer").should("not.contain", "Guilt Trip");
    cy.get('[aria-label="Play Guilt Trip"]').should("not.exist");
    cy.contains("main h4", "Houdini").should("exist");
  });

  it("navigates between pages with URL changes and active links", () => {
    cy.get("aside").contains("a", "Search").click();
    cy.location("pathname").should("eq", "/search");
    cy.get('aside a[href="/search"]').should(
      "have.attr",
      "aria-current",
      "page",
    );
    cy.contains("Browse All").should("exist");

    cy.get("aside").contains("a", "Library").click();
    cy.location("pathname").should("eq", "/library");
    cy.contains("Your Library").should("exist");
    cy.contains("Liked Songs").should("exist");

    cy.get("main").contains("a", "Roadtrip Mix").click();
    cy.location("pathname").should("eq", "/playlist/p1");
    cy.contains("button", "Play All").should("be.disabled");
    cy.contains("YZY Curated").should("exist");

    cy.get("aside").contains("a", "Home").click();
    cy.location("pathname").should("eq", "/");
    cy.get("main h1").should("have.text", "EDEN BBY");
  });

  it("navigates to authentication and returns home after demo login", () => {
    cy.get("header").contains("a", "Log In").click();
    cy.location("pathname").should("eq", "/auth");
    cy.contains("Log in to keep listening").should("exist");
    cy.get("main").contains("a", "Sign Up").should("be.visible");
    cy.contains("Continue as demo listener").click();
    cy.location("pathname").should("eq", "/");
    cy.get("header").should("contain", "Demo Listener");
  });
});
