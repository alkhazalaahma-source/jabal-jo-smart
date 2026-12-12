# JABAL accessibility review

## Summary
**3 critical issue groups**, plus the warnings and best-practice gaps below. No application code, data, permissions, or design was changed.

Reviewed 29 public page paths at 440 × 807, the home page at 1280 × 1800, registration, the mobile navigation, and the cart drawer using Chromium and axe-core 4.10.3. Findings below combine browser evidence and source inspection; this is not a claim of complete WCAG compliance.

## Critical — blocks users

### 1. Form fields have visible labels that are not associated with their inputs
**Affected files/components:**
- `src/routes/auth.tsx` — AuthPage: two login fields and four registration fields; also the MFA code field in source.
- `src/routes/contact.tsx` — Contact: five fields.
- `src/routes/inspection.tsx` — InspectionPage: seven fields reported by axe; other placeholder-only fields also need proper labels.
- `src/routes/rfq.tsx` — RFQ form: seven input/textarea fields.
- `src/routes/profile.tsx` — Profile form: four fields visible in the visitor-rendered page.
- `src/routes/complaints.tsx` — complaint form: five fields.
- `src/routes/pricing.tsx` — pricing form: area and floor inputs.
- `src/routes/referral.tsx` — Referral: referral code and URL inputs.

**Impact:** screen-reader users cannot reliably identify what information a field requests. A nearby `<Label>` without `htmlFor` is not an accessible association. Axe reported **38 input/textarea instances** across these page states. Fields named only by placeholder were not included in that number.

**Proposed fix:** associate existing bilingual visible labels with unique input IDs, including password inputs; provide explicit names for code and read-only fields. Preserve validation and submission behavior.

### 2. Selectors and an icon-only button lack accessible names
**Affected files/components:**
- `src/routes/marketplace.tsx` — sorting selector.
- `src/routes/inspection.tsx` — project type and preferred-time selectors.
- `src/routes/pricing.tsx` — project-type and finish-level selectors.
- `src/routes/rfq.tsx` — unit selector.
- `src/routes/referral.tsx` — copy-code button.
- `src/components/Header.tsx` — signed-in account icon button has no explicit name in source; this state was not exercised.

**Impact:** screen readers announce an unidentified button or selector. Axe reported **7 controls** in the exercised states.

**Proposed fix:** connect selectors to existing labels and give icon-only buttons descriptive Arabic/English `aria-label` values; retain existing Radix controls.

### 3. Marketplace category filters cannot be operated by keyboard
**Affected file/component:** `src/routes/marketplace.tsx` — Marketplace category badges.

**Evidence:** all 13 rendered filters were `<div>` elements with click handlers, without a role or keyboard tab stop.

**Impact:** keyboard-only users cannot focus or activate category filters.

**Proposed fix:** use existing Button controls with a programmatic selected state, preserving category filtering and appearance.

## Warnings — degrades the experience

1. **Mobile content is clipped.** `src/routes/index.tsx` — Home: page scroll width was **503px at a 440px viewport**; screenshots show the heading, search field and header logo clipped on the right. This obstructs reading and navigation for mobile and zoom users. Investigate the overflowing child rather than merely hiding overflow.
2. **Insufficient contrast in light mode.** `src/routes/index.tsx`, `src/components/ProductCard.tsx`, `src/routes/ai-chat.tsx`, and `src/styles.css`: after animations settled, the home page had nine contrast failures. The “View all” link measured **2.70:1** (requires 4.5:1); product prices measured **2.78:1** (requires 3:1 for this large bold text). The AI badge also failed in a light-mode run. Low-vision users may struggle to read these. The settled dark-mode home check passed; initial animated-card failures were discarded as transient results.
3. **Touch targets are small.** `src/components/Header.tsx` and `src/components/MiniCart.tsx`: primary header icon buttons are **36 × 36px**, below the review's 44 × 44px mobile target. Mini-cart quantity/removal buttons use 28 × 28px classes; `LocationBanner.tsx` has an icon-sized close target. This increases accidental taps for users with motor impairments.
4. **Heading hierarchy skips levels.** `src/components/Footer.tsx` — Footer starts at `<h4>` on pages whose content ends at `<h1>` or `<h2>`; repeated axe warnings affect numerous pages. Some empty or checking states in cart, reset-password and dashboard have no `<h1>`. Screen-reader heading navigation loses clear structure.
5. **Reduced motion is not honored for custom animation.** `src/styles.css`, `src/components/Layout.tsx`, `src/routes/index.tsx`: with `prefers-reduced-motion: reduce`, the pulse animation still ran (`animationName: pulse-soft`). Fade and lift effects likewise lack a custom reduced-motion override. This can affect vestibular-sensitive users.
6. **Search removes its visible keyboard focus ring.** `src/routes/index.tsx` — Home search uses `focus-visible:ring-0` together with the Input primitive's removed outline. Keyboard users can lose track of focus.
7. **Autofocus outside a dialog.** `src/routes/auth.tsx` — MFA code input uses `autoFocus`; identified in source, not through an MFA session. This can unexpectedly move screen-reader focus and open the mobile keyboard.

## Info — best practice

- **Mobile-menu dismissal:** `src/components/Header.tsx` — Escape left `aria-expanded="true"`. This is not a focus trap: it is an in-flow navigation disclosure. Escape dismissal and a controlled-region association would improve usability.
- **Location banner sits outside page landmarks:** `src/components/Layout.tsx` and `src/components/LocationBanner.tsx`. Axe flagged the location text as outside landmarks on several pages; wrap it in a named complementary region or place it appropriately in an existing landmark.
- **Dynamic updates need targeted announcements:** marketplace loading/results and inspection confirmation have no dedicated status/live region in source. Users relying on speech may miss updates. The existing AI conversation already uses `role="log"`; preserve that rather than adding redundant announcements.
- **Selection communicated visually:** inspection service choices use border/background changes without a programmatic selected state. Add an appropriate accessible selection state using existing primitives.

## Checks that passed and limits

- The home page has exactly one `<main>` and the rendered document has `lang="ar"`.
- The cart drawer closes on Escape once its exit animation finishes. An initial immediate check incorrectly treated that animation as a failure; the follow-up passed.
- No missing image-alt failures, positive-tabindex failures, or aria-hidden focusable-child failures were reported in the exercised states.
- Current preview diagnostics reported `build OK` before the review.
- Visitor states were audited; signed-in account menus, populated private orders/projects, checkout with a real cart, MFA, and successful form submissions were **not** verified. No accounts or records were created and no forms were submitted.

## Recommended next step
Fix the three critical groups one at a time, rerunning keyboard and screen-reader-name checks after each. Then address the warnings without altering business rules or privacy protections.
