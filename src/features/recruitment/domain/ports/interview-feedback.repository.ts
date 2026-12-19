export const FEEDBACK_RETENTION_MS = 183 * 24 * 60 * 60 * 1000;

export type FeedbackStatus = 'asked' | 'answered' | 'declined';

export interface InterviewFeedback {
  readonly id: string;
  readonly requesterUserId: string;
  readonly candidateName: string | null;
  readonly position: string | null;
  readonly startsAt: Date;
  readonly askedAt: Date;
  readonly status: FeedbackStatus;
  readonly opinion: string | null;
  readonly answeredAt: Date | null;
}

export type NewInterviewFeedback = Pick<
  InterviewFeedback,
  'id' | 'requesterUserId' | 'candidateName' | 'position' | 'startsAt' | 'askedAt'
>;

export interface InterviewFeedbackRepository {
  claim(input: NewInterviewFeedback): Promise<boolean>;

  release(id: string): Promise<void>;

  findAskedFor(requesterUserId: string): Promise<InterviewFeedback | null>;

  answer(
    id: string,
    status: 'answered' | 'declined',
    opinion: string | null,
    at: Date,
  ): Promise<number>;
}

export interface InterviewFeedbackArchive {
  findByCandidateName(name: string): Promise<readonly InterviewFeedback[]>;

  pruneInterviewsBefore(cutoff: Date): Promise<number>;
}

export type InterviewFeedbackStore = InterviewFeedbackRepository & InterviewFeedbackArchive;

export function feedbackStoreOf(
  repository: object | null | undefined,
): InterviewFeedbackStore | undefined {
  const candidate = repository as Partial<InterviewFeedbackStore> | null | undefined;
  const complete =
    typeof candidate?.claim === 'function' &&
    typeof candidate.findAskedFor === 'function' &&
    typeof candidate.answer === 'function' &&
    typeof candidate.findByCandidateName === 'function';
  return complete ? (candidate as InterviewFeedbackStore) : undefined;
}
