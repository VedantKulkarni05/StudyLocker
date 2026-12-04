# StudyLocker design

Direction: Instrument Serif display typography, Manrope interface typography, charcoal and soft white surfaces, muted green accents, and private subject lockers with visible expiry.

The Figma scripts in this directory construct native layers and reusable component instances. `figma-state.json` records returned IDs so work can be resumed without duplicating frames.

## Navigation flow

Landing → Clerk sign-in/signup → My Lockers → Create locker → Locker detail → Upload files / Add link → Document preview → Extend expiry → Trash → Restore with a future expiry.

The connected Figma runtime does not expose the Reactions API. Native prototype wiring is outstanding; the screens are editable but are not a wired prototype. The implemented application will provide the interactive flow.
