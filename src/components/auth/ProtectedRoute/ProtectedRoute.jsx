import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "../../../hooks/useAuth";

export default function ProtectedRoute({ isLoggedIn, isLoading = false }) {
  const location = useLocation();
  const auth = useAuth();

  if (isLoading)
    return (
      <main>
        <p role="status">Restoring your session…</p>
      </main>
    );

  if (auth.restorationError) {
    return (
      <main>
        <p role="alert">{auth.restorationError.message}</p>
        <button type="button" onClick={auth.retrySession}>
          Retry session
        </button>
      </main>
    );
  }

  return isLoggedIn ? (
    <Outlet />
  ) : (
    <Navigate to="/auth" replace state={{ from: location }} />
  );
}
