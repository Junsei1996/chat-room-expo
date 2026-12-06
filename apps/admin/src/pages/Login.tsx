import { useState, type FormEvent } from "react";

import type { TwoFactorSetup, User } from "@chatflow/shared";

import { adminApi, ApiRequestError, type Session } from "../api";

/**
 * Admin sign-in: the password gives a token that only reaches the /2fa endpoints. Admins
 * without two-factor sign-in set it up here (and save recovery codes); the rest enter a code.
 * Only the token returned by that step becomes the session.
 */
type Step =
  | { kind: "password" }
  | { kind: "setup"; token: string; user: User; setup: TwoFactorSetup }
  | { kind: "verify"; token: string; user: User; useRecovery: boolean }
  | { kind: "recovery-codes"; session: Session; codes: string[] }
  | { kind: "recovery-used"; session: Session; left: number };

function errorText(err: unknown) {
  const code = err instanceof ApiRequestError ? err.code : undefined;
  switch (code) {
    case "INVALID_CREDENTIALS":
      return "That email and password don't match.";
    case "TOO_MANY_ATTEMPTS":
      return "Too many attempts. Wait 15 minutes and try again.";
    case "INVALID_TWO_FACTOR_CODE":
      return "That code isn't right. Check the time on your device and try the newest code.";
    case "FORBIDDEN":
      return "This account isn't an admin. Ask an existing admin to run set-role for you.";
    default:
      return `Couldn't sign in: ${(err as Error).message}`;
  }
}

export function Login({ onSignedIn }: { onSignedIn: (session: Session) => void }) {
  const [step, setStep] = useState<Step>({ kind: "password" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const submitPassword = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const { token, user } = await adminApi.login(email.trim(), password);
      if (user.role !== "ADMIN") {
        setError("This account isn't an admin. Ask an existing admin to run set-role for you.");
        return;
      }
      setPassword("");
      setCode("");
      const status = await adminApi.twoFactorStatus(token);
      if (status.enabled) {
        setStep({ kind: "verify", token, user, useRecovery: false });
      } else {
        const setup = await adminApi.startTwoFactorSetup(token);
        setStep({ kind: "setup", token, user, setup });
      }
    });
  };

  const submitSetup = (event: FormEvent) => {
    event.preventDefault();
    if (step.kind !== "setup") return;
    void run(async () => {
      const result = await adminApi.enableTwoFactor(step.token, code);
      setStep({ kind: "recovery-codes", session: { token: result.token, user: step.user }, codes: result.recoveryCodes });
    });
  };

  const submitVerify = (event: FormEvent) => {
    event.preventDefault();
    if (step.kind !== "verify") return;
    void run(async () => {
      const input = step.useRecovery ? { recoveryCode: code } : { code };
      const result = await adminApi.verifyTwoFactor(step.token, input);
      const session = { token: result.token, user: step.user };
      if (step.useRecovery) setStep({ kind: "recovery-used", session, left: result.recoveryCodesLeft });
      else onSignedIn(session);
    });
  };

  const startOver = () => {
    setStep({ kind: "password" });
    setCode("");
    setError("");
  };

  const errorLine = error ? (
    <p className="form-error" role="alert">
      {error}
    </p>
  ) : null;

  if (step.kind === "setup") {
    return (
      <main className="login">
        <form className="login-card" onSubmit={submitSetup}>
          <h1>Set up two-factor sign-in</h1>
          <p className="muted">
            Admin accounts need a code from an authenticator app (1Password, Google Authenticator, Authy…) as well as
            the password. Add this key to the app, then enter the 6-digit code it shows.
          </p>
          <div className="secret-box">
            <span className="muted">Setup key</span>
            <code className="secret">{step.setup.secret.replace(/(.{4})/g, "$1 ").trim()}</code>
            <a className="link" href={step.setup.otpauthUrl}>
              Open in an authenticator app on this device
            </a>
          </div>
          <CodeField value={code} onChange={setCode} />
          {errorLine}
          <button type="submit" className="button button-primary" disabled={busy || code.length < 6}>
            {busy ? "Checking…" : "Turn on and sign in"}
          </button>
          <button type="button" className="link" onClick={startOver}>
            Use a different account
          </button>
        </form>
      </main>
    );
  }

  if (step.kind === "verify") {
    return (
      <main className="login">
        <form className="login-card" onSubmit={submitVerify}>
          <h1>Two-factor sign-in</h1>
          <p className="muted">
            {step.useRecovery
              ? "Enter one of the recovery codes you saved when you set up two-factor sign-in. Each code works once."
              : `Enter the 6-digit code from your authenticator app for ${step.user.email}.`}
          </p>
          {step.useRecovery ? (
            <label>
              Recovery code
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder="xxxx-xxxx"
                autoFocus
                required
              />
            </label>
          ) : (
            <CodeField value={code} onChange={setCode} />
          )}
          {errorLine}
          <button type="submit" className="button button-primary" disabled={busy || code.trim().length < 6}>
            {busy ? "Checking…" : "Sign in"}
          </button>
          <button
            type="button"
            className="link"
            onClick={() => {
              setStep({ ...step, useRecovery: !step.useRecovery });
              setCode("");
              setError("");
            }}
          >
            {step.useRecovery ? "Use a code from the app instead" : "Lost your device? Use a recovery code"}
          </button>
          <button type="button" className="link" onClick={startOver}>
            Use a different account
          </button>
        </form>
      </main>
    );
  }

  if (step.kind === "recovery-codes") {
    return (
      <main className="login">
        <div className="login-card">
          <h1>Save your recovery codes</h1>
          <p className="muted">
            If you lose your authenticator, each of these codes signs you in once. Store them somewhere safe, like a
            password manager. They won't be shown again.
          </p>
          <ul className="recovery-codes">
            {step.codes.map((item) => (
              <li key={item}>
                <code>{item}</code>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="button"
            onClick={() => void navigator.clipboard?.writeText(step.codes.join("\n"))}
          >
            Copy codes
          </button>
          <button type="button" className="button button-primary" onClick={() => onSignedIn(step.session)}>
            I've saved them, continue
          </button>
        </div>
      </main>
    );
  }

  if (step.kind === "recovery-used") {
    return (
      <main className="login">
        <div className="login-card">
          <h1>Recovery code used</h1>
          <p className="muted">
            {step.left === 0
              ? "That was your last recovery code."
              : `You have ${step.left} recovery ${step.left === 1 ? "code" : "codes"} left.`}{" "}
            If you've lost your authenticator, ask someone with server access to run{" "}
            <code>npm run reset-2fa -w @chatflow/api -- {step.session.user.email}</code>, then set it up again at
            your next sign-in. That also gives you new recovery codes.
          </p>
          <button type="button" className="button button-primary" onClick={() => onSignedIn(step.session)}>
            Continue
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="login">
      <form className="login-card" onSubmit={submitPassword}>
        <h1>ChatFlow admin</h1>
        <p className="muted">Sign in with an admin account.</p>
        <label>
          Email
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        {errorLine}
        <button type="submit" className="button button-primary" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}

function CodeField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label>
      6-digit code
      <input
        className="code-input"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="123456"
        autoFocus
        required
      />
    </label>
  );
}
