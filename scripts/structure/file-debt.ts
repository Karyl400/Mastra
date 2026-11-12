import { LIMITS, type FileDebt, type FunctionUnit } from './limits';

export function countLines(text: string): number {
  if (text.length === 0) {
    return 0;
  }
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}

function excess(value: number, limit: number): number | undefined {
  return value > limit ? value : undefined;
}

export function fileDebt(text: string, units: readonly FunctionUnit[]): FileDebt {
  const long = units.filter((unit) => unit.lines > LIMITS.functionLines);
  const named = units.filter((unit) => unit.name !== null).length;
  const debt = {
    lines: excess(countLines(text), LIMITS.fileLines),
    functions: excess(named, LIMITS.functionsPerFile),
    longFunctions: long.length > 0 ? long.length : undefined,
    longest: long.length > 0 ? Math.max(...long.map((unit) => unit.lines)) : undefined,
  };
  return JSON.parse(JSON.stringify(debt)) as FileDebt;
}

export function breaksRules(debt: FileDebt): boolean {
  return Object.keys(debt).length > 0;
}
