import { useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Cloud, Eye, EyeOff, ShieldCheck } from "lucide-react";
import authArtUrl from "../assets/images/cloudvault_auth_art_1798136031671.jpg";
import { login, register } from "../api.ts";
import type { AuthUser } from "../types.ts";

interface AuthPageProps {
  onAuthenticated: (user: AuthUser) => void;
  storageMode: "supabase" | "memory";
}

export function AuthPage({ onAuthenticated, storageMode }: AuthPageProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [artFailed, setArtFailed] = useState(false);

  const switchMode = (nextMode: "login" | "register") => {
    setMode(nextMode);
    setError(null);
    if (nextMode === "register") {
      setNotice(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (mode === "login") {
      if (!username.trim() || !password) {
        setError("Please enter both your username and password.");
        return;
      }
      setSubmitting(true);
      try {
        const user = await login(username, password);
        onAuthenticated(user);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to sign in.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await register(username, password, confirmPassword);
      setNotice(res.message);
      setPassword("");
      setConfirmPassword("");
      setMode("login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-shell">
        <section className="auth-showcase" aria-label="CloudVault overview">
          <div>
            <div className="auth-brand">
              <span className="brand-mark" aria-hidden="true">
                <Cloud size={18} strokeWidth={2.2} />
              </span>
              <span>CloudVault</span>
            </div>

            <h1 className="auth-headline">
              Detect data leaks before they{" "}
              <span className="auth-headline-accent">reach the cloud.</span>
            </h1>

            <p className="auth-lead">
              Scan TXT, PDF, and DOCX documents for sensitive personal identifiers,
              generate redacted copies instantly, and track privacy-safe risk
              summaries without saving raw personal content.
            </p>
          </div>

          <div className="auth-art-frame">
            {artFailed ? (
              <div className="auth-art-fallback">
                <ShieldCheck size={36} strokeWidth={1.6} />
                <span>Private Document Redaction</span>
              </div>
            ) : (
              <img
                src={authArtUrl}
                alt="Frosted glass layers shielding stacked documents"
                className="auth-art-img"
                referrerPolicy="no-referrer"
                onError={() => setArtFailed(true)}
              />
            )}
          </div>

          <div className="auth-capabilities">
            <div>
              <div className="auth-cap-title">Zero-PII Storage</div>
              <div className="auth-cap-desc">
                Only risk counts and categories are saved to history.
              </div>
            </div>
            <div>
              <div className="auth-cap-title">Instant Masking</div>
              <div className="auth-cap-desc">
                Emails, phones, Aadhaar, cards, and IPs redacted cleanly.
              </div>
            </div>
            <div>
              <div className="auth-cap-title">Risk Analytics</div>
              <div className="auth-cap-desc">
                Track scan activity and severity distribution in one view.
              </div>
            </div>
          </div>
        </section>

        <section className="auth-panel">
          <div className="auth-tabs" role="tablist" aria-label="Account access">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`auth-tab ${mode === "login" ? "active" : ""}`}
              onClick={() => switchMode("login")}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`auth-tab ${mode === "register" ? "active" : ""}`}
              onClick={() => switchMode("register")}
            >
              Create Account
            </button>
          </div>

          <h2 className="auth-form-title">
            {mode === "login" ? "Welcome back" : "Create your account"}
          </h2>
          <p className="auth-form-subtitle">
            {mode === "login"
              ? "Sign in to access your CloudVault workspace."
              : "Choose a username that does not identify you. No email is required."}
          </p>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {notice && (
              <div className="alert-banner alert-success" role="status">
                <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{notice}</span>
              </div>
            )}

            {error && (
              <div className="alert-banner alert-error" role="alert">
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{error}</span>
              </div>
            )}

            <div className="field">
              <label className="field-label" htmlFor="auth-username">
                Username
              </label>
              <input
                id="auth-username"
                className="field-input"
                type="text"
                autoComplete="username"
                placeholder={mode === "login" ? "Enter your username" : "e.g. quiet_river"}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={30}
                required
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="auth-password">
                Password
              </label>
              <div className="field-input-wrap">
                <input
                  id="auth-password"
                  className="field-input has-toggle"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  maxLength={128}
                  required
                />
                <button
                  type="button"
                  className="field-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {mode === "register" && (
                <span className="field-hint">
                  At least 10 characters with a letter and a number.
                </span>
              )}
            </div>

            {mode === "register" && (
              <div className="field">
                <label className="field-label" htmlFor="auth-confirm-password">
                  Confirm password
                </label>
                <input
                  id="auth-confirm-password"
                  className="field-input"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  maxLength={128}
                  required
                />
              </div>
            )}

            <button
              type="submit"
              className="btn-primary"
              style={{ width: "100%", marginTop: 4 }}
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <span className="spinner-sm" aria-hidden="true" />
                  <span>{mode === "login" ? "Signing in..." : "Creating account..."}</span>
                </>
              ) : (
                <span>{mode === "login" ? "Sign In" : "Create Account"}</span>
              )}
            </button>
          </form>

          <div className="auth-footer-note">
            <span>
              {storageMode === "supabase"
                ? "Connected to Supabase · Zero-PII metadata mode"
                : "Local session mode · No personal identifiers saved externally"}
            </span>
            {mode === "login" && (
              <span className="auth-demo-hint">
                Default account: <code></code> / <code></code>
              </span>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
