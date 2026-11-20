import { localDev } from 'eve/channels/auth';
import { eveChannel } from 'eve/channels/eve';

import { devIdentity } from '../lib/dev-identity';

export default eveChannel({ auth: [devIdentity(), localDev()] });
