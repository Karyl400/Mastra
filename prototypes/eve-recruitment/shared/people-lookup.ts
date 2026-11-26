import { fullName, matchesName } from '../vendor/src/shared/name-matching';
import { fold } from '../vendor/src/features/knowledge/domain/services/text-search';
import { PEOPLE, type Person } from './people';

export type PersonLookup =
  | { readonly found: true; readonly person: Person }
  | {
      readonly found: false;
      readonly reason: 'no_match' | 'ambiguous';
      readonly candidates: string[];
    };

export function displayName(person: Person): string {
  return fullName(person.firstName, person.lastName);
}

export function lookupPerson(name: string): PersonLookup {
  const hits = PEOPLE.filter((p) => matchesName(name, [p.firstName, p.lastName]));
  if (hits.length === 1) return { found: true, person: hits[0] };
  if (hits.length === 0) return { found: false, reason: 'no_match', candidates: [] };
  return { found: false, reason: 'ambiguous', candidates: hits.map(displayName) };
}

export function lookupByEmail(email: string): Person | null {
  const wanted = email.trim().toLowerCase();
  return PEOPLE.find((p) => p.email === wanted) ?? null;
}

export function expertsOn(topic: string): { name: string; title: string }[] {
  const needle = fold(topic);
  if (!needle) return [];
  return PEOPLE.filter((p) => [...p.skills, p.title].some((s) => fold(s).includes(needle)))
    .slice(0, 5)
    .map((p) => ({ name: displayName(p), title: p.title }));
}
