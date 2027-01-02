import { useState } from "react";
import { logIn, signUp } from "../data/account.ts";
import "../styles/button.css";
import "../styles/form.css";

/** What the app shows until someone logs in. */
export function Login() {
  const [joining, setJoining] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(form: FormData) {
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    setBusy(true);
    setProblem(null);
    setProblem(
      joining
        ? await signUp({
            name: String(form.get("name")).trim(),
            username: String(form.get("username")).trim().toLowerCase(),
            email,
            password,
          })
        : await logIn(email, password),
    );
    setBusy(false);
  }

  function switchForm() {
    setJoining(!joining);
    setProblem(null);
  }

  return (
    <>
      <h1>
        {joining
          ? "Create an account"
          : "Stats from your Spotify listening history"}
      </h1>
      <p className="lede">
        {joining
          ? "It works in Pick, Relistened, Lineup and Statify. Only you can see your listening history. In the other three, anyone can see what you add, with your name but not your email."
          : "Log in or create an account, then add your Spotify data export to see what you've been listening to, on any of your devices."}
      </p>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault(); // keeps what was typed if it's wrong
          submit(new FormData(e.currentTarget));
        }}
      >
        {joining && (
          <>
            <label>
              Name
              <input
                name="name"
                autoComplete="name"
                maxLength={40}
                pattern=".*\S.*"
                title="Your name"
                required
              />
            </label>
            <label>
              Username, for your page's address in the other apps
              <input
                name="username"
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                pattern="\s*[A-Za-z0-9_\-]{3,20}\s*"
                title="3 to 20 letters, numbers, hyphens or underscores"
                required
              />
            </label>
          </>
        )}
        <label>
          Email
          <input type="email" name="email" autoComplete="username" required />
        </label>
        <label>
          Password
          <input
            // Keeps a password manager from filling in an old one
            key={joining ? "new" : "current"}
            type="password"
            name="password"
            autoComplete={joining ? "new-password" : "current-password"}
            minLength={joining ? 8 : undefined}
            required
          />
        </label>
        {joining && (
          <p className="form-note">
            Keep your password somewhere safe, as it can't be reset by email.
          </p>
        )}
        {problem && <p role="alert">{problem}</p>}
        <button className="button primary" type="submit" disabled={busy}>
          {joining
            ? busy
              ? "Creating…"
              : "Create account"
            : busy
              ? "Logging in…"
              : "Log in"}
        </button>
        <button className="button" type="button" onClick={switchForm}>
          {joining ? "I already have an account" : "Create an account"}
        </button>
      </form>
    </>
  );
}
