const DARK = `--bg:#0e1214; --surface:#151b1e; --ink:#e9ecea; --muted:#a9b4b0; --faint:#8d9996;
    --line:#263033; --ctl:#6f7c78; --brand:#52c4a6; --brand-ink:#06201a; --brand-soft:#12302a;
    --warn-ink:#f0c36d; --warn-bg:#2b2410; --bad-ink:#f09a86; --bad-bg:#31191a;
    --shadow:0 1px 2px rgba(0,0,0,.5); color-scheme:dark;`;

export const UI_TOKENS = String.raw`  :root {
    --bg:#f3f5f3; --surface:#ffffff; --ink:#13191c; --muted:#4f5b58; --faint:#63706c;
    --line:#dfe4e1; --ctl:#76827e; --brand:#0b6b57; --brand-ink:#ffffff; --brand-soft:#e2f2ed;
    --warn-ink:#7a4d00; --warn-bg:#fdf1d6; --bad-ink:#9b2d1a; --bad-bg:#fbe9e5;
    --shadow:0 1px 2px rgba(16,24,20,.07), 0 1px 1px rgba(16,24,20,.04);
    --radius:10px; color-scheme:light;
    --sans:system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    --mono:ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace;
  }
  @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ${DARK} } }
  :root[data-theme="dark"] { ${DARK} }
  :root[data-theme="light"] { color-scheme:light; }
`;
