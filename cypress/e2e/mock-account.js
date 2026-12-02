export const firstAccount = {
  email: "listener@yzy.music",
  password: "demo1234",
};

export const secondAccount = {
  email: "second@yzy.music",
  password: "demo1234",
};

export function loginMockAccount(account = firstAccount) {
  return cy.request("POST", "/api/auth/login", account);
}

export function prepareMockAccount(account = firstAccount) {
  loginMockAccount(account);
  cy.request("/api/playlists").then(({ body }) => {
    body.playlists
      .filter((playlist) => playlist.editable)
      .forEach((playlist) =>
        cy.request("DELETE", `/api/playlists/${playlist.id}`),
      );
  });
  return cy.request("/api/likes").then(({ body }) => {
    body.likedTrackIds.forEach((id) =>
      cy.request("DELETE", `/api/likes/${id}`),
    );
  });
}
