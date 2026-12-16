import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import AuthModal from "../../src/components/auth/AuthModal/AuthModal";
import ProtectedRoute from "../../src/components/auth/ProtectedRoute/ProtectedRoute";
import { AuthContext } from "../../src/context/AuthContext";
import { AuthProvider } from "../../src/context/AuthProvider";
import { useAuth } from "../../src/hooks/useAuth";
import AuthPage from "../../src/pages/AuthPage/AuthPage";
import ProfilePage from "../../src/pages/ProfilePage/ProfilePage";
import { user } from "./fixtures";

function mountAuth(element, auth, route = "/") {
  return cy.mount(
    <MemoryRouter initialEntries={[route]}>
      <AuthContext.Provider value={auth}>{element}</AuthContext.Provider>
    </MemoryRouter>,
  );
}

function Destination() {
  const { state } = useLocation();
  return <p>Sign in for {state?.from?.pathname}</p>;
}

function mountProtected(isLoggedIn, auth, isLoading = false) {
  return mountAuth(
    <Routes>
      <Route
        element={
          <ProtectedRoute isLoggedIn={isLoggedIn} isLoading={isLoading} />
        }
      >
        <Route path="/profile" element={<h1>Private profile</h1>} />
      </Route>
      <Route path="/auth" element={<Destination />} />
    </Routes>,
    auth,
    "/profile",
  );
}

function SessionProbe() {
  const auth = useAuth();
  return (
    <>
      <p role="status">
        {auth.isLoading ? "Loading session" : (auth.user?.name ?? "Guest")}
      </p>
      <button type="button" onClick={auth.logout}>
        End session
      </button>
    </>
  );
}

describe("AuthModal", () => {
  it("shows a login error and submits corrected credentials", () => {
    const login = cy.stub().as("login");
    login.onFirstCall().rejects(new Error("Email or password is incorrect."));
    login.onSecondCall().resolves(user);
    const complete = cy.stub().as("complete");
    const close = cy.stub().as("close");
    mountAuth(<AuthModal isOpen onClose={close} onLogin={complete} />, {
      login,
    });
    cy.get("[role=dialog]").should("be.visible");
    cy.get("#auth-email").type(user.email);
    cy.get("#auth-password").type("wrong");
    cy.get('[aria-label="Show password"]').click();
    cy.get("#auth-password").should("have.attr", "type", "text");
    cy.get('[aria-label="Hide password"]').click();
    cy.get("#auth-password").should("have.attr", "type", "password");
    cy.get("form button[type=submit]").click();
    cy.get("[role=alert]").should(
      "contain.text",
      "Email or password is incorrect.",
    );
    cy.get("#auth-password").clear().type("correct-password");
    cy.get("form button[type=submit]").click();
    cy.get("@login").should("have.been.calledWithExactly", {
      email: user.email,
      password: "correct-password",
    });
    cy.get("@complete").should("have.been.calledOnceWithExactly", user);
    cy.get("@close").should("have.been.calledOnce");
  });

  it("completes demo login using the user returned by auth", () => {
    const demo = cy.stub().resolves(user).as("demo");
    const complete = cy.stub().as("complete");
    mountAuth(<AuthModal isPage onLogin={complete} />, { loginDemo: demo });
    cy.contains("button", "Continue as demo listener").click();
    cy.get("@demo").should("have.been.calledOnce");
    cy.get("@complete").should("have.been.calledOnceWithExactly", user);
  });

  it("shows a demo login failure and allows a second attempt", () => {
    const demo = cy.stub().as("demo");
    demo.onFirstCall().rejects(new Error("Demo unavailable."));
    demo.onSecondCall().resolves(user);
    const complete = cy.stub().as("complete");
    mountAuth(<AuthModal isPage onLogin={complete} />, { loginDemo: demo });

    cy.contains("button", "Continue as demo listener").click();
    cy.get("[role=alert]").should("have.text", "Demo unavailable.");
    cy.get("@complete").should("not.have.been.called");
    cy.contains("button", "Continue as demo listener").click();
    cy.get("@complete").should("have.been.calledOnceWithExactly", user);
    cy.get("[role=alert]").should("not.exist");
  });

  it("announces a pending sign-in and disables the form actions", () => {
    mountAuth(<AuthModal isPage />, { isPending: true });
    cy.get("form").should("have.attr", "aria-busy", "true");
    cy.get("#auth-email").should("be.disabled");
    cy.get("#auth-password").should("be.disabled");
    cy.contains("button", "Please wait").should("be.disabled");
    cy.contains("button", "Continue as demo listener").should("be.disabled");
  });
});

describe("AuthPage", () => {
  it("selects the signup form from the URL and submits registration", () => {
    const register = cy.stub().resolves(user).as("register");
    const login = cy.stub().as("login");
    mountAuth(<AuthPage onLogin={login} />, { register }, "/auth?mode=signup");
    cy.contains("h1", "Sign up to start listening").should("be.visible");
    cy.get("#auth-name").type(" Ada Listener ");
    cy.get("#auth-email").type(user.email);
    cy.get("#auth-password").type("signup-password");
    cy.get("form button[type=submit]").click();
    cy.get("@register").should("have.been.calledOnceWithExactly", {
      name: user.name,
      email: user.email,
      password: "signup-password",
    });
    cy.get("@login").should("have.been.calledOnceWithExactly", user);
  });

  it("shows login at the default auth URL", () => {
    mountAuth(<AuthPage />, {}, "/auth");
    cy.contains("h1", "Log in to keep listening").should("be.visible");
    cy.get("#auth-name").should("not.exist");
  });
});

describe("ProtectedRoute", () => {
  it("waits for session restoration before rendering private content", () => {
    mountProtected(false, {}, true);
    cy.get("[role=status]").should("contain.text", "Restoring your session");
    cy.contains("Private profile").should("not.exist");
  });

  it("redirects guests and preserves the requested route", () => {
    mountProtected(false, {});
    cy.contains("Sign in for /profile").should("be.visible");
    cy.contains("Private profile").should("not.exist");
  });

  it("renders private content for an authenticated listener", () => {
    mountProtected(true, {});
    cy.contains("h1", "Private profile").should("be.visible");
  });

  it("displays a restoration failure and calls the retry action", () => {
    const retry = cy.stub().as("retry");
    mountProtected(false, {
      restorationError: new Error("Session unavailable."),
      retrySession: retry,
    });
    cy.get("[role=alert]").should("have.text", "Session unavailable.");
    cy.contains("button", "Retry session").click();
    cy.get("@retry").should("have.been.calledOnce");
  });
});

describe("AuthProvider", () => {
  it("shares the restored user with consumers and clears it after logout", () => {
    cy.intercept("GET", "/api/auth/me", { statusCode: 200, body: { user } }).as(
      "session",
    );
    cy.intercept("POST", "/api/auth/logout", { statusCode: 204 }).as("logout");
    cy.mount(
      <AuthProvider>
        <SessionProbe />
      </AuthProvider>,
    );
    cy.wait("@session");
    cy.get("[role=status]").should("have.text", user.name);
    cy.contains("button", "End session").click();
    cy.wait("@logout");
    cy.get("[role=status]").should("have.text", "Guest");
  });
});

describe("ProfilePage", () => {
  it("shows account details, links to the library and dispatches logout", () => {
    const logout = cy.stub().as("logout");
    cy.mount(
      <MemoryRouter>
        <ProfilePage userProfile={user} onLogout={logout} />
      </MemoryRouter>,
    );
    cy.contains("h1", "Profile").should("be.visible");
    cy.contains("dd", user.name).should("be.visible");
    cy.contains("dd", user.email).should("be.visible");
    cy.contains("a", "Open your library").should(
      "have.attr",
      "href",
      "/library",
    );
    cy.contains("button", "Log Out").click();
    cy.get("@logout").should("have.been.calledOnce");
  });
});
