import { Link } from "react-router-dom";
import { ShieldCheck, CalendarClock, Layers3, Check, Plus } from "lucide-react";
import { Brand, ThemeButton, LockerCard } from "./ui";
import type { Locker } from "@studylocker/shared";

export function Landing() {
  const now = Date.now();
  const examples = [
    ["Machine Learning", 12, 24.6, 1],
    ["Software Testing", 8, 16.2, 3],
    ["Design & Analysis", 6, 8.4, 6],
  ].map(
    ([name, count, size, days], i) =>
      ({
        id: `example-${i}`,
        name: String(name),
        owner_id: "illustration",
        expires_at: new Date(now + Number(days) * 86400000).toISOString(),
        trashed_at: null,
        cleanup_claimed_at: null,
        created_at: new Date(now).toISOString(),
        material_count: Number(count),
        size_bytes: Number(size) * 1024 * 1024,
      }) satisfies Locker,
  );
  return (
    <div className="landing">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="landing-nav">
        <Brand />
        <nav aria-label="Main">
          <a href="#how-it-works">How it works</a>
          <a href="#features">Features</a>
          <a href="#faq">FAQ</a>
        </nav>
        <div className="nav-actions">
          <ThemeButton />
          <Link className="button secondary nav-signin" to="/sign-in">
            Sign in
          </Link>
          <Link className="button" to="/sign-up">
            Get started
          </Link>
        </div>
      </header>
      <main id="main">
        <section className="hero">
          <span className="eyebrow">
            <span className="live-dot" />
            LESS CLUTTER. MORE HEADSPACE.
          </span>
          <h1>
            Your exam ends.
            <br />
            The clutter should, <em>too.</em>
          </h1>
          <p>
            A temporary home for your notes, screenshots, and last-minute saves.
            Organize by subject. Set an expiry. Get back to studying.
          </p>
          <div className="hero-actions">
            <Link className="button" to="/sign-up">
              <Plus size={17} />
              Create your first locker
            </Link>
            <a className="button secondary" href="#how-it-works">
              How it works
            </a>
          </div>
          <ul className="hero-assurances">
            <li>
              <Check size={15} />
              Private by default
            </li>
            <li>
              <Check size={15} />
              Yours until expiry
            </li>
            <li>
              <Check size={15} />
              48 hours to recover
            </li>
          </ul>
        </section>
        <section
          className="product-showcase"
          aria-label="Example StudyLocker interface"
        >
          <div className="showcase-toolbar">
            <Brand />
            <span>YOUR STUDY SPACE</span>
            <span className="showcase-private">
              <ShieldCheck size={14} />
              Private workspace
            </span>
          </div>
          <div className="showcase-content">
            <div className="section-title">
              <div>
                <span className="eyebrow">ONE LESS THING TO ORGANIZE</span>
                <h2>My lockers</h2>
              </div>
              <span className="sample-label">Example lockers</span>
            </div>
            <div className="locker-grid">
              {examples.map((locker) => (
                <LockerCard
                  key={locker.id}
                  locker={locker}
                  now={now}
                  onOpen={() => {
                    window.location.href = "/sign-up";
                  }}
                />
              ))}
            </div>
            <div className="showcase-note">
              <CalendarClock size={16} />
              <span>
                Set an expiry after your exam. We’ll take care of the cleanup.
              </span>
            </div>
          </div>
        </section>
        <section id="how-it-works" className="marketing-section">
          <span className="eyebrow">A SMALL ROUTINE. A CLEARER MIND.</span>
          <h2 className="display-heading">Make room for what’s next.</h2>
          <div className="feature-grid">
            {[
              {
                Icon: Layers3,
                title: "Collect it.",
                copy: "Drop in your PDFs, screenshots, Word documents, and useful links. Give every subject a home.",
              },
              {
                Icon: ShieldCheck,
                title: "Find it.",
                copy: "Keep each subject together, with simple labels and clear previews. Your materials stay private.",
              },
              {
                Icon: CalendarClock,
                title: "Let it go.",
                copy: "Set an expiry after the exam. Recover your locker from Trash within 48 hours if plans change.",
              },
            ].map(({ Icon, title, copy }) => (
              <article className="feature-card" key={title}>
                <Icon size={24} />
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="features" className="marketing-section feature-callout">
          <div>
            <span className="eyebrow">BUILT AROUND THE EXAM</span>
            <h2 className="display-heading">
              Keep the notes.
              <br />
              Lose the mental clutter.
            </h2>
            <p>
              Cheatsheets, PYQs, a screenshot from class, that one useful
              explanation. Everything stays together for as long as you need it.
            </p>
            <Link className="button" to="/sign-up">
              Make your study space
            </Link>
          </div>
          <div className="expiry-example">
            <span className="badge">YOUR NEXT EXAM</span>
            <h3>Machine Learning</h3>
            <p>All your last-minute saves, in one place.</p>
            <div className="expiry-example-date">
              <CalendarClock size={25} />
              <div>
                <strong>Expires after your exam</strong>
                <span>You decide the date and time.</span>
              </div>
            </div>
            <div className="recovery-note">
              <ShieldCheck size={17} />A 48-hour window to change your mind.
            </div>
          </div>
        </section>
        {import.meta.env.VITE_DEMO_VIDEO_URL && (
          <section className="marketing-section">
            <h2 className="display-heading">See your study space in action.</h2>
            <video
              className="demo-video"
              src={import.meta.env.VITE_DEMO_VIDEO_URL}
              controls
              preload="metadata"
              aria-label="StudyLocker demonstration"
            />
          </section>
        )}
        <section id="faq" className="marketing-section faq-section">
          <div>
            <span className="eyebrow">GOOD TO KNOW</span>
            <h2 className="display-heading">
              A few questions,
              <br />
              before you settle in.
            </h2>
          </div>
          <div className="faq-list">
            {[
              [
                "Are my lockers private?",
                "Yes. Your account can access only your own lockers and materials. Sharing is planned for a future release.",
              ],
              [
                "What happens when a locker expires?",
                "It moves to Trash for 48 hours. Restore it with a future expiry before the recovery deadline; otherwise its contents are permanently removed during scheduled cleanup.",
              ],
              [
                "What can I save?",
                "PDFs, Word documents, JPG, PNG, and WebP images, plus links to useful websites or videos. Images and PDFs have previews; Word documents can be downloaded.",
              ],
              [
                "How much space do I get?",
                "Each account has a 100 MB allowance, including items in Trash. Each file can be up to 20 MB.",
              ],
              [
                "Can I give a locker more time?",
                "Yes. Extend its expiry while it is active, or restore it from Trash with a new expiry during the 48-hour recovery window.",
              ],
            ].map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Plus size={17} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="closing-cta">
          <span className="eyebrow">YOUR NEXT EXAM, A LITTLE LIGHTER.</span>
          <h2 className="display-heading">A little space to focus.</h2>
          <Link className="button" to="/sign-up">
            Create your first locker
          </Link>
        </section>
      </main>
      <footer className="landing-footer">
        <Brand />
        <span>Built for the days before an exam.</span>
        <Link to="/sign-in">Your workspace</Link>
      </footer>
    </div>
  );
}
