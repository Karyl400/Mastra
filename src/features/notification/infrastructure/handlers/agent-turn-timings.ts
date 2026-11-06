export interface TurnTimings {
  readonly queueMs: number | null;
  readonly firstSignalMs: number | null;
  readonly modelMs: number | null;
  readonly postMs: number | null;
}

function span(from: number | undefined, to: number | undefined): number | null {
  if (from === undefined || to === undefined) {
    return null;
  }
  const ms = Math.round(to - from);
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
}

export async function measureTurn(input: {
  eventTs: string | undefined;
  postedAt: Promise<number | undefined> | undefined;
  state: {
    startedAt: number;
    modelStartedAt?: number;
    modelEndedAt?: number;
    postStartedAt?: number;
  };
  now: number;
}): Promise<TurnTimings> {
  const { state } = input;
  const eventMs = Number(input.eventTs) * 1000;
  const posted = input.postedAt ? await input.postedAt.catch(() => undefined) : undefined;
  return {
    queueMs: span(Number.isFinite(eventMs) ? eventMs : undefined, state.startedAt),
    firstSignalMs: span(state.startedAt, posted),
    modelMs: span(state.modelStartedAt, state.modelEndedAt),
    postMs: span(state.postStartedAt, input.now),
  };
}
