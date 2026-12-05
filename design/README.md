# StudyLocker design

Direction: Instrument Serif display typography, Manrope interface typography, charcoal and soft white surfaces, muted green accents, and private subject lockers with visible expiry.

The Figma scripts in this directory construct native layers and reusable component instances. `figma-state.json` records returned IDs so work can be resumed without duplicating frames.

## Web design tokens

The app’s theme lives in [`tokens.css`](../apps/web/src/tokens.css). The `:root` values define light mode. When `data-theme="dark"` is active, `data-dark-preset` selects Standard (neutral charcoal), Midnight (navy), or Paper (warm charcoal). System mode follows the operating system and uses the saved preset whenever it resolves to dark. The Appearance swatches use the same palette tokens through `data-dark-preview`. Change the role in this file to update every place that uses it.

| Need                           | Use                                                               |
| ------------------------------ | ----------------------------------------------------------------- |
| Page and card surfaces         | `bg-canvas`, `bg-surface`, `bg-surface-subtle`                    |
| Text and boundaries            | `text-ink`, `text-muted`, `border-line`                           |
| Actions and selection          | `bg-accent text-on-accent`, `bg-accent-subtle text-accent`        |
| Expiry and destructive actions | `bg-warning-subtle text-warning`, `bg-danger text-on-danger`      |
| Type                           | `font-sans`, `font-display`, `text-ui`, `text-caption`            |
| Spacing and shape              | `gap-3`, `p-4`, `min-h-touch`, `rounded-control`, `rounded-panel` |
| Elevation                      | `shadow-raised`, `shadow-dialog`                                  |

Use the utilities in JSX for new UI and the component classes in [`styles.css`](../apps/web/src/styles.css) for existing buttons, fields, cards, and dialogs. In custom CSS, use `var(--sl-…)` for theme roles and `--spacing(n)` for the same spacing scale as Tailwind utilities. For example, `--spacing(4)` and `p-4` both use the same 1rem step.

## Navigation flow

Landing → Clerk sign-in/signup → My Lockers → Create locker → Locker detail → Upload files / Add link → Document preview → Extend expiry → Trash → Restore with a future expiry.

The connected Figma runtime does not expose the Reactions API. Native prototype wiring is outstanding; the screens are editable but are not a wired prototype. The implemented application will provide the interactive flow.
