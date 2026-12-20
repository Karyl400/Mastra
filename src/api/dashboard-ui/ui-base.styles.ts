export const UI_BASE = String.raw`  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 0 1rem 4rem; background: var(--bg); color: var(--ink);
    font-family: var(--sans); font-size: 16px; line-height: 1.5; -webkit-text-size-adjust: 100%;
  }
  .wrap { max-width: 72rem; margin: 0 auto; }
  .skip { position: absolute; left: -999px; top: .5rem; background: var(--brand); color: var(--brand-ink);
          padding: .6rem 1rem; border-radius: 8px; z-index: 10; }
  .skip:focus { left: .5rem; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

  header { padding: 2rem 0 1.25rem; }
  h1 { font-size: 1.75rem; line-height: 1.2; margin: 0; letter-spacing: -.02em; font-weight: 700; }
  .rail { font-size: .8125rem; color: var(--faint); margin-bottom: .5rem; }
  .lede { color: var(--muted); margin: .5rem 0 0; max-width: 44rem; }
  .bar { display: flex; flex-wrap: wrap; gap: .75rem; align-items: center; margin-top: 1.25rem; }
  .tools { display: none; gap: .5rem; flex-wrap: wrap; }
  body.authed .tools { display: flex; }
  body.authed .login { display: none; }
  .login { display: flex; flex-wrap: wrap; gap: .5rem; align-items: end; width: 100%; max-width: 34rem;
           background: var(--surface); padding: 1rem; border-radius: var(--radius); box-shadow: var(--shadow);
           border: 1px solid var(--line); }
  .login label { flex: 1 0 100%; font-size: .875rem; font-weight: 600; }
  .login input { flex: 1 1 14rem; }

  button, input { font: inherit; font-size: .9375rem; color: var(--ink); background: var(--surface);
                  border: 1px solid var(--line); border-radius: 8px; padding: .5rem .9rem; min-height: 44px; }
  button { cursor: pointer; font-weight: 600; }
  button:hover:not(:disabled) { border-color: var(--brand); color: var(--brand); }
  button.primary { background: var(--brand); color: var(--brand-ink); border-color: var(--brand); }
  button.primary:hover:not(:disabled) { color: var(--brand-ink); filter: brightness(1.1); }
  button:disabled { opacity: .5; cursor: not-allowed; }
  :focus-visible { outline: 3px solid var(--brand); outline-offset: 2px; }

  .status { display: inline-flex; align-items: center; gap: .5rem; font-size: .875rem; font-weight: 600;
            padding: .25rem .75rem; border-radius: 999px; background: var(--brand-soft); color: var(--brand); }
  .status::before { content: ""; width: .5rem; height: .5rem; border-radius: 50%; background: currentColor; }
  .status.live::before { animation: pulse 2s ease-in-out infinite; }
  .status.idle { background: var(--line); color: var(--muted); }
  .status.bad { background: var(--bad-bg); color: var(--bad-ink); }
  .updated { font-size: .8125rem; color: var(--faint); }
  @keyframes pulse { 50% { opacity: .35; } }
  @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }

  footer { margin-top: 3rem; padding-top: 1rem; border-top: 1px solid var(--line); color: var(--faint); font-size: .8125rem; }
`;
