import type { Mission, MissionOutcome } from '../../domain/entities/mission';
import type { MissionRunDeps } from './mission-deps';

export const CANCEL_REASON = 'cancel';
export const TIMEOUT_MESSAGE = 'La mission a dépassé le délai maximal.';
export const FAILURE_MESSAGE = 'La mission a échoué.';

export function abortOutcome(signal: AbortSignal): MissionOutcome {
  return signal.reason === CANCEL_REASON
    ? { status: 'cancelled' }
    : { status: 'failed', error: TIMEOUT_MESSAGE };
}

export function watchMission(
  deps: MissionRunDeps,
  mission: Mission,
  controller: AbortController,
): () => void {
  const deadline = setTimeout(() => controller.abort('timeout'), deps.timeoutMs);
  const poll = setInterval(() => {
    void deps.queue
      .isCancelRequested(mission.id)
      .then((requested) => {
        if (requested) {
          controller.abort(CANCEL_REASON);
        }
      })
      .catch(() => undefined);
  }, deps.pollMs);
  return () => {
    clearTimeout(deadline);
    clearInterval(poll);
  };
}
