export const CHART_STYLES = `
  .chart-box { background: var(--surface); border-radius: var(--radius); box-shadow: var(--shadow); padding: 1.5rem 1.5rem .75rem; }
  .chart { display: flex; align-items: flex-end; gap: .5rem; height: 9rem; overflow-x: auto; }
  .chart .col { flex: 1 0 2.25rem; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; }
  .chart .bar { width: 100%; max-width: 1.75rem; background: var(--brand); border-radius: var(--radius) var(--radius) 0 0; min-height: 3px; opacity: .7; }
  .chart .col.today .bar { opacity: 1; }
  .chart .col.zero .bar { background: var(--line); opacity: 1; }
  .chart .n { font-size: .875rem; font-weight: 700; font-variant-numeric: tabular-nums; margin-bottom: .25rem; }
  .chart .col.zero .n { color: var(--faint); font-weight: 500; }
  .axis { display: flex; gap: .5rem; border-top: 1px solid var(--line); padding-top: .5rem; overflow-x: auto; }
  .axis .d { flex: 1 0 2.25rem; text-align: center; font-size: .75rem; color: var(--faint); line-height: 1.2; }
  .guide { background: var(--surface); border-radius: var(--radius); box-shadow: var(--shadow); padding: .75rem 1rem; margin: 1rem 0; max-width: 46rem; }
  .guide ul { padding-left: 1.5rem; margin: .5rem 0; }
  .guide summary { cursor: pointer; font-weight: 700; min-height: 2.75rem; display: flex; align-items: center; }
  .guide li { margin: .5rem 0; line-height: 1.5; }
  .help { margin: .5rem 0 0; font-size: .875rem; line-height: 1.45; color: var(--muted, inherit); }
  .help.todo { color: inherit; }
  .axis .d.today { color: var(--brand); font-weight: 700; }
  .brief { display: flex; gap: 1rem; align-items: center; border-radius: var(--radius); padding: 1rem 1.5rem; margin: 1.5rem 0 0; background: var(--surface); box-shadow: var(--shadow), inset 8px 0 0 var(--line); }
  .brief .ico { font-size: 2rem; line-height: 1; font-weight: 700; }
  .brief h2 { margin: 0; font-size: 1.25rem; }
  .brief p { margin: .25rem 0 0; }
  .brief.ok { box-shadow: var(--shadow), inset 8px 0 0 #2e7d5b; } .brief.ok .ico { color: #2e7d5b; }
  .brief.attn { box-shadow: var(--shadow), inset 8px 0 0 #b26a00; } .brief.attn .ico { color: #b26a00; }
  .card.ok { box-shadow: var(--shadow), inset 0 4px 0 #2e7d5b; } .card.mid { box-shadow: var(--shadow), inset 0 4px 0 #5b7a99; } .card.attn { box-shadow: var(--shadow), inset 0 4px 0 #b26a00; }
  .chip { display: inline-block; font-size: .75rem; font-weight: 700; padding: .25rem .5rem; border-radius: 999px; margin-top: .5rem; }
  .chip.ok { background: #dff2e8; color: #14503a; } .chip.mid { background: #e3eaf2; color: #2c405a; } .chip.attn { background: #fdebc8; color: #6b3f00; }
`;
