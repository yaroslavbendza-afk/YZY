import AuthModal from "../../components/auth/AuthModal/AuthModal";
import { useLocation, useSearchParams } from "react-router";
import styles from "./AuthPage.module.css";

export default function AuthPage({ onLogin }) {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const isSignUp = searchParams.get("mode") === "signup";

  return (
    <main className={styles.page}>
      <AuthModal
        key={isSignUp ? "signup" : "login"}
        isPage={true}
        isSignUp={isSignUp}
        returnState={location.state}
        onLogin={onLogin}
      />
    </main>
  );
}
