import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import {
  ArrowRight,
  ArrowUp,
  CalendarClock,
  Check,
  Clock3,
  Download,
  FileText,
  FolderClosed,
  Highlighter as HighlighterIcon,
  Layers3,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Brand, ThemeButton } from "./ui";
import { darkPresets, useTheme } from "./theme";
import { Highlighter } from "./Highlighter";
import footerArtwork from "./assets/footer-green-ridges.webp";

const sampleLockers = [
  { initials: "ML", name: "Machine Learning", count: 8, expiry: "In 1 day" },
  { initials: "ST", name: "Software Testing", count: 5, expiry: "In 4 days" },
];

function DashboardExample() {
  return (
    <figure className="landing-preview" aria-label="Example locker dashboard">
      <figcaption className="landing-preview-bar">
        <span>
          <FolderClosed size={16} aria-hidden="true" /> Example workspace
        </span>
        <span className="landing-preview-private">
          <ShieldCheck size={15} aria-hidden="true" /> Private
        </span>
      </figcaption>
      <div className="landing-preview-layout">
        <div className="landing-preview-sidebar" aria-hidden="true">
          <span className="landing-preview-current">
            <FolderClosed size={15} /> My lockers
          </span>
          <span>
            <Clock3 size={15} /> Expiring soon
          </span>
          <span>
            <Trash2 size={15} /> Trash
          </span>
        </div>
        <div className="landing-preview-content">
          <h2>My lockers</h2>
          <dl className="landing-preview-metrics">
            <div>
              <dt>Active</dt>
              <dd>2</dd>
            </div>
            <div>
              <dt>Expiring soon</dt>
              <dd>1</dd>
            </div>
            <div>
              <dt>Storage</dt>
              <dd>18 MB</dd>
            </div>
          </dl>
          <div className="landing-preview-deadline">
            <Clock3 size={15} aria-hidden="true" />
            Machine Learning expires tomorrow
          </div>
          <ul className="landing-preview-lockers">
            {sampleLockers.map(({ initials, name, count, expiry }) => (
              <li key={name}>
                <span className="landing-preview-initials" aria-hidden="true">
                  {initials}
                </span>
                <span>
                  <strong>{name}</strong>
                  <span className="caption">{count} materials</span>
                </span>
                <span className="caption landing-preview-expiry">{expiry}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </figure>
  );
}

function PdfExample() {
  return (
    <figure
      className="landing-preview landing-pdf-example"
      aria-label="Example PDF annotation"
      data-landing-reveal
    >
      <figcaption className="landing-preview-bar">
        <span>
          <FileText size={16} aria-hidden="true" /> Revision notes.pdf
        </span>
        <span>Page 1 of 3</span>
      </figcaption>
      <div className="landing-pdf-desk">
        <div className="landing-pdf-paper">
          <span className="landing-pdf-topic">Machine Learning</span>
          <h3>Precision and recall</h3>
          <p className="landing-pdf-passage">
            <Highlighter color="var(--pdf-mark)" delay={220}>
              Precision measures how many positive predictions were correct.
            </Highlighter>
          </p>
          <p>Recall measures how many actual positives the model found.</p>
          <div className="landing-pdf-note">
            <HighlighterIcon size={15} aria-hidden="true" />
            Review these together before the exam.
          </div>
        </div>
      </div>
    </figure>
  );
}

function ThemeShowcase() {
  const { isDark, darkPreset, setDarkPreset, setMode } = useTheme();

  return (
    <section
      className="marketing-section landing-themes"
      id="themes"
      aria-labelledby="landing-themes-title"
    >
      <div>
        <h2
          id="landing-themes-title"
          className="display-heading"
          data-landing-reveal="text"
        >
          Find your study light.
        </h2>
        <p data-landing-reveal>
          Try a dark palette here. Your choice carries into the workspace.
        </p>
      </div>
      <div
        className="landing-theme-list"
        role="group"
        aria-label="Try a dark theme"
        data-landing-reveal
      >
        {darkPresets.map(({ value, label, description }) => (
          <button
            className="landing-theme-option"
            type="button"
            aria-pressed={isDark && darkPreset === value}
            onClick={() => {
              setDarkPreset(value);
              setMode("dark");
            }}
            key={value}
          >
            <span
              className="landing-theme-sample"
              data-dark-preview={value}
              aria-hidden="true"
            >
              <span className="landing-theme-sidebar" />
              <span className="landing-theme-window">
                <span />
                <span />
              </span>
            </span>
            <strong>{label}</strong>
            <span className="caption">{description}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

const studySteps = [
  {
    Icon: Layers3,
    title: "Collect by subject",
    copy: "Add PDFs, screenshots, Word documents, and links to private subject lockers.",
  },
  {
    Icon: Search,
    title: "Find what you need",
    copy: "Search locker names, sort by expiry, and filter materials by type or label. See what’s expiring soon in the sidebar.",
  },
  {
    Icon: CalendarClock,
    title: "Set a deadline",
    copy: "Choose an expiry for each locker. Extend it if plans change, or restore it from Trash within 48 hours.",
  },
];

const questions = [
  [
    "Can I mark up a PDF?",
    "Yes. Highlight selectable text, draw on a scanned page, add notes, and mark important areas with shapes or arrows.",
  ],
  [
    "How do I keep my annotations?",
    "Choose Download annotated copy in the PDF viewer before closing it. Download original gives you the uploaded PDF. The locker keeps the original file.",
  ],
  [
    "What can I save?",
    "You can upload PDFs, Word documents, and JPG, PNG, or WebP images, or save links. PDFs and images open in a preview. Word documents open in your own reader after download.",
  ],
  [
    "Are my lockers private?",
    "Yes. You sign in to access your own lockers and materials.",
  ],
  [
    "What happens when a locker expires?",
    "It moves to Trash. Restore it with a new expiry within 48 hours. When the recovery window ends, the locker is queued for permanent cleanup.",
  ],
  [
    "How much space do I get?",
    "Each account has 100 MB of storage, including items in Trash. Each file can be up to 20 MB.",
  ],
];

function LandingFooter() {
  return (
    <footer className="landing-footer" aria-labelledby="landing-footer-title">
      <div className="landing-footer-content">
        <div className="landing-footer-intro">
          <Brand />
          <h2
            id="landing-footer-title"
            className="display-heading"
            data-landing-reveal="text"
          >
            Ready for your next exam?
          </h2>
          <Link className="button landing-footer-cta" to="/sign-up">
            Create your first locker
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
        <div className="landing-footer-links">
          <nav aria-labelledby="landing-footer-explore">
            <h3 id="landing-footer-explore">Explore</h3>
            <ul>
              <li>
                <a href="#features">PDF tools</a>
              </li>
              <li>
                <a href="#how-it-works">How it works</a>
              </li>
              <li>
                <a href="#themes">Themes</a>
              </li>
              <li>
                <a href="#faq">FAQ</a>
              </li>
            </ul>
          </nav>
          <nav aria-labelledby="landing-footer-account">
            <h3 id="landing-footer-account">Account</h3>
            <ul>
              <li>
                <Link to="/sign-in">Sign in</Link>
              </li>
              <li>
                <Link to="/app">Your workspace</Link>
              </li>
            </ul>
          </nav>
        </div>
      </div>

      <div className="landing-footer-landscape" aria-hidden="true">
        {/* Cropped from Halftone Wonders #3, https://backgrounds.supply/freebies/halftone-backgrounds */}
        <img
          src={footerArtwork}
          alt=""
          width="1200"
          height="410"
          loading="lazy"
          decoding="async"
        />
      </div>

      <div className="landing-footer-end">
        <span>© {new Date().getFullYear()} StudyLocker</span>
        <a href="#landing-top">
          Back to top <ArrowUp size={16} aria-hidden="true" />
        </a>
      </div>
    </footer>
  );
}

export function Landing() {
  const landingRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const lenis = new Lenis({ autoRaf: true, anchors: true });
    return () => lenis.destroy();
  }, []);

  useEffect(() => {
    const landing = landingRef.current;
    if (!landing || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) {
          target.classList.add("is-revealed");
          observer.unobserve(target);
        }
      }
    });

    landing.classList.add("has-landing-reveals");
    landing.querySelectorAll("[data-landing-reveal]").forEach((element) => {
      observer.observe(element);
    });

    return () => {
      observer.disconnect();
      landing.classList.remove("has-landing-reveals");
    };
  }, []);

  return (
    <div className="landing" ref={landingRef}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header id="landing-top" className="landing-nav" tabIndex={-1}>
        <Brand />
        <nav aria-label="Main">
          <a href="#features">PDF tools</a>
          <a href="#how-it-works">How it works</a>
          <a href="#themes">Themes</a>
          <a href="#faq">FAQ</a>
        </nav>
        <div className="nav-actions">
          <ThemeButton />
          <Link className="button secondary nav-signin" to="/sign-in">
            Sign in
          </Link>
          <Link className="button nav-signup" to="/sign-up">
            Get started
          </Link>
        </div>
      </header>
      <main id="main">
        <section className="hero" aria-labelledby="landing-title">
          <div>
            <h1 id="landing-title">
              Keep your exam prep{" "}
              <em>
                <Highlighter
                  action="underline"
                  color="var(--sl-accent)"
                  strokeWidth={3}
                  delay={450}
                >
                  together.
                </Highlighter>
              </em>
            </h1>
            <p className="hero-copy">
              Save notes, screenshots, and links in private subject lockers.
              Mark up PDFs as you revise and set a date for each locker to
              expire.
            </p>
            <div className="hero-actions">
              <Link className="button" to="/sign-up">
                Create your first locker{" "}
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <a className="button secondary" href="#features">
                See PDF tools
              </a>
            </div>
            <ul className="hero-assurances">
              <li>
                <Check size={16} aria-hidden="true" /> Private lockers
              </li>
              <li>
                <Check size={16} aria-hidden="true" /> 48-hour Trash recovery
              </li>
            </ul>
          </div>
          <DashboardExample />
        </section>

        <section
          id="features"
          className="marketing-section feature-callout"
          aria-labelledby="landing-pdf-title"
        >
          <div>
            <h2
              id="landing-pdf-title"
              className="display-heading"
              data-landing-reveal="text"
            >
              Mark up PDFs as you study.
            </h2>
            <p data-landing-reveal>
              Read and annotate your PDFs without leaving the locker.
            </p>
            <ul className="landing-pdf-features" data-landing-reveal>
              <li>
                <Search size={19} aria-hidden="true" /> Find a passage, jump to
                a page, or zoom in.
              </li>
              <li>
                <HighlighterIcon size={19} aria-hidden="true" /> Highlight text,
                draw on scans, and add notes, arrows, or shapes.
              </li>
              <li>
                <Download size={19} aria-hidden="true" /> Download an annotated
                copy and keep the original in your locker.
              </li>
            </ul>
          </div>
          <PdfExample />
        </section>

        <section
          id="how-it-works"
          className="marketing-section"
          aria-labelledby="landing-workflow-title"
        >
          <h2
            id="landing-workflow-title"
            className="display-heading"
            data-landing-reveal="text"
          >
            From first upload to final revision.
          </h2>
          <div className="feature-grid">
            {studySteps.map(({ Icon, title, copy }) => (
              <article className="feature-card" data-landing-reveal key={title}>
                <Icon size={23} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </section>

        <ThemeShowcase />

        {import.meta.env.VITE_DEMO_VIDEO_URL && (
          <section className="marketing-section">
            <h2 className="display-heading" data-landing-reveal="text">
              See StudyLocker in action.
            </h2>
            <video
              className="demo-video"
              src={import.meta.env.VITE_DEMO_VIDEO_URL}
              controls
              preload="metadata"
              aria-label="StudyLocker demonstration"
            />
          </section>
        )}

        <section
          id="faq"
          className="marketing-section faq-section"
          aria-labelledby="landing-faq-title"
        >
          <h2
            id="landing-faq-title"
            className="display-heading"
            data-landing-reveal="text"
          >
            Common questions
          </h2>
          <div className="faq-list" data-landing-reveal>
            {questions.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <Plus size={17} aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}
