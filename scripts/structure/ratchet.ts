import type { FileDebt, StructureReport } from './limits';

export interface RatchetVerdict {
  readonly worse: string[];
  readonly better: string[];
}

type Change = 'worse' | 'better' | 'same';

const DEBT_KEYS = ['lines', 'functions', 'longFunctions', 'longest'] as const;

function compareDebt(before: FileDebt | undefined, after: FileDebt | undefined): Change {
  const deltas = DEBT_KEYS.map((key) => (after?.[key] ?? 0) - (before?.[key] ?? 0));
  if (deltas.some((delta) => delta > 0)) {
    return 'worse';
  }
  return deltas.some((delta) => delta < 0) ? 'better' : 'same';
}

function compareCount(before: number | undefined, after: number | undefined): Change {
  const delta = (after ?? 0) - (before ?? 0);
  if (delta === 0) {
    return 'same';
  }
  return delta > 0 ? 'worse' : 'better';
}

function keysOf(a: object, b: object): string[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
}

export function ratchet(baseline: StructureReport, current: StructureReport): RatchetVerdict {
  const changes: [string, Change][] = [
    ...keysOf(baseline.files, current.files).map(
      (path) => [path, compareDebt(baseline.files[path], current.files[path])] as [string, Change],
    ),
    ...keysOf(baseline.directories, current.directories).map(
      (path) =>
        [`${path}/`, compareCount(baseline.directories[path], current.directories[path])] as [
          string,
          Change,
        ],
    ),
  ];
  return {
    worse: changes.filter(([, change]) => change === 'worse').map(([path]) => path),
    better: changes.filter(([, change]) => change === 'better').map(([path]) => path),
  };
}
