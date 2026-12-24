export const LIMITS = {
  fileLines: 150,
  functionsPerFile: 5,
  functionLines: 30,
  filesPerDirectory: 15,
} as const;

export const ENFORCED_ROOTS: readonly string[] = ['src', 'scripts'];

export const CODE_FILE = /\.(ts|mts|cts|js|mjs|cjs)$/;

export interface FunctionUnit {
  readonly name: string | null;
  readonly line: number;
  readonly lines: number;
}

export interface FileDebt {
  readonly lines?: number;
  readonly functions?: number;
  readonly longFunctions?: number;
  readonly longest?: number;
}

export interface StructureReport {
  readonly files: Readonly<Record<string, FileDebt>>;
  readonly directories: Readonly<Record<string, number>>;
}
