import { eveChannel } from 'eve/channels/eve';

import { protoAuth } from '../../../../shared/proto-auth';

export default eveChannel({ auth: protoAuth() });
