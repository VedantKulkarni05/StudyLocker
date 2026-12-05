import React from "react";
import ReactDOM from "react-dom/client";
import { ClerkProvider } from "@clerk/react";
import "@fontsource/manrope/latin-400.css";
import "@fontsource/manrope/latin-500.css";
import "@fontsource/manrope/latin-600.css";
import "@fontsource/manrope/latin-700.css";
import "@fontsource/instrument-serif/latin-400.css";
import { App } from "./App";
import { ThemeProvider } from "./theme";
import "./styles.css";

const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
const content = <App authConfigured={!!key} />;
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider>
      {key ? (
        <ClerkProvider
          publishableKey={key}
          signInUrl="/sign-in"
          signUpUrl="/sign-up"
          signInFallbackRedirectUrl="/app"
          signUpFallbackRedirectUrl="/app"
        >
          {content}
        </ClerkProvider>
      ) : (
        content
      )}
    </ThemeProvider>
  </React.StrictMode>,
);
