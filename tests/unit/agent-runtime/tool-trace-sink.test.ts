import { describe, expect, it, vi } from 'vitest';
import { createAuditToolTraceSink } from '../../../src/infrastructure/audit/tool-trace-sink';

describe('sink de trace des outils', () => {
  it("écrit l'appel dans audit_logs sous l'action TOOL_CALL", async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    await createAuditToolTraceSink(write).record({
      tool: 'sendNotification',
      status: 'blocked',
      reason: 'forbidden',
      durationMs: 12,
    });
    expect(write).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'TOOL_CALL',
        resourceId: 'sendNotification',
        details: { outcome: 'blocked', reason: 'forbidden', durationMs: 12 },
      }),
    );
  });
});
