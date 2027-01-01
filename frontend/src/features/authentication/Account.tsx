import { useEffect, useRef, useState, type FormEvent } from "react";
import { X, CircleUserRound } from "lucide-react";
import {
  auth,
  authRequest,
  finishCallback,
  startGoogle,
} from "@/services/auth";
import "./account.css";

const titles = {
  login: "Welcome back",
  register: "Create your account",
  forgot: "Reset your password",
  reset: "Choose a new password",
  account: "Your account",
  waiting: "Check your email",
  problem: "Account unavailable",
};
type Mode = keyof typeof titles;
type Account = { id: string; email: string };

export default function AccountMenu({
  account,
  change,
  guest,
}: {
  account: Account | null;
  change: (value: Account | null) => void;
  guest: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<Mode>("login");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);
  const [locked, setLocked] = useState(false);
  const [checking, setChecking] = useState(!!auth);
  function open(next: Mode, message = "") {
    setNotice(message);
    setMode(next);
    if (!dialog.current?.open) dialog.current?.showModal();
  }
  const onAccount = useRef(change);
  useEffect(() => {
    onAccount.current = change;
  }, [change]);
  useEffect(() => {
    if (!auth) return;
    let live = true,
      generation = 0;
    const client = auth;
    async function check() {
      const attempt = ++generation;
      try {
        const { data, error } = await client.getSession();
        if (!live || attempt !== generation) return;
        if (error) throw error;
        const session = data.session;
        if (!session) {
          onAccount.current(null);
          setLocked(false);
          return;
        }
        const me = await authRequest("me", {
          headers: { Authorization: "Bearer " + session.access_token },
        });
        if (!live || attempt !== generation) return;
        if (me.id !== session.user.id || !me.profile_initialized) throw Error();
        setLocked(false);
        onAccount.current({ id: me.id, email: me.email });
      } catch {
        if (live && attempt === generation) {
          onAccount.current(null);
          setLocked(true);
          open("problem", "We couldn't load your profile. Retry or sign out.");
        }
      } finally {
        if (live && attempt === generation) setChecking(false);
      }
    }
    const { data } = client.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        generation++;
        onAccount.current(null);
        setLocked(false);
        setChecking(false);
        dialog.current?.close();
      } else if (session && event !== "INITIAL_SESSION") {
        queueMicrotask(() => {
          if (live) void check();
        });
      }
    });
    async function init() {
      try {
        const pending = finishCallback();
        if (pending) {
          const reset = await pending;
          if (live && !retry) open(reset ? "reset" : "account");
        }
      } catch (err) {
        if (live && !retry)
          open(
            "login",
            err instanceof Error ? err.message : "Please try signing in again.",
          );
      }
      if (live) await check();
    }
    void init();
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, [retry]);

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setNotice("");
    setBusy(true);
    try {
      if (!auth)
        throw Error("Sign-in is unavailable. You can continue as a guest.");
      await task();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    void run(async () => {
      if (!auth) return;
      if (mode === "forgot") {
        const { error } = await auth.resetPasswordForEmail(email, {
          redirectTo: location.origin + "/reset-password",
        });
        if (error) throw error;
        open(
          "waiting",
          "If the account exists, open the reset link in this browser.",
        );
      } else if (mode === "reset") {
        const { error } = await auth.updateUser({ password });
        if (error) throw error;
        open("account", "Password updated.");
      } else {
        const result =
          mode === "register"
            ? await auth.signUp({
                email,
                password,
                options: { emailRedirectTo: location.origin + "/" },
              })
            : await auth.signInWithPassword({ email, password });
        if (result.error) throw result.error;
        if (!result.data.session)
          open(
            "waiting",
            "Open the confirmation link in this browser to finish signing up.",
          );
        else open("account");
      }
    });
  }
  function logout() {
    void run(async () => {
      change(null);
      setLocked(true);
      const { error } = await auth!.signOut({ scope: "local" });
      if (error) {
        open("problem", "Sign-out failed. Please retry.");
        return;
      }
      setLocked(false);
      dialog.current?.close();
    });
  }
  const signing = mode === "login" || mode === "register";
  return (
    <>
      <button
        disabled={checking}
        onClick={() => open(locked ? "problem" : account ? "account" : "login")}
      >
        {account ? (
          <>
            <CircleUserRound />
            Account
          </>
        ) : locked ? (
          "Retry"
        ) : (
          "Sign In"
        )}
      </button>
      <dialog
        ref={dialog}
        className="br-account"
        aria-labelledby="account-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          dialog.current?.querySelector("form")?.reset();
          setNotice("");
          setMode("login");
        }}
      >
        <button
          className="br-close"
          disabled={busy}
          aria-label="Close"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <h2 id="account-title">{titles[mode]}</h2>
        {notice && <p role="status">{notice}</p>}
        {mode === "account" && (
          <p>{account?.email ?? "Loading your profile…"}</p>
        )}
        {signing && (
          <>
            <button
              className="br-google"
              disabled={busy}
              onClick={() => run(startGoogle)}
            >
              Continue with Google
            </button>
            <div className="br-divider">or use email</div>
          </>
        )}
        {(signing || mode === "forgot" || mode === "reset") && (
          <form key={mode} onSubmit={submit}>
            {mode !== "reset" && (
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                />
              </label>
            )}
            {mode !== "forgot" && (
              <label>
                {mode === "reset" ? "New password" : "Password"}
                <input
                  name="password"
                  required
                  type="password"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                />
              </label>
            )}
            {mode === "login" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => open("forgot")}
              >
                Forgot password?
              </button>
            )}
            <button className="primary" disabled={busy}>
              {busy
                ? "Please wait…"
                : mode === "login"
                  ? "Sign in"
                  : mode === "register"
                    ? "Create account"
                    : mode === "forgot"
                      ? "Send reset link"
                      : "Update password"}
            </button>
          </form>
        )}
        {mode === "problem" && (
          <button
            disabled={busy}
            onClick={() => {
              dialog.current?.close();
              setRetry((n) => n + 1);
            }}
          >
            Retry
          </button>
        )}
        {mode === "account" || mode === "problem" ? (
          <>
            {account && (
              <button
                className="primary"
                onClick={() => {
                  dialog.current?.close();
                  guest();
                }}
              >
                Open workspace
              </button>
            )}
            <button disabled={busy} onClick={logout}>
              Sign out
            </button>
          </>
        ) : (
          mode !== "reset" && (
            <>
              <button
                disabled={busy}
                onClick={() => open(mode === "login" ? "register" : "login")}
              >
                {mode === "login" ? "Create an account" : "Back to sign in"}
              </button>
              {!account && (
                <button
                  disabled={busy}
                  onClick={() => {
                    dialog.current?.close();
                    guest();
                  }}
                >
                  Continue as guest
                </button>
              )}
            </>
          )
        )}
      </dialog>
    </>
  );
}
