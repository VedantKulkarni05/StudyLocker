import { BrowserRouter, Routes, Route, Navigate, Link } from "react-router-dom";
import { lazy, Suspense } from "react";
import { SignIn, SignUp, useAuth } from "@clerk/react";
import { Brand, ThemeButton, Empty } from "./ui";
import { Landing } from "./Landing";
const Workspace = lazy(() =>
  import("./Workspace").then((module) => ({ default: module.Workspace })),
);

function Protected() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded)
    return (
      <div className="loading-state" role="status">
        Opening your study space…
      </div>
    );
  return isSignedIn ? (
    <Suspense
      fallback={
        <div className="loading-state" role="status">
          Opening your study space…
        </div>
      }
    >
      <Workspace />
    </Suspense>
  ) : (
    <Navigate to="/sign-in" replace />
  );
}
function Setup() {
  return (
    <div className="auth-page">
      <Brand />
      <Empty title="Your study space is being prepared.">
        Authentication is not configured yet. If you are setting up this
        project, follow the environment setup in the README.
      </Empty>
      <Link className="button secondary" to="/">
        Back to home
      </Link>
    </div>
  );
}
function AuthPage({ signup = false }: { signup?: boolean }) {
  return (
    <div className="auth-page">
      <div className="auth-page-top">
        <Brand />
        <ThemeButton />
      </div>
      <div className="auth-intro">
        <span className="eyebrow">YOUR NOTES. YOUR SPACE.</span>
        <h1>
          {signup
            ? "A fresh start for your next exam."
            : "Welcome back to your study space."}
        </h1>
        <p>
          Keep your last-minute saves together, until you’re ready to let them
          go.
        </p>
      </div>
      {signup ? (
        <SignUp
          routing="path"
          path="/sign-up"
          signInUrl="/sign-in"
          forceRedirectUrl="/app"
        />
      ) : (
        <SignIn
          routing="path"
          path="/sign-in"
          signUpUrl="/sign-up"
          forceRedirectUrl="/app"
        />
      )}
      <Link className="back-link" to="/">
        Back to home
      </Link>
    </div>
  );
}
export function App({ authConfigured }: { authConfigured: boolean }) {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route
          path="/sign-in/*"
          element={authConfigured ? <AuthPage /> : <Setup />}
        />
        <Route
          path="/sign-up/*"
          element={authConfigured ? <AuthPage signup /> : <Setup />}
        />
        <Route
          path="/app/*"
          element={authConfigured ? <Protected /> : <Setup />}
        />
        <Route
          path="*"
          element={
            <div className="auth-page">
              <Brand />
              <Empty
                title="This page wandered off."
                action={
                  <Link className="button" to="/">
                    Back to home
                  </Link>
                }
              >
                Your study space is still right where you left it.
              </Empty>
            </div>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
