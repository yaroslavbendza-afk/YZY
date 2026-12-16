import { AuthContext } from "./AuthContext";
import { useAuthSession } from "../hooks/useAuthSession";

export function AuthProvider({ children }) {
  const auth = useAuthSession();

  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}
