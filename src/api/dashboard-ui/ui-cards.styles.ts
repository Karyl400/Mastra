export const UI_CARDS = String.raw`  h2 { font-size: 1.125rem; margin: 2.5rem 0 .25rem; font-weight: 700; letter-spacing: -.01em; }
  .section-note { margin: 0 0 1rem; color: var(--muted); font-size: .9375rem; max-width: 44rem; }
  details.why { margin: .25rem 0 1rem; color: var(--muted); font-size: .875rem; max-width: 44rem; }
  summary { cursor: pointer; font-weight: 600; }
  summary:hover { color: var(--brand); }

  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: 1rem; }
  .card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius);
          padding: 1.1rem 1.2rem; box-shadow: var(--shadow); display: flex; flex-direction: column; gap: .25rem; }
  .card .label { margin: 0; font-size: .875rem; font-weight: 500; color: var(--muted); }
  .card .value { margin: 0; font-size: 2rem; font-weight: 700; letter-spacing: -.02em; line-height: 1.15;
                 font-variant-numeric: tabular-nums; }
  .card .unit { font-size: 1rem; font-weight: 600; color: var(--muted); margin-left: .15rem; }
  .card .detail { margin: 0; font-size: .875rem; color: var(--muted); font-variant-numeric: tabular-nums; }
  .card .detail.warn { color: var(--bad-ink); font-weight: 600; }
  .grid.hero .card .value { font-size: 2.75rem; color: var(--brand); }
  .grid.hero .card { padding: 1.4rem 1.4rem; }

  meter { width: 100%; height: .5rem; margin-top: .4rem; }
  meter::-webkit-meter-bar { background: var(--line); border: 0; border-radius: 999px; height: .5rem; }
  meter::-webkit-meter-optimum-value, meter::-webkit-meter-suboptimum-value,
  meter::-webkit-meter-even-less-good-value { background: var(--brand); border-radius: 999px; }
  meter::-moz-meter-bar { background: var(--brand); border-radius: 999px; }

  details.src { margin-top: auto; padding-top: .5rem; font-size: .8125rem; color: var(--faint); }
  details.src summary { font-weight: 500; }
  details.src p { margin: .35rem 0 0; font-family: var(--mono); font-size: .75rem; word-break: break-word; }

  .card.gap { background: transparent; box-shadow: none; border-style: dashed; }
  .badge { align-self: flex-start; font-size: .75rem; font-weight: 700; padding: .15rem .6rem; border-radius: 999px;
           background: var(--warn-bg); color: var(--warn-ink); }
  .badge.soft { background: var(--line); color: var(--muted); }
  .card .none { margin: .35rem 0 0; font-size: 1rem; font-weight: 600; line-height: 1.35; }
  details.src p.because { margin: .4rem 0 0; font-family: var(--sans); font-size: .875rem; color: var(--muted); }
  details.src .because b { color: var(--ink); }
  details.absent { margin-top: 2.5rem; }
  details.absent > summary { font-size: 1.125rem; font-weight: 700; margin-bottom: 1rem; }

  .note { background: var(--warn-bg); color: var(--warn-ink); border-radius: var(--radius);
          padding: .75rem 1rem; margin: 0 0 1.5rem; font-size: .9375rem; }
  .state-box { background: var(--surface); border: 1px dashed var(--line); border-radius: var(--radius);
               padding: 2rem 1.25rem; text-align: center; color: var(--muted); }
  .state-box.bad { border-color: var(--bad-ink); color: var(--bad-ink); }
  .skel { min-height: 7.5rem; background: linear-gradient(90deg, var(--line), var(--surface), var(--line));
          background-size: 200% 100%; animation: shimmer 1.4s linear infinite; border: 0; }
  @keyframes shimmer { to { background-position: -200% 0; } }

  .feed { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: .875rem; font-variant-numeric: tabular-nums; }
  caption { text-align: left; padding: .75rem 1rem; font-weight: 600; }
  th, td { text-align: left; padding: .55rem 1rem; border-top: 1px solid var(--line); white-space: nowrap; }
  th { color: var(--muted); font-weight: 600; font-size: .8125rem; }
  td.role-user { color: var(--brand); font-weight: 600; }
  td.role-assistant { color: var(--muted); }
`;
