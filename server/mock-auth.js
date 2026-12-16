import { readFileSync } from "node:fs";

export const mockUsers = JSON.parse(
  readFileSync(new URL("./mock-users.json", import.meta.url), "utf8"),
);

const cookieName = "yzy_mock_user";

export function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

export function loginMockUser(email, password) {
  const normalizedEmail =
    typeof email === "string" ? email.trim().toLowerCase() : "";
  return mockUsers.find(
    (user) => user.email === normalizedEmail && user.password === password,
  );
}

export function getAuthCookie(request) {
  const cookies = (request.headers.cookie || "").split(";");
  const cookie = cookies.find((item) =>
    item.trim().startsWith(`${cookieName}=`),
  );
  return cookie?.trim().slice(cookieName.length + 1);
}

export function getMockUser(request) {
  return mockUsers.find((user) => user.id === getAuthCookie(request));
}

export function setMockUser(response, user) {
  response.setHeader(
    "Set-Cookie",
    `${cookieName}=${user.id}; Path=/api; HttpOnly; SameSite=Strict`,
  );
}

export function clearMockUser(response) {
  response.setHeader(
    "Set-Cookie",
    `${cookieName}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0`,
  );
}
