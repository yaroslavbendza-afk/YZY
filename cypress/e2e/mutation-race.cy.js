import { prepareMockAccount, secondAccount } from "./mock-account";

describe("Account changes during mutations", () => {
  it("ignores a playlist creation completed after logout and permits a new account mutation", () => {
    cy.clearCookies();
    prepareMockAccount(secondAccount);
    prepareMockAccount();
    let creationProcessed = false;
    cy.intercept("POST", "/api/playlists", (request) => {
      request.continue((response) => {
        expect(response.statusCode).to.eq(201);
        creationProcessed = true;
        response.setDelay(1500);
      });
    }).as("delayedCreation");
    cy.visit("/");
    cy.get('header a[aria-label="Open profile"]').should(
      "contain",
      "Demo Listener",
    );
    cy.get('[aria-label="Create playlist"]').click();
    cy.wrap(null).should(() => expect(creationProcessed).to.eq(true));
    cy.get("header").contains("button", "Log Out").click();
    cy.get('header a[href="/auth"]').should("contain", "Log In");
    cy.wait("@delayedCreation");
    cy.get('[aria-label="Create playlist"]').should("not.be.disabled");
    cy.location("pathname").should("eq", "/");
    cy.get('header a[href="/auth"]').should("exist");
    cy.get('header a[aria-label="Open profile"]').should("not.exist");

    cy.get('header a[href="/auth"]').click();
    cy.get("#auth-email").clear().type(secondAccount.email);
    cy.get("#auth-password").clear().type(secondAccount.password);
    cy.get("form").contains("button", "Log In").click();
    cy.get('header a[aria-label="Open profile"]').should(
      "contain",
      "Second Listener",
    );
    cy.get('[aria-label="Create playlist"]').click();
    cy.location("pathname").should("match", /^\/playlist\/custom-/);
    cy.get("main h1").should("have.text", "My Playlist #1");
    cy.get("main").should("contain", "0 songs");
    cy.get('aside a[href^="/playlist/custom-"]').should("have.length", 1);
  });
});
