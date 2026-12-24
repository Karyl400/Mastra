import { foldAccents, hasDate, hasTimeWord, namesRequester } from './admission-signals';
import { normalizeQuestion } from './question-normalizer';
import { MAX_CACHED_ANSWER_LENGTH, MAX_CACHED_QUESTION_LENGTH } from './cache-policy';

export type AdmissionRefusal =
  'tool_used' | 'engaged_thread' | 'size' | 'identity' | 'digits' | 'time_word' | 'requester_name';

export interface AdmissionInput {
  readonly question: string;
  readonly answer: string;
  readonly toolCalls: readonly string[] | null;
  readonly hasHistory: boolean;
  readonly requesterNames: readonly string[];
}

const IDENTITY = /@|<[@#!]|https?:\/\//u;
function sizeRefused({ question, answer }: AdmissionInput): boolean {
  return (
    question.trim() === '' ||
    answer.trim() === '' ||
    question.length > MAX_CACHED_QUESTION_LENGTH ||
    answer.length > MAX_CACHED_ANSWER_LENGTH
  );
}

function contentRefusal(input: AdmissionInput): AdmissionRefusal | undefined {
  const { question, answer, requesterNames } = input;
  const spoken = normalizeQuestion(`${question} ${answer}`);
  if (IDENTITY.test(question) || IDENTITY.test(answer)) {
    return 'identity';
  }
  if (/\d/u.test(question) || hasDate(foldAccents(answer))) {
    return 'digits';
  }
  if (hasTimeWord(spoken)) {
    return 'time_word';
  }
  return namesRequester(spoken, requesterNames) ? 'requester_name' : undefined;
}

export function admissionRefusal(input: AdmissionInput): AdmissionRefusal | undefined {
  if (input.toolCalls === null || input.toolCalls.length > 0) {
    return 'tool_used';
  }
  if (input.hasHistory) {
    return 'engaged_thread';
  }
  return sizeRefused(input) ? 'size' : contentRefusal(input);
}
