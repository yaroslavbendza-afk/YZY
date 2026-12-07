import { firstAccount } from "./demo-account";

describe("Protected profile", () => {
  beforeEach(() => {
    cy.clearCookies();
  });

  it("redirects guests and restores the requested profile after test login", () => {
    const { email, password } = firstAccount;
    // Give the Back button a page from this app to return to.
    cy.visit("/");
    cy.visit("/profile?tab=account");
    cy.location("pathname").should("eq", "/auth");
    cy.get("main h1").should("have.text", "Log in to keep listening");
    cy.get("#auth-email").clear().type(email);
    cy.get("#auth-password").clear().type(password);
    cy.get("main").contains("button", "Log In").click();
    cy.location("pathname").should("eq", "/profile");
    cy.location("search").should("eq", "?tab=account");
    cy.get("main h1").should("have.text", "Profile");
    cy.get("main").should("contain", "Demo Listener").and("contain", email);
    cy.reload();
    cy.get("main h1").should("have.text", "Profile");
    cy.get("main").contains("button", "Log Out").click();
    cy.location("pathname").should("eq", "/auth");
    cy.go("back");
    cy.location("pathname").should("eq", "/");
    cy.get("main h1").should("have.text", "EDEN BBY");
    cy.visit("/profile");
    cy.location("pathname").should("eq", "/auth");
  });

  it("opens the profile from the header after a normal login", () => {
    cy.visit("/auth");
    cy.get("main").contains("button", "Continue as demo listener").click();
    cy.location("pathname").should("eq", "/");
    cy.get('header a[aria-label="Open profile"]').click();
    cy.location("pathname").should("eq", "/profile");
    cy.get("main").should("contain", "Demo Listener");
    cy.get("header").contains("button", "Log Out").click();
    cy.location("pathname").should("eq", "/auth");
  });
});
