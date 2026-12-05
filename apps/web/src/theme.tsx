import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";

export const colorModes = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
] as const;

export const darkPresets = [
  { value: "standard", label: "Standard", description: "Neutral charcoal" },
  { value: "midnight", label: "Midnight", description: "Deep navy" },
  { value: "paper", label: "Paper", description: "Warm charcoal" },
] as const;

type ColorMode = (typeof colorModes)[number]["value"];
type DarkPreset = (typeof darkPresets)[number]["value"];

const modeKey = "studylocker-theme";
const presetKey = "studylocker-dark-preset";
const systemDark = "(prefers-color-scheme: dark)";

const ThemeContext = createContext<{
  mode: ColorMode;
  darkPreset: DarkPreset;
  isDark: boolean;
  setMode: (mode: ColorMode) => void;
  setDarkPreset: (preset: DarkPreset) => void;
} | null>(null);

function readPreference(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function savePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The choice still applies for this visit when storage is unavailable.
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ColorMode>(() => {
    const saved = readPreference(modeKey);
    return colorModes.find(({ value }) => value === saved)?.value ?? "system";
  });
  const [darkPreset, setDarkPreset] = useState<DarkPreset>(() => {
    const saved = readPreference(presetKey);
    return (
      darkPresets.find(({ value }) => value === saved)?.value ?? "standard"
    );
  });
  const [systemIsDark, setSystemIsDark] = useState(
    () => window.matchMedia(systemDark).matches,
  );
  const isDark = mode === "dark" || (mode === "system" && systemIsDark);

  useEffect(() => {
    const query = window.matchMedia(systemDark);
    const update = () => setSystemIsDark(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = isDark ? "dark" : "light";
    root.dataset.darkPreset = darkPreset;
    const canvas = getComputedStyle(root)
      .getPropertyValue("--sl-canvas")
      .trim();
    if (canvas)
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", canvas);
  }, [darkPreset, isDark]);

  return (
    <ThemeContext.Provider
      value={{
        mode,
        darkPreset,
        isDark,
        setMode(next) {
          setMode(next);
          savePreference(modeKey, next);
        },
        setDarkPreset(next) {
          setDarkPreset(next);
          savePreference(presetKey, next);
        },
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("ThemeProvider is required to use the theme.");
  return theme;
}
