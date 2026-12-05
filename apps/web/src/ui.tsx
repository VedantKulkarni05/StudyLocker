import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  Moon,
  Sun,
  X,
  FolderClosed,
  Clock3,
  FileText,
  Image as ImageIcon,
  Link2,
} from "lucide-react";
import { formatBytes, type Locker, type Material } from "@studylocker/shared";
import { colorModes, darkPresets, useTheme } from "./theme";

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="StudyLocker home">
      <span className="brand-mark">
        <FolderClosed size={20} />
      </span>
      <span>
        studylocker<span className="text-accent">.</span>
      </span>
    </Link>
  );
}
export function ThemeButton() {
  const { isDark, setMode } = useTheme();
  return (
    <button
      className="icon-button"
      aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
      onClick={() => setMode(isDark ? "light" : "dark")}
    >
      {isDark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}
export function ThemeSettings() {
  const { mode, setMode, darkPreset, setDarkPreset } = useTheme();
  return (
    <>
      <div className="theme-options" role="group" aria-label="Color mode">
        {colorModes.map(({ value, label }) => (
          <button
            key={value}
            className={`button ${mode === value ? "" : "secondary"}`}
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <fieldset
        className="dark-theme-options"
        aria-describedby="dark-theme-help"
      >
        <legend>Dark theme</legend>
        <p id="dark-theme-help">
          Used in Dark mode and when your system uses dark mode.
        </p>
        <div className="dark-theme-grid">
          {darkPresets.map(({ value, label, description }) => (
            <label key={value} className="dark-theme-option">
              <input
                type="radio"
                name="dark-theme"
                value={value}
                checked={darkPreset === value}
                onChange={() => setDarkPreset(value)}
                aria-label={label}
              />
              <span
                className="dark-theme-swatch"
                data-dark-preview={value}
                aria-hidden="true"
              >
                <span className="dark-theme-swatch-panel">
                  <span />
                  <span />
                </span>
              </span>
              <span className="dark-theme-option-copy">
                <strong>{label}</strong>
                <span>{description}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
export function useClock(offset = 0) {
  const [now, setNow] = useState(Date.now() + offset);
  useEffect(() => {
    setNow(Date.now() + offset);
    const id = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(id);
  }, [offset]);
  return now;
}
export function relativeTime(timestamp: number, now = Date.now()) {
  const remaining = timestamp - now;
  if (remaining <= 0) return "Expired";
  if (remaining < 3600000) return "less than an hour";
  const hours = Math.ceil(remaining / 3600000),
    days = Math.ceil(hours / 24);
  return hours < 24 ? `${hours} hours` : `${days} day${days === 1 ? "" : "s"}`;
}
export function dateLabel(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
export function LockerCard({
  locker,
  now,
  onOpen,
}: {
  locker: Locker;
  now: number;
  onOpen: () => void;
}) {
  const soon = Date.parse(locker.expires_at) - now <= 48 * 3600000;
  return (
    <button className="locker-card" onClick={onOpen}>
      <span className="subject-mark">
        {locker.name
          .split(/\s+/)
          .map((s) => s[0])
          .join("")
          .slice(0, 2)
          .toUpperCase()}
      </span>
      <h3>{locker.name}</h3>
      <p>
        {locker.material_count ?? 0} materials <span aria-hidden="true">·</span>{" "}
        {formatBytes(locker.size_bytes ?? 0)}
      </p>
      <span className={`expiry-line ${soon ? "warning" : ""}`}>
        <Clock3 size={15} />
        Expires in {relativeTime(Date.parse(locker.expires_at), now)}
      </span>
      <span className="card-caption">{dateLabel(locker.expires_at)}</span>
    </button>
  );
}
export function MaterialCard({
  material,
  onOpen,
  onEdit,
  onRemove,
}: {
  material: Material;
  onOpen: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const isImage = material.mime_type?.startsWith("image/");
  const Icon =
    material.kind === "link" ? Link2 : isImage ? ImageIcon : FileText;
  return (
    <article className="material-card">
      <button
        className="material-open"
        onClick={onOpen}
        aria-label={`Open ${material.name}`}
      >
        <div
          className={`file-cover ${material.kind === "link" ? "link-cover" : ""}`}
        >
          <span className="file-cover-type">
            <Icon size={18} />
            {material.kind === "link"
              ? "SAVED RESOURCE"
              : isImage
                ? "IMAGE"
                : material.mime_type === "application/pdf"
                  ? "PDF DOCUMENT"
                  : "WORD DOCUMENT"}
          </span>
          <span className="file-cover-title">
            {material.name.replace(/\.[^.]+$/, "")}
          </span>
          <span className="paper-lines" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        </div>
        <div className="material-info">
          <h3>{material.name}</h3>
          <p>
            {material.kind === "link"
              ? new URL(material.url!).hostname
              : formatBytes(material.size_bytes)}
          </p>
          {material.label && <span className="badge">{material.label}</span>}
        </div>
      </button>
      <div className="material-actions">
        <button onClick={onEdit} className="text-button">
          Edit
        </button>
        <button onClick={onRemove} className="text-button danger">
          Remove
        </button>
      </div>
    </article>
  );
}
export function Dialog({
  title,
  children,
  onClose,
  wide = false,
  className,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>("[data-dialog-autofocus]")?.focus();
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={["dialog", wide && "dialog-wide", className]
        .filter(Boolean)
        .join(" ")}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog-head">
        <h2 id="dialog-title">{title}</h2>
        <button
          onClick={onClose}
          className="icon-button"
          aria-label="Close dialog"
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Empty({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-mark">
        <FolderClosed size={28} />
      </span>
      <h2>{title}</h2>
      <p>{children}</p>
      {action}
    </div>
  );
}
