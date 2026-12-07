import { firstAccount } from "./demo-account";

describe("Sign up and personal library", () => {
  it("returns to the requested profile after choosing signup in the header", () => {
    cy.clearCookies();
    cy.visit("/profile?tab=account");
    cy.location("pathname").should("eq", "/auth");
    cy.get('header a[href="/auth?mode=signup"]').click();
    cy.get("#auth-name").type("Profile Listener");
    cy.get("#auth-email").type(`profile-${Date.now()}@example.com`);
    cy.get("#auth-password").type("music-password-123");
    cy.get("form").contains("button", "Sign Up").click();
    cy.location("pathname").should("eq", "/profile");
    cy.location("search").should("eq", "?tab=account");
    cy.get("main").should("contain", "Profile Listener");
  });

  it("registers, creates a personal playlist, logs out and restores it after login", () => {
    const email = `listener-${Date.now()}@example.com`;
    const password = "music-password-123";
    cy.clearCookies();
    cy.visit("/");
    cy.get('aside a[href^="/playlist/"]').should("not.exist");
    cy.get('header a[href="/auth?mode=signup"]').click();
    cy.get("#auth-name").type("New Listener");
    cy.get("#auth-email").type(email);
    cy.get("#auth-password").type(password);
    cy.get("form").contains("button", "Sign Up").click();
    cy.get('header a[aria-label="Open profile"]').should(
      "contain",
      "New Listener",
    );
    cy.get('aside a[href^="/playlist/"]').should("not.exist");
    cy.get('[aria-label="Create playlist"]').click();
    cy.location("pathname").should("match", /^\/playlist\/custom-/);
    cy.get('aside a[href^="/playlist/"]').should("have.length", 1);
    cy.get("aside")
      .should("not.contain", "Roadtrip Mix")
      .and("not.contain", "Redesign Demo");
    cy.reload();
    cy.get('aside a[href^="/playlist/custom-"]').should("have.length", 1);
    cy.get("header").contains("button", "Log Out").click();
    cy.get('header a[href="/auth?mode=signup"]').should("be.visible");
    cy.get('aside a[href^="/playlist/"]').should("not.exist");
    cy.get('header a[href="/auth"]').click();
    cy.get("#auth-email").type(email);
    cy.get("#auth-password").type(password);
    cy.get("form").contains("button", "Log In").click();
    cy.get('aside a[href^="/playlist/custom-"]').should("have.length", 1);
  });

  it("shows the duplicate email error and lets a listener correct the form", () => {
    const email = "corrected-" + crypto.randomUUID() + "@example.com";
    cy.intercept("POST", "/api/auth/register").as("signup");
    cy.visit("/auth?mode=signup");
    cy.get("#auth-name").type("New Listener");
    cy.get("#auth-email").type(firstAccount.email.toUpperCase());
    cy.get("#auth-password").type("music-password-123", { log: false });
    cy.contains("form button", /^Sign Up$/).click();

    cy.wait("@signup").its("response.statusCode").should("eq", 409);
    cy.get('form [role="alert"]').should(
      "have.text",
      "An account with this email already exists.",
    );
    cy.location("pathname").should("eq", "/auth");
    cy.get("#auth-name").should("have.value", "New Listener");

    cy.get("#auth-email").clear().type(email);
    cy.contains("form button", /^Sign Up$/).click();
    cy.wait("@signup").its("response.statusCode").should("eq", 201);
    cy.get('header [aria-label="Open profile"]').click();
    cy.contains("main dd", email).should("be.visible");
  });
});
