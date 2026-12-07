describe("Swagger API documentation", () => {
  it("sends authenticated API requests from Swagger through the Vite proxy", () => {
    cy.intercept("POST", "/api/auth/demo").as("demo");
    cy.intercept("GET", "/api/auth/me").as("profile");
    cy.intercept("POST", "/api/stems/jobs", (request) => {
      expect(request.headers["content-type"]).to.eq("audio/wav");
      request.reply(202, {
        job: {
          id: "sample",
          title: "Separated track",
          status: "processing",
          progress: 0,
        },
      });
    }).as("stemUpload");
    cy.visit("/api/docs");
    cy.contains("h1, h2", "YZY Music API").should("be.visible");

    function execute(path) {
      cy.contains(".opblock-summary-path", path)
        .closest(".opblock")
        .within(() => {
          cy.get(".opblock-summary-control").click();
          cy.contains("button", "Try it out").click();
          cy.contains("button", "Execute").click();
        });
    }

    execute("/auth/demo");
    cy.wait("@demo").its("response.statusCode").should("eq", 200);
    execute("/auth/me");
    cy.wait("@profile")
      .its("response.body.user.id")
      .should("eq", "demo-listener");

    cy.get(".opblock-post")
      .contains(".opblock-summary-path", /^\/stems\/jobs$/)
      .closest(".opblock")
      .within(() => {
        cy.get(".opblock-summary-control").click();
        cy.contains("button", "Try it out").click();
        cy.get('input[type="file"]').selectFile(
          "public/assets/audio/night-drive/drums.wav",
        );
        cy.contains("button", "Execute").click();
      });
    cy.wait("@stemUpload").its("response.statusCode").should("eq", 202);
  });
});
