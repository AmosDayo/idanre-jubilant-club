# Idanre Jubilant Club Design System v1.0

Heritage navy, champagne gold and executive emerald. The source of truth is `src/app/design-tokens.css`; shared presentation rules live in `src/app/design-system.css`. The legacy `--ui-*`, `--pd-*` and `--fp-*` namespaces map to the shared semantic tokens so existing layouts continue working.

Use gold with navy text for primary CTAs, emerald with white text for positive actions, and neutral outlines for secondary actions. Do not use brand gold as small text on white. Keep status colour semantics (success, warning, danger, neutral, info) independent of the brand palette and include text labels. Use 1px decorative borders, stronger input borders, 16px cards, 10px controls, 20px banners and a 44px touch target. Use Inter for body, controls and data, and Playfair Display for major headings. Preserve dark-mode, high-contrast, reduced-motion, forced-colour and print behaviours.

New pages should use existing layout and button components plus semantic tokens rather than hard-coded colour values. Purpose-built chart series, branding artwork, warning/error states and photo overlays retain their specialised colours. Run npm run check and npm test before merging. The contrast contract test checks token pairs, not every rendered component; verify new screens at mobile and desktop widths in light and dark modes.
