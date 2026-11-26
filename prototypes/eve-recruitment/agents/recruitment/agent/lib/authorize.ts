const DEFAULT_MANAGERS: readonly string[] = ['proto-manager'];

export function managerIds(env: NodeJS.ProcessEnv = process.env): readonly string[] {
  const raw = env.PROTOTYPE_MANAGER_IDS?.trim();
  return raw
    ? raw
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    : DEFAULT_MANAGERS;
}

export function isManager(
  principalId: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return principalId !== undefined && managerIds(env).includes(principalId);
}
