import { ServiceUnavailableException } from '@nestjs/common';
import { AiLookupPhase } from './ai-lookup.provider';
import { parseAiLookupResult } from './dto/ai-lookup-result.dto';
import type { AiLookupResult } from './ai-lookup.provider';

/**
 * Reads an AI sidecar `/…/stream` response. `phase` events go to `onPhase` as
 * they arrive; `result` is parsed with `parse` and returned; `error` carries
 * the HTTP status the sidecar would have answered with, and fails the call the
 * same way a non-streamed error does.
 */
export async function readAiStream<T>(
  body: ReadableStream<Uint8Array>,
  onPhase: (phase: AiLookupPhase) => void,
  parse: (data: unknown) => Promise<T>,
): Promise<T> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  for (;;) {
    const { value, done } = await reader.read();
    if (done) {
      throw new ServiceUnavailableException(
        'AI provider closed the stream without a result',
      );
    }

    buffer += decoder.decode(value, { stream: true });
    let separator = buffer.indexOf('\n\n');
    while (separator !== -1) {
      const block = buffer.slice(0, separator);
      buffer = buffer.slice(separator + 2);
      separator = buffer.indexOf('\n\n');

      const event = parseEvent(block);
      if (!event) continue;

      if (event.type === 'phase') {
        const phase = Object.fromEntries(
          Object.entries(event).filter(([key]) => key !== 'type'),
        ) as AiLookupPhase;
        onPhase(phase);
      } else if (event.type === 'result') {
        await reader.cancel();
        return await parse(event.data);
      } else if (event.type === 'error') {
        await reader.cancel();
        throw new ServiceUnavailableException(
          `AI provider responded with status ${String(event.status)}`,
        );
      }
    }
  }
}

/** The lookup flavour of `readAiStream`. */
export function readAiLookupStream(
  body: ReadableStream<Uint8Array>,
  onPhase: (phase: AiLookupPhase) => void,
): Promise<AiLookupResult> {
  return readAiStream(body, onPhase, parseAiLookupResult);
}

function parseEvent(
  block: string,
): { type: string; [key: string]: unknown } | null {
  const dataLine = block.split('\n').find((line) => line.startsWith('data:'));
  if (!dataLine) return null;
  try {
    const parsed = JSON.parse(dataLine.slice('data:'.length).trim()) as unknown;
    return parsed && typeof parsed === 'object' && 'type' in parsed
      ? (parsed as { type: string; [key: string]: unknown })
      : null;
  } catch {
    return null;
  }
}
