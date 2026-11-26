export interface Person {
  readonly id: string;
  readonly slackId: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly title: string;
  readonly skills: readonly string[];
  readonly role: 'manager' | 'employee';
}

export const PEOPLE: readonly Person[] = [
  {
    id: 'emp-ada',
    slackId: 'U_ADA',
    firstName: 'Ada',
    lastName: 'Obi',
    email: 'ada.obi@example.test',
    title: 'General Manager',
    skills: ['management', 'recrutement'],
    role: 'manager',
  },
  {
    id: 'emp-bola',
    slackId: 'U_BOLA',
    firstName: 'Bola',
    lastName: 'Eze',
    email: 'bola.eze@example.test',
    title: 'Backend Developer',
    skills: ['backend', 'postgres'],
    role: 'employee',
  },
  {
    id: 'emp-chidi',
    slackId: 'U_CHIDI',
    firstName: 'Chidi',
    lastName: 'Okafor',
    email: 'chidi.okafor@example.test',
    title: 'Support Lead',
    skills: ['support', 'zendesk'],
    role: 'employee',
  },
  {
    id: 'emp-dayo-b',
    slackId: 'U_DAYOB',
    firstName: 'Dayo',
    lastName: 'Bello',
    email: 'dayo.bello@example.test',
    title: 'Backend Developer',
    skills: ['backend', 'kafka'],
    role: 'employee',
  },
  {
    id: 'emp-dayo-a',
    slackId: 'U_DAYOA',
    firstName: 'Dayo',
    lastName: 'Adeyemi',
    email: 'dayo.adeyemi@example.test',
    title: 'Designer',
    skills: ['design', 'figma'],
    role: 'employee',
  },
];

const PRINCIPALS: Readonly<Record<string, string>> = {
  'proto-manager': 'emp-ada',
  'proto-employee': 'emp-bola',
};

export function requesterFor(principalId: string | undefined): Person | null {
  const id = principalId ? PRINCIPALS[principalId] : undefined;
  return PEOPLE.find((person) => person.id === id) ?? null;
}

export function isManagerPerson(person: Person | null): boolean {
  return person?.role === 'manager';
}
