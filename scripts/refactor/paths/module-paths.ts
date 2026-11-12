import { dirname, relative, resolve, sep } from 'node:path';
import ts from 'typescript';

export type Resolver = (specifier: string, importer: string) => string | null;

const DECLARATION = /\.d\.[cm]?ts$/;
const CODE_EXTENSION = /\.(?:[cm]?[jt]sx?|json)$/;
const INDEX = /(?:^|\/)index$/;

export function createResolver(options: ts.CompilerOptions): Resolver {
  const cache = ts.createModuleResolutionCache(process.cwd(), (name) => name, options);
  return (specifier, importer) => {
    const found = ts.resolveModuleName(specifier, importer, options, ts.sys, cache);
    const module = found.resolvedModule;
    return module && !module.isExternalLibraryImport ? resolve(module.resolvedFileName) : null;
  };
}

export function specifierFor(importer: string, target: string, original: string): string {
  const kept = CODE_EXTENSION.exec(original)?.[0] ?? '';
  const bare = target.replace(DECLARATION, '').replace(CODE_EXTENSION, '');
  const named = original.slice(0, original.length - kept.length);
  const path = bare.endsWith(`${sep}index`) && !INDEX.test(named) ? dirname(bare) : bare;
  const link = relative(dirname(importer), path).split(sep).join('/') + kept;
  return link.startsWith('.') ? link : `./${link}`;
}
