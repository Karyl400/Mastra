import { localDev } from 'eve/channels/auth';
import { eveChannel } from 'eve/channels/eve';

import { devIdentity } from '../lib/dev-identity';
import { tokenIdentity } from '../lib/token-identity';

export default eveChannel({ auth: [tokenIdentity(), devIdentity(), localDev()] });
