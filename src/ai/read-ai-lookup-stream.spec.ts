import { ServiceUnavailableException } from '@nestjs/common';
import { AiLookupPhase } from './ai-lookup.provider';
import { readAiLookupStream } from './read-ai-lookup-stream';

const vehicle = {
  brand: 'Volkswagen',
  model: 'Polo',
  year: 2001,
  engine: '1.0',
  fuelType: 'diesel',
};
const result = { vehicle, knownIssues: [] };

function bodyOf(events: unknown[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const text = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(text));
      controller.close();
    },
  });
}

describe('readAiLookupStream', () => {
  it('forwards each phase without its type and returns the parsed result', async () => {
    const phases: AiLookupPhase[] = [];

    const outcome = await readAiLookupStream(
      bodyOf([
        { type: 'phase', phase: 'retrieval' },
        { type: 'phase', phase: 'provider', attempt: 1, attempts: 2 },
        { type: 'phase', phase: 'validate' },
        { type: 'result', data: result },
      ]),
      (phase) => phases.push(phase),
    );

    expect(phases).toEqual([
      { phase: 'retrieval' },
      { phase: 'provider', attempt: 1, attempts: 2 },
      { phase: 'validate' },
    ]);
    expect(outcome.vehicle.brand).toBe('Volkswagen');
  });

  it('fails with the sidecar status when it sends an error event', async () => {
    await expect(
      readAiLookupStream(bodyOf([{ type: 'error', status: 503 }]), jest.fn()),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('fails when the stream ends without a result', async () => {
    await expect(
      readAiLookupStream(
        bodyOf([{ type: 'phase', phase: 'retrieval' }]),
        jest.fn(),
      ),
    ).rejects.toThrow('closed the stream without a result');
  });
});
