import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  Link,
  NavLink,
  useLocation,
  useMatch,
  useNavigate,
} from "react-router-dom";
import { UserButton } from "@clerk/react";
import type { Viewer } from "@embedpdf/viewer-react";
import {
  Plus,
  Search,
  Clock3,
  Trash2,
  Settings,
  FolderClosed,
  HardDrive,
  ArrowUpRight,
  Upload,
  Link2,
  Menu,
  Download,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
  RefreshCw,
  X,
} from "lucide-react";
import {
  LABELS,
  MAX_ACCOUNT_BYTES,
  formatBytes,
  isTrashed,
  canRestore,
  recoveryDeadline,
  toLocalInput,
  browserMime,
  uploadSchema,
  type Locker,
  type Material,
  type Label,
} from "@studylocker/shared";
import {
  Brand,
  ThemeButton,
  ThemeSettings,
  Dialog,
  Empty,
  LockerCard,
  MaterialCard,
  dateLabel,
  relativeTime,
  useClock,
} from "./ui";
import { useApi, json, signedUpload, RequestError } from "./api";

const PdfPreview = lazy(() => import("./PdfPreview"));

type Action =
  | {
      kind: "create" | "rename" | "extend" | "restore" | "trash";
      locker?: Locker;
    }
  | { kind: "link" | "edit" | "remove"; material?: Material };
type Task = {
  id: string;
  file: File;
  lockerId: string;
  progress: number;
  status: "uploading" | "done" | "error";
  error?: string;
};
type ListResponse = {
  lockers: Locker[];
  usageBytes: number;
  serverTime: string;
};
export function Workspace() {
  const api = useApi(),
    navigate = useNavigate(),
    match = useMatch("/app/lockers/:lockerId");
  const lockerId = match?.params.lockerId;
  const { pathname: path, hash, key: locationKey } = useLocation();
  const view =
    path === "/app/trash"
      ? "trash"
      : path === "/app/expiring"
        ? "expiring"
        : path === "/app/settings"
          ? "settings"
          : "lockers";
  const [lockers, setLockers] = useState<Locker[]>([]),
    [materials, setMaterials] = useState<Material[]>([]),
    [usage, setUsage] = useState(0),
    [offset, setOffset] = useState(0);
  const now = useClock(offset);
  const [loading, setLoading] = useState(true),
    [materialsLoading, setMaterialsLoading] = useState(false),
    [loadError, setLoadError] = useState(""),
    [materialError, setMaterialError] = useState("");
  const [lockerOrder, setLockerOrder] = useState("recent");
  const [search, setSearch] = useState(""),
    [label, setLabel] = useState(""),
    [type, setType] = useState(""),
    [drawer, setDrawer] = useState(false),
    [action, setAction] = useState<Action | null>(null),
    [preview, setPreview] = useState<Material | null>(null),
    [toast, setToast] = useState(""),
    [tasks, setTasks] = useState<Task[]>([]);
  const [mobile, setMobile] = useState(
    () => matchMedia("(max-width: 700px)").matches,
  );
  useEffect(() => {
    if (
      view !== "settings" ||
      hash !== "#workspace-storage" ||
      loading ||
      loadError
    )
      return;
    const heading = document.getElementById("workspace-storage");
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start" });
  }, [view, hash, locationKey, loading, loadError]);

  const sidebar = useRef<HTMLElement>(null);
  const drawerTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const query = matchMedia("(max-width: 700px)");
    const update = () => {
      setMobile(query.matches);
      if (!query.matches) setDrawer(false);
    };
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!mobile || !drawer) return;
    const panel = sidebar.current;
    if (!panel) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () =>
      Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex="0"]',
        ),
      );
    panel.querySelector<HTMLButtonElement>("button")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setDrawer(false);
      } else if (event.key === "Tab") {
        const items = focusable();
        const first = items[0],
          last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    panel.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      panel.removeEventListener("keydown", onKey);
      drawerTrigger.current?.focus();
    };
  }, [mobile, drawer]);
  const input = useRef<HTMLInputElement>(null),
    listSequence = useRef(0),
    materialSequence = useRef(0);
  const currentLockerId = useRef(lockerId);
  useLayoutEffect(() => {
    currentLockerId.current = lockerId;
    setMaterials([]);
    setMaterialError("");
    setMaterialsLoading(Boolean(lockerId));
    return () => {
      currentLockerId.current = undefined;
    };
  }, [lockerId]);
  const selected = lockers.find((l) => l.id === lockerId);
  const active =
    selected && !isTrashed(selected, now) && !selected.cleanup_claimed_at;
  const errorMessage = (e: unknown) =>
    e instanceof Error ? e.message : "Something went wrong. Please try again.";
  const handleFailure = useCallback(
    (e: unknown) => {
      if (e instanceof RequestError && e.status === 401) navigate("/sign-in");
      setToast(errorMessage(e));
    },
    [navigate],
  );
  const load = useCallback(async () => {
    const sequence = ++listSequence.current;
    try {
      const result = await api<ListResponse>("/lockers");
      if (sequence !== listSequence.current) return;
      setLockers(result.lockers);
      setUsage(result.usageBytes);
      setOffset(Date.parse(result.serverTime) - Date.now());
      setLoadError("");
    } catch (e) {
      if (sequence !== listSequence.current) return;
      setLoadError(errorMessage(e));
      if (e instanceof RequestError && e.status === 401) navigate("/sign-in");
    } finally {
      if (sequence === listSequence.current) setLoading(false);
    }
  }, [api, navigate]);
  const loadMaterials = useCallback(async () => {
    // Uploads can finish after the user has opened a different locker.
    if (!lockerId || currentLockerId.current !== lockerId) return;
    const sequence = ++materialSequence.current;
    const isCurrent = () =>
      currentLockerId.current === lockerId &&
      sequence === materialSequence.current;
    setMaterialsLoading(true);
    try {
      const data = await api<{ materials: Material[] }>(
        `/lockers/${lockerId}/materials`,
      );
      if (isCurrent()) {
        setMaterials(data.materials);
        setMaterialError("");
      }
    } catch (e) {
      if (isCurrent()) {
        setMaterialError(errorMessage(e));
        setMaterials([]);
      }
    } finally {
      if (isCurrent()) setMaterialsLoading(false);
    }
  }, [api, lockerId]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 60000);
    return () => clearInterval(timer);
  }, [load]);
  useEffect(() => {
    setSearch("");
    setLabel("");
    setType("");
    setDrawer(false);
    setPreview(null);
    void loadMaterials();
    return () => {
      materialSequence.current++;
    };
  }, [loadMaterials, view]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 6500);
    return () => clearTimeout(timer);
  }, [toast]);
  async function refreshed() {
    await Promise.all([load(), loadMaterials()]);
  }
  async function download(material: Material) {
    try {
      const { url } = await api<{ url: string }>(
        `/materials/${material.id}/access?download=true`,
      );
      const response = await fetch(url);
      if (!response.ok)
        throw new Error("The download could not start. Please try again.");
      const objectUrl = URL.createObjectURL(await response.blob());
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = material.name;
      document.body.append(a);
      a.click();
      a.remove();
      // Allow the browser time to consume the local download before releasing it.
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch (e) {
      handleFailure(e);
    }
  }
  async function upload(
    file: File,
    targetId: string,
    taskId: string = crypto.randomUUID(),
  ) {
    const mime = browserMime(file.name, file.type);
    setTasks((old) => [
      ...old.filter((t) => t.id !== taskId),
      {
        id: taskId,
        file,
        lockerId: targetId,
        progress: 0,
        status: "uploading",
      },
    ]);
    const update = (changes: Partial<Task>) =>
      setTasks((old) =>
        old.map((t) => (t.id === taskId ? { ...t, ...changes } : t)),
      );
    let reserved: string | undefined;
    try {
      const check = uploadSchema.safeParse({
        name: file.name,
        size: file.size,
        mimeType: mime,
      });
      if (!check.success)
        throw new Error(check.error.issues[0]?.message ?? "Unsupported file.");
      const result = await api<{ material: Material; signedUrl: string }>(
        `/lockers/${targetId}/uploads`,
        json("POST", check.data),
      );
      reserved = result.material.id;
      await signedUpload(result.signedUrl, file, mime, (progress) =>
        update({ progress }),
      );
      await api(`/materials/${reserved}/complete`, json("POST"));
      update({ progress: 100, status: "done" });
      await refreshed();
    } catch (e) {
      if (reserved)
        await api(`/materials/${reserved}`, json("DELETE")).catch(
          () => undefined,
        );
      update({ status: "error", error: errorMessage(e) });
      void load();
    }
  }
  function addFiles(files: FileList | File[] | null) {
    if (!files || !lockerId || !active) return;
    const selectedFiles = Array.from(files),
      target = lockerId;
    // Verify each small batch before reserving more of the account allowance.
    void (async () => {
      for (let index = 0; index < selectedFiles.length; index += 2)
        await Promise.all(
          selectedFiles
            .slice(index, index + 2)
            .map((file) => upload(file, target)),
        );
    })();
    if (input.current) input.current.value = "";
  }
  const activeLockers = lockers.filter((locker) => !isTrashed(locker, now));
  const visibleLockers = (
    view === "trash"
      ? lockers.filter((locker) => isTrashed(locker, now))
      : activeLockers
  )
    .filter(
      (locker) =>
        view !== "expiring" ||
        Date.parse(locker.expires_at) - now <= 48 * 3600000,
    )
    .filter((locker) =>
      locker.name.toLowerCase().includes(search.toLowerCase()),
    );
  if (view === "expiring" || (view === "lockers" && lockerOrder === "expiry")) {
    visibleLockers.sort(
      (a, b) => Date.parse(a.expires_at) - Date.parse(b.expires_at),
    );
  } else if (view === "lockers" && lockerOrder === "name") {
    visibleLockers.sort((a, b) => a.name.localeCompare(b.name));
  }
  const visibleMaterials = materials.filter(
    (m) =>
      m.name.toLowerCase().includes(search.toLowerCase()) &&
      (!label || m.label === label) &&
      (!type ||
        (type === "link"
          ? m.kind === "link"
          : type === "image"
            ? m.mime_type?.startsWith("image/")
            : type === "pdf"
              ? m.mime_type === "application/pdf"
              : m.mime_type?.includes("word"))),
  );
  const soon = activeLockers
    .filter((locker) => Date.parse(locker.expires_at) - now <= 48 * 3600000)
    .sort((a, b) => Date.parse(a.expires_at) - Date.parse(b.expires_at));
  return (
    <div className="workspace">
      <a className="skip-link" href="#workspace-main" inert={mobile && drawer}>
        Skip to content
      </a>
      {mobile && drawer && (
        <button
          className="drawer-shade"
          aria-hidden="true"
          tabIndex={-1}
          onClick={() => setDrawer(false)}
        />
      )}
      <aside
        ref={sidebar}
        id="workspace-navigation"
        className={`sidebar ${drawer ? "drawer-open" : ""}`}
        inert={mobile && !drawer}
        role={mobile && drawer ? "dialog" : undefined}
        aria-modal={mobile && drawer ? true : undefined}
        aria-label={mobile && drawer ? "Workspace navigation" : undefined}
      >
        <div className="sidebar-brand">
          <Brand />
          <button
            className="icon-button mobile-only"
            aria-label="Close navigation"
            onClick={() => setDrawer(false)}
          >
            <X size={20} />
          </button>
        </div>
        <button
          type="button"
          className="button secondary sidebar-create"
          aria-label="New locker from workspace navigation"
          disabled={loading || !!loadError}
          onClick={() => {
            setDrawer(false);
            setAction({ kind: "create" });
          }}
        >
          <Plus size={18} aria-hidden="true" />
          New locker
        </button>
        <nav className="sidebar-links" aria-labelledby="sidebar-workspace">
          <h2 id="sidebar-workspace" className="sidebar-section-label">
            Workspace
          </h2>
          <Link
            to="/app"
            aria-current={
              lockerId ? "location" : view === "lockers" ? "page" : undefined
            }
            onClick={() => setDrawer(false)}
          >
            <FolderClosed size={18} aria-hidden="true" />
            My lockers
          </Link>
          <NavLink end to="/app/expiring" onClick={() => setDrawer(false)}>
            <Clock3 size={18} aria-hidden="true" />
            Expiring soon
            {soon.length > 0 && (
              <>
                <span className="sidebar-count" aria-hidden="true">
                  {soon.length}
                </span>
                <span className="sr-only">
                  , {soon.length} {soon.length === 1 ? "locker" : "lockers"}
                </span>
              </>
            )}
          </NavLink>
          <NavLink end to="/app/trash" onClick={() => setDrawer(false)}>
            <Trash2 size={18} aria-hidden="true" />
            Trash
          </NavLink>
        </nav>
        <div className="sidebar-footer">
          <nav className="sidebar-links" aria-label="Workspace preferences">
            <NavLink end to="/app/settings" onClick={() => setDrawer(false)}>
              <Settings size={18} aria-hidden="true" />
              Settings
            </NavLink>
          </nav>
          {!loading && !loadError && (
            <section
              className="sidebar-storage"
              aria-labelledby="sidebar-storage-title"
            >
              <h2 id="sidebar-storage-title">
                <HardDrive size={16} aria-hidden="true" />
                Storage
              </h2>
              <p>
                <strong>{formatBytes(usage)}</strong> of 100 MB used
              </p>
              <progress
                max={MAX_ACCOUNT_BYTES}
                value={usage}
                aria-label="Account storage usage"
              />
              <Link
                className="sidebar-storage-link"
                to="/app/settings#workspace-storage"
                onClick={() => setDrawer(false)}
              >
                Storage details
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </section>
          )}
        </div>
      </aside>
      <div className="workspace-body" inert={mobile && drawer}>
        <header className="workspace-header">
          <div className="workspace-breadcrumb">
            <button
              className="icon-button mobile-only"
              ref={drawerTrigger}
              aria-controls="workspace-navigation"
              aria-label="Open navigation"
              aria-expanded={drawer}
              onClick={() => setDrawer(true)}
            >
              <Menu size={20} />
            </button>
            <span>Workspace</span>
            {lockerId && (
              <>
                <span>/</span>
                <span>{selected?.name ?? "Locker"}</span>
              </>
            )}
          </div>
          <div className="nav-actions">
            <ThemeButton />
            <UserButton />
          </div>
        </header>
        <main id="workspace-main" className="workspace-main">
          {toast && (
            <div className="toast" role="status">
              {toast}
              <button
                aria-label="Dismiss notification"
                className="icon-button"
                onClick={() => setToast("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {loading ? (
            <div className="loading-state" role="status">
              <LoaderCircle className="spin" />
              Opening your study space…
            </div>
          ) : loadError ? (
            <Empty
              title="Your workspace couldn’t load."
              action={
                <button className="button" onClick={() => void load()}>
                  Try again
                </button>
              }
            >
              {loadError}
            </Empty>
          ) : view === "settings" ? (
            <>
              <div className="page-intro">
                <span className="eyebrow">YOUR STUDY SPACE</span>
                <h1>Make yourself at home.</h1>
                <p>A few preferences for your workspace.</p>
              </div>
              <section className="settings-panel">
                <h2>Appearance</h2>
                <ThemeSettings />
                <hr />
                <h2 id="workspace-storage" tabIndex={-1}>
                  Storage
                </h2>
                <p>{formatBytes(usage)} of 100 MB used</p>
                <progress
                  value={usage}
                  max={MAX_ACCOUNT_BYTES}
                  aria-label="Account storage usage"
                />
                <p className="caption">
                  Each file can be up to 20 MB. Pending uploads reserve 20 MB
                  each until verified. Trash and files awaiting cleanup count
                  toward your allowance; removal can take up to three hours.
                </p>
                <p className="caption">
                  Up to 50 lockers per account, 500 materials in total, and 200
                  materials per locker, including Trash and pending uploads.
                </p>
                <hr />
                <h2>Your account</h2>
                <p>Update your email, password, and active sessions.</p>
                <div className="account-controls">
                  <UserButton showName />
                  <span className="caption">
                    Open your account menu to manage account settings.
                  </span>
                </div>
              </section>
            </>
          ) : lockerId ? (
            <>
              <Link className="back-link" to="/app">
                My lockers
              </Link>
              {!selected ? (
                <Empty
                  title="Locker not found."
                  action={
                    <Link to="/app" className="button">
                      Back to lockers
                    </Link>
                  }
                >
                  This locker may have been removed.
                </Empty>
              ) : !active ? (
                <Empty
                  title="This locker is in Trash."
                  action={
                    <Link to="/app/trash" className="button">
                      View Trash
                    </Link>
                  }
                >
                  Restore it with a future expiry before its recovery deadline
                  to access its contents.
                </Empty>
              ) : (
                <>
                  <div className="page-intro split">
                    <div>
                      <span className="eyebrow">
                        YOUR PRIVATE EXAM WORKSPACE
                      </span>
                      <h1>{selected.name}</h1>
                      <p>
                        {selected.material_count ?? 0} materials ·{" "}
                        {formatBytes(selected.size_bytes ?? 0)}
                      </p>
                    </div>
                    <button
                      className="button secondary"
                      onClick={() =>
                        setAction({ kind: "rename", locker: selected })
                      }
                    >
                      Rename
                    </button>
                  </div>
                  <div
                    className={`expiry-banner ${Date.parse(selected.expires_at) - now > 48 * 3600000 ? "expiry-calm" : ""}`}
                  >
                    <div>
                      <span className="expiry-line">
                        <Clock3 size={17} />
                        Expires in{" "}
                        {relativeTime(Date.parse(selected.expires_at), now)}
                      </span>
                      <p>
                        {dateLabel(selected.expires_at)} ·{" "}
                        {Intl.DateTimeFormat().resolvedOptions().timeZone}
                      </p>
                    </div>
                    <div className="banner-actions">
                      <button
                        className="button secondary"
                        onClick={() =>
                          setAction({ kind: "extend", locker: selected })
                        }
                      >
                        Extend expiry
                      </button>
                      <button
                        className="icon-button"
                        aria-label="Move locker to Trash"
                        onClick={() =>
                          setAction({ kind: "trash", locker: selected })
                        }
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </div>
                  <div className="section-title">
                    <h2>Your materials</h2>
                    <div className="section-actions">
                      <button
                        className="button secondary"
                        onClick={() => setAction({ kind: "link" })}
                      >
                        <Link2 size={17} />
                        Add link
                      </button>
                      <button
                        className="button"
                        onClick={() => input.current?.click()}
                      >
                        <Upload size={17} />
                        Upload files
                      </button>
                    </div>
                  </div>
                  <input
                    ref={input}
                    className="sr-only"
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                    aria-label="Choose study material files"
                    onChange={(e) => addFiles(e.target.files)}
                  />
                  <button
                    className="dropzone"
                    onClick={() => input.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      addFiles(e.dataTransfer.files);
                    }}
                  >
                    <Upload size={24} />
                    <strong>Drop your last-minute saves here</strong>
                    <span>
                      PDF, Word, JPG, PNG, WebP · Up to 20 MB per file
                    </span>
                  </button>
                  <div className="material-toolbar">
                    <label className="search-field">
                      <Search size={18} />
                      <input
                        aria-label="Search material names"
                        placeholder="Search your materials…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </label>
                    <label className="filter-label">
                      <span className="sr-only">Filter by label</span>
                      <select
                        value={label}
                        onChange={(e) => setLabel(e.target.value)}
                      >
                        <option value="">All labels</option>
                        {LABELS.map((l) => (
                          <option key={l}>{l}</option>
                        ))}
                      </select>
                    </label>
                    <label className="filter-label">
                      <span className="sr-only">Filter by file type</span>
                      <select
                        value={type}
                        onChange={(e) => setType(e.target.value)}
                      >
                        <option value="">All types</option>
                        <option value="pdf">PDFs</option>
                        <option value="word">Word</option>
                        <option value="image">Images</option>
                        <option value="link">Links</option>
                      </select>
                    </label>
                  </div>
                  {materialsLoading ? (
                    <div className="loading-state" role="status">
                      <LoaderCircle className="spin" />
                      Getting your materials…
                    </div>
                  ) : materialError ? (
                    <Empty
                      title="Your materials couldn’t load."
                      action={
                        <button
                          className="button secondary"
                          onClick={() => void loadMaterials()}
                        >
                          Try again
                        </button>
                      }
                    >
                      {materialError}
                    </Empty>
                  ) : visibleMaterials.length ? (
                    <div className="material-grid">
                      {visibleMaterials.map((material) => (
                        <MaterialCard
                          key={material.id}
                          material={material}
                          onOpen={() =>
                            material.kind === "link"
                              ? window.open(
                                  material.url!,
                                  "_blank",
                                  "noopener,noreferrer",
                                )
                              : setPreview(material)
                          }
                          onEdit={() => setAction({ kind: "edit", material })}
                          onRemove={() =>
                            setAction({ kind: "remove", material })
                          }
                        />
                      ))}
                    </div>
                  ) : materials.length ? (
                    <Empty
                      title="Nothing matched that search."
                      action={
                        <button
                          className="button secondary"
                          onClick={() => {
                            setSearch("");
                            setLabel("");
                            setType("");
                          }}
                        >
                          Clear filters
                        </button>
                      }
                    >
                      Try a different filename or remove a filter.
                    </Empty>
                  ) : (
                    <Empty
                      title="Your next exam starts here."
                      action={
                        <button
                          className="button"
                          onClick={() => input.current?.click()}
                        >
                          Upload your first file
                        </button>
                      }
                    >
                      Add a PDF, a screenshot, or a useful link. Everything
                      stays together until this locker expires.
                    </Empty>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              {view === "lockers" ? (
                <>
                  <div className="dashboard-heading">
                    <div>
                      <h1>My lockers</h1>
                      <p>Organize your exam materials by subject.</p>
                    </div>
                    <button
                      className="button"
                      onClick={() => setAction({ kind: "create" })}
                    >
                      <Plus size={18} aria-hidden="true" />
                      New locker
                    </button>
                  </div>
                  <section
                    className="dashboard-overview"
                    aria-label="Locker overview"
                  >
                    <div className="overview-item">
                      <FolderClosed size={18} aria-hidden="true" />
                      <span>Active lockers</span>
                      <strong>{activeLockers.length}</strong>
                    </div>
                    <Link className="overview-item" to="/app/expiring">
                      <Clock3 size={18} aria-hidden="true" />
                      <span>Expiring in 48 hours</span>
                      <strong>{soon.length}</strong>
                    </Link>
                    <Link
                      className="overview-item overview-storage"
                      to="/app/settings"
                    >
                      <HardDrive size={18} aria-hidden="true" />
                      <span>Storage used</span>
                      <strong>{formatBytes(usage)}</strong>
                      <span className="caption">
                        of {formatBytes(MAX_ACCOUNT_BYTES)}
                      </span>
                    </Link>
                  </section>
                  {soon[0] && (
                    <div className="dashboard-deadline">
                      <Clock3 size={19} aria-hidden="true" />
                      <div>
                        <strong>{soon[0].name}</strong>
                        <p>
                          Expires in{" "}
                          {relativeTime(Date.parse(soon[0].expires_at), now)} ·{" "}
                          {dateLabel(soon[0].expires_at)}
                        </p>
                      </div>
                      <button
                        className="button secondary"
                        onClick={() =>
                          setAction({ kind: "extend", locker: soon[0] })
                        }
                      >
                        Extend expiry
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="page-intro">
                  <h1>{view === "trash" ? "Trash" : "Expiring soon"}</h1>
                  <p>
                    {view === "trash"
                      ? "Restore a locker within 48 hours of expiry or removal."
                      : "These lockers expire within the next 48 hours."}
                  </p>
                </div>
              )}
              <div className="locker-tools">
                <label className="search-field">
                  <Search size={18} aria-hidden="true" />
                  <input
                    type="search"
                    aria-label="Search locker names"
                    placeholder="Search lockers…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                {view === "lockers" && (
                  <label className="filter-label">
                    <span className="sr-only">Sort lockers</span>
                    <select
                      value={lockerOrder}
                      onChange={(e) => setLockerOrder(e.target.value)}
                    >
                      <option value="recent">Recently created</option>
                      <option value="expiry">Soonest expiry</option>
                      <option value="name">Name (A–Z)</option>
                    </select>
                  </label>
                )}
              </div>
              {visibleLockers.length ? (
                <div className="locker-grid">
                  {visibleLockers.map((locker) =>
                    view === "trash" ? (
                      <article className="trash-card" key={locker.id}>
                        <span className="subject-mark">
                          <Trash2 size={22} />
                        </span>
                        <h3>{locker.name}</h3>
                        <p>
                          {locker.material_count ?? 0} materials ·{" "}
                          {formatBytes(locker.size_bytes ?? 0)}
                        </p>
                        <p className="warning">
                          <Clock3 size={15} />
                          {canRestore(locker, now)
                            ? `Permanently removed in ${relativeTime(recoveryDeadline(locker), now)}`
                            : "Permanent cleanup pending"}
                        </p>
                        <button
                          className="button secondary"
                          disabled={!canRestore(locker, now)}
                          onClick={() => setAction({ kind: "restore", locker })}
                        >
                          Restore locker
                        </button>
                      </article>
                    ) : (
                      <LockerCard
                        key={locker.id}
                        locker={locker}
                        now={now}
                        onOpen={() => navigate(`/app/lockers/${locker.id}`)}
                      />
                    ),
                  )}
                </div>
              ) : (
                <Empty
                  title={
                    search
                      ? "No matching lockers."
                      : view === "trash"
                        ? "Nothing to recover."
                        : view === "expiring"
                          ? "A little breathing room."
                          : "Make room for your next exam."
                  }
                  action={
                    search ? (
                      <button
                        className="button secondary"
                        onClick={() => setSearch("")}
                      >
                        Clear search
                      </button>
                    ) : view === "lockers" ? (
                      <button
                        className="button"
                        onClick={() => setAction({ kind: "create" })}
                      >
                        Create your first locker
                      </button>
                    ) : undefined
                  }
                >
                  {search
                    ? "Try another subject name."
                    : view === "trash"
                      ? "Expired and manually trashed lockers appear here for 48 hours."
                      : view === "expiring"
                        ? "None of your lockers expire within the next 48 hours."
                        : "Create a subject locker, set its expiry, and give your study material a home."}
                </Empty>
              )}
            </>
          )}
        </main>
      </div>
      {tasks.length > 0 && (
        <section className="upload-queue" aria-label="Uploads">
          <div className="section-title">
            <h2>Uploads</h2>
            <button
              className="icon-button"
              aria-label="Dismiss completed uploads"
              onClick={() =>
                setTasks((old) => old.filter((t) => t.status === "uploading"))
              }
            >
              <X size={17} />
            </button>
          </div>
          {tasks.map((task) => (
            <div className="upload-task" key={task.id}>
              <div className="upload-task-title">
                <span>{task.file.name}</span>
                {task.status === "done" ? (
                  <CheckCircle2 size={17} />
                ) : task.status === "error" ? (
                  <AlertCircle size={17} />
                ) : (
                  <span>{task.progress}%</span>
                )}
              </div>
              {task.status === "uploading" && (
                <progress
                  value={task.progress}
                  max={100}
                  aria-label={`Uploading ${task.file.name}`}
                />
              )}
              {task.error && (
                <>
                  <p className="danger">{task.error}</p>
                  <button
                    className="text-button"
                    onClick={() =>
                      void upload(task.file, task.lockerId, task.id)
                    }
                  >
                    <RefreshCw size={13} />
                    Retry
                  </button>
                </>
              )}
            </div>
          ))}
        </section>
      )}
      {action && (
        <ActionDialog
          key={`${action.kind}-${"locker" in action ? action.locker?.id : "material" in action ? action.material?.id : ""}`}
          action={action}
          lockerId={lockerId}
          now={now}
          onClose={() => setAction(null)}
          onDone={async (message, created) => {
            setAction(null);
            setToast(message);
            await refreshed();
            if (created) navigate(`/app/lockers/${created}`);
          }}
        />
      )}
      {preview && (
        <Preview
          key={preview.id}
          material={preview}
          onClose={() => setPreview(null)}
          onDownload={() => void download(preview)}
        />
      )}
    </div>
  );
}

function ActionDialog({
  action,
  lockerId,
  now,
  onClose,
  onDone,
}: {
  action: Action;
  lockerId?: string;
  now: number;
  onClose: () => void;
  onDone: (message: string, created?: string) => Promise<void>;
}) {
  const api = useApi();
  const locker = "locker" in action ? action.locker : undefined,
    material = "material" in action ? action.material : undefined;
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const title = {
    create: "Create locker",
    rename: "Rename locker",
    extend: "Extend expiry",
    restore: "Restore locker",
    trash: "Move locker to Trash?",
    link: "Add a useful link",
    edit: "Edit material",
    remove: "Remove material?",
  }[action.kind];
  const needsName = ["create", "rename", "link", "edit"].includes(action.kind),
    needsDate = ["create", "extend", "restore"].includes(action.kind),
    needsLink =
      action.kind === "link" ||
      (action.kind === "edit" && material?.kind === "link"),
    needsLabel = action.kind === "link" || action.kind === "edit";
  const defaultDate = new Date(
    Math.max(
      now + 7 * 86400000,
      locker ? Date.parse(locker.expires_at) + 86400000 : 0,
    ),
  );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(e.currentTarget),
      name = String(data.get("name") ?? "").trim(),
      label = (data.get("label") || null) as Label | null;
    try {
      let created: string | undefined;
      if (action.kind === "create") {
        const result = await api<Locker>(
          "/lockers",
          json("POST", {
            name,
            expiresAt: new Date(String(data.get("expiry"))).toISOString(),
          }),
        );
        created = result.id;
      } else if (action.kind === "rename")
        await api(`/lockers/${locker!.id}`, json("PATCH", { name }));
      else if (action.kind === "extend" || action.kind === "restore")
        await api(
          `/lockers/${locker!.id}/${action.kind}`,
          json("POST", {
            expiresAt: new Date(String(data.get("expiry"))).toISOString(),
          }),
        );
      else if (action.kind === "trash")
        await api(`/lockers/${locker!.id}/trash`, json("POST"));
      else if (action.kind === "link")
        await api(
          `/lockers/${lockerId}/links`,
          json("POST", { name, url: String(data.get("url")), label }),
        );
      else if (action.kind === "edit")
        await api(
          `/materials/${material!.id}`,
          json("PATCH", {
            name,
            label,
            ...(needsLink ? { url: String(data.get("url")) } : {}),
          }),
        );
      else if (action.kind === "remove")
        await api(`/materials/${material!.id}`, json("DELETE"));
      await onDone(
        action.kind === "remove"
          ? "Material removed."
          : action.kind === "trash"
            ? "Locker moved to Trash for 48 hours."
            : action.kind === "restore"
              ? "Locker restored."
              : "Saved to your study space.",
        created,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={title}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form onSubmit={(e) => void submit(e)} className="dialog-form">
        {needsName && (
          <label>
            {action.kind === "create" || action.kind === "rename"
              ? "Locker name"
              : "Title"}
            <input
              data-dialog-autofocus
              name="name"
              defaultValue={locker?.name ?? material?.name ?? ""}
              placeholder={
                action.kind === "create"
                  ? "e.g. Machine Learning"
                  : "Give it a useful name"
              }
              required
              maxLength={
                action.kind === "create" || action.kind === "rename" ? 80 : 160
              }
            />
          </label>
        )}
        {needsDate && (
          <label>
            {action.kind === "restore" ? "New expiry" : "Expires on"}
            <input
              name="expiry"
              type="datetime-local"
              defaultValue={toLocalInput(defaultDate)}
              min={toLocalInput(new Date(now + 60000))}
              required
            />
            <span className="caption">
              Timezone: {Intl.DateTimeFormat().resolvedOptions().timeZone}. All
              contents inherit this expiry.
            </span>
          </label>
        )}
        {needsLink && (
          <label>
            Website URL
            <input
              name="url"
              type="url"
              defaultValue={material?.url ?? ""}
              placeholder="https://…"
              required
              maxLength={4096}
            />
          </label>
        )}
        {needsLabel && (
          <label>
            Label
            <select name="label" defaultValue={material?.label ?? ""}>
              <option value="">No label</option>
              {LABELS.map((label) => (
                <option key={label}>{label}</option>
              ))}
            </select>
          </label>
        )}
        {action.kind === "restore" && (
          <p className="muted">
            Choose a future expiry to bring {locker?.name} and its materials
            back.
          </p>
        )}
        {action.kind === "trash" && (
          <p className="muted">
            {locker?.name} will stay recoverable in Trash for 48 hours. After
            that, its contents will be permanently removed.
          </p>
        )}
        {action.kind === "remove" && (
          <>
            <p>
              Remove <strong>{material?.name}</strong>?
            </p>
            <p className="danger">
              Individual materials do not go to Trash. This cannot be undone.
            </p>
            <p className="caption">
              Access ends now. Stored bytes can remain in your allowance for up
              to three hours while cleanup becomes safe.
            </p>
          </>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            className="button secondary"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            className={`button ${action.kind === "remove" ? "destructive" : ""}`}
            disabled={busy}
          >
            {busy ? (
              <>
                <LoaderCircle size={16} className="spin" />
                Saving…
              </>
            ) : action.kind === "remove" ? (
              "Remove permanently"
            ) : action.kind === "trash" ? (
              "Move to Trash"
            ) : action.kind === "restore" ? (
              "Restore locker"
            ) : action.kind === "create" ? (
              "Create locker"
            ) : (
              "Save changes"
            )}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
type PreviewState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "image"; url: string }
  | { kind: "pdf"; file: File };

function Preview({
  material,
  onClose,
  onDownload,
}: {
  material: Material;
  onClose: () => void;
  onDownload: () => void;
}) {
  const api = useApi();
  const [preview, setPreview] = useState<PreviewState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const viewer = useRef<Viewer | null>(null);
  const onViewerReady = useCallback((instance: Viewer) => {
    viewer.current = instance;
  }, []);
  const image = !!material.mime_type?.startsWith("image/");
  const pdf = material.mime_type === "application/pdf";

  useEffect(() => {
    if (!image && !pdf) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const { url } = await api<{ url: string }>(
          `/materials/${material.id}/access`,
          { signal },
        );
        if (signal.aborted) return;
        if (image) {
          setPreview({ kind: "image", url });
          return;
        }
        // The signed URL is only needed for this fetch. The viewer takes a local File.
        const response = await fetch(url, { signal });
        if (!response.ok)
          throw new Error(
            "The PDF could not download. Try again to get a fresh preview link.",
          );
        const bytes = await response.blob();
        const name = `${material.name.replace(/\.pdf$/i, "")} - annotated.pdf`;
        if (!signal.aborted)
          setPreview({
            kind: "pdf",
            file: new File([bytes], name, { type: "application/pdf" }),
          });
      } catch (error) {
        if (!signal.aborted)
          setPreview({
            kind: "error",
            message:
              error instanceof RequestError
                ? error.message
                : "The file could not load. Try again to get a fresh preview link.",
          });
      }
    }
    void load();
    return () => controller.abort();
  }, [api, material.id, material.name, image, pdf, attempt]);

  function close() {
    if (
      viewer.current?.documents.get()?.hasUnsavedChanges &&
      !window.confirm("Discard your unsaved PDF annotations?")
    )
      return;
    onClose();
  }

  return (
    <Dialog
      title={material.name}
      onClose={close}
      wide
      className={pdf ? "dialog-pdf" : undefined}
    >
      <div className="preview-toolbar">
        <span className="caption">
          {formatBytes(material.size_bytes)}
          {material.label ? ` · ${material.label}` : ""}
        </span>
        <button className="button secondary" onClick={onDownload}>
          <Download size={16} aria-hidden="true" />
          {pdf ? "Download original" : "Download"}
        </button>
      </div>
      {pdf && (
        <p className="caption pdf-save-note">
          Use Download annotated copy in the viewer to keep your changes.
        </p>
      )}
      {preview.kind === "error" ? (
        <Empty
          title="Preview unavailable."
          action={
            <button
              className="button secondary"
              onClick={() => {
                setPreview({ kind: "loading" });
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </button>
          }
        >
          {preview.message}
        </Empty>
      ) : preview.kind === "image" ? (
        <img
          className="image-preview"
          src={preview.url}
          alt={material.name}
          onError={() =>
            setPreview({
              kind: "error",
              message:
                "The image could not load. Try again to get a fresh preview link.",
            })
          }
        />
      ) : preview.kind === "pdf" ? (
        <Suspense
          fallback={
            <div className="loading-state" role="status">
              Opening PDF reader…
            </div>
          }
        >
          <PdfPreview file={preview.file} onReady={onViewerReady} />
        </Suspense>
      ) : image || pdf ? (
        <div className="loading-state" role="status">
          <LoaderCircle className="spin" aria-hidden="true" />
          Loading preview…
        </div>
      ) : (
        <Empty
          title="Ready to download."
          action={
            <button className="button" onClick={onDownload}>
              <ExternalLink size={16} aria-hidden="true" />
              Download Word document
            </button>
          }
        >
          Word documents open in the document editor on your device.
        </Empty>
      )}
    </Dialog>
  );
}
