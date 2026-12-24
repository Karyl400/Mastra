import { WEB_SEARCH_DAILY_LIMIT } from '../../domain/services/web-search-policy';

export interface WebSearchQuota {
  tryConsume(userId: string, now: Date): boolean;
}

export function createWebSearchQuota(limit = WEB_SEARCH_DAILY_LIMIT): WebSearchQuota {
  const counts = new Map<string, number>();
  let currentDay = '';
  return {
    tryConsume(userId, now) {
      const day = now.toISOString().slice(0, 10);
      if (day !== currentDay) {
        counts.clear();
        currentDay = day;
      }
      const used = counts.get(userId) ?? 0;
      if (used >= limit) {
        return false;
      }
      counts.set(userId, used + 1);
      return true;
    },
  };
}
