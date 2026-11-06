export const OBSERVABILITY_STYLES = String.raw`  :root {
    --ink: #101418; --paper: #f6f5f2; --slate: #616c6b; --rule: rgba(16,20,24,.13);
    --ok: #0e6b57; --warn: #a86a00; --crit: #a33420; --grey: #8a8f8e;
    --mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
      --ink: #e8e6e1; --paper: #0e1214; --slate: #8f9b98; --rule: rgba(232,230,225,.16);
      --ok: #4fbfa2; --warn: #e0b04c; --crit: #e0765c; --grey: #6f7776;
    }
  }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 2rem 16px 4rem; background: var(--paper); color: var(--ink);
    font: 16px/1.5 system-ui, sans-serif; }
  .wrap { max-width: 1100px; margin: 0 auto; }
  h1 { font-size: 1.6rem; margin: 0 0 .4rem; }
  h2 { font-size: 1.1rem; margin: 2rem 0 .6rem; border-bottom: 1px solid var(--rule); padding-bottom: .3rem; }
  .lede, footer { color: var(--slate); }
  .bar { display: flex; gap: .5rem; flex-wrap: wrap; margin: 1rem 0; }
  input, button { font: inherit; padding: .4rem .7rem; border: 1px solid var(--rule);
    background: transparent; color: var(--ink); border-radius: 4px; }
  .band { display: flex; gap: 1rem; flex-wrap: wrap; font-family: var(--mono); font-size: .9rem; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: .8rem; }
  .card { border: 1px solid var(--rule); border-left: 4px solid var(--grey); border-radius: 4px; padding: .7rem .8rem; }
  .card.ok { border-left-color: var(--ok); } .card.warn { border-left-color: var(--warn); }
  .card.critical { border-left-color: var(--crit); }
  .label { font-size: .85rem; color: var(--slate); }
  .value { font-family: var(--mono); font-size: 1.4rem; margin: .2rem 0; overflow-wrap: anywhere; }
  .n, .detail { font-family: var(--mono); font-size: .8rem; color: var(--slate); }
  details { margin-top: .4rem; font-size: .85rem; }
  .hist { display: flex; align-items: flex-end; gap: 2px; height: 40px; margin-top: .4rem; }
  .hist span { flex: 1; background: var(--slate); opacity: .6; min-height: 1px; }
  .spark { width: 100%; height: 28px; margin-top: .3rem; }
  .spark polyline { fill: none; stroke: var(--slate); stroke-width: 1.5; }
`;
