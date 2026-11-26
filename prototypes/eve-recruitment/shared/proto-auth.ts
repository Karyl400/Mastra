import { localDev, type AuthFn } from 'eve/channels/auth';

import { devIdentity } from './dev-identity';
import { tokenIdentity } from './token-identity';

export function protoAuth(): AuthFn<Request>[] {
  return [tokenIdentity(), devIdentity(), localDev()];
}
