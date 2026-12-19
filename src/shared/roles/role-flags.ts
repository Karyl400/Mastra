import { isManagerRole } from '../types';

export { EmployeeRole } from '../types';

export const RECRUITER_ROLE = 'recruiter';

export function isRecruiterRole(raw: string | null | undefined): boolean {
  return raw === RECRUITER_ROLE;
}

export function roleFlagsOf(raw: string | null | undefined) {
  return { isManager: isManagerRole(raw), isRecruiter: isRecruiterRole(raw) };
}
