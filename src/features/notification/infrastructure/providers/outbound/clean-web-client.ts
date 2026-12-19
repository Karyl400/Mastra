import { WebClient, type WebAPICallResult } from '@slack/web-api';
import { noEmDashDeep } from './no-em-dash';

export type { WebClient };

export class CleanWebClient extends WebClient {
  override apiCall(method: string, options?: Record<string, unknown>): Promise<WebAPICallResult> {
    return super.apiCall(method, noEmDashDeep(options));
  }
}
