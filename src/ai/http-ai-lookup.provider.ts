import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AiLookupInput,
  AiLookupPhase,
  AiLookupProvider,
  AiLookupResult,
} from './ai-lookup.provider';
import { parseAiLookupResult } from './dto/ai-lookup-result.dto';
import { postAiWithRetry } from './post-ai-with-retry';
import { readAiLookupStream } from './read-ai-lookup-stream';

@Injectable()
export class HttpAiLookupProvider implements AiLookupProvider {
  constructor(private readonly configService: ConfigService) {}

  async generateLookup(
    input: AiLookupInput,
    onPhase?: (phase: AiLookupPhase) => void,
  ): Promise<AiLookupResult> {
    if (onPhase) {
      return this.generateStreamedLookup(input, onPhase);
    }

    const apiUrl = this.configService.getOrThrow<string>('AI_API_URL');
    const apiKey = this.configService.get<string>('AI_API_KEY');

    let response: Response;
    try {
      response = await postAiWithRetry(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify(input),
      });
    } catch (error) {
      throw new ServiceUnavailableException('Failed to reach AI provider', {
        cause: error,
      });
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `AI provider responded with status ${response.status}`,
      );
    }

    return parseAiLookupResult(await response.json());
  }

  /** Same request as above against `${AI_API_URL}/stream`, reporting phases. */
  private async generateStreamedLookup(
    input: AiLookupInput,
    onPhase: (phase: AiLookupPhase) => void,
  ): Promise<AiLookupResult> {
    const apiUrl = this.configService.getOrThrow<string>('AI_API_URL');
    const apiKey = this.configService.get<string>('AI_API_KEY');

    onPhase({ phase: 'sending' });
    let response: Response;
    try {
      response = await postAiWithRetry(`${apiUrl}/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify(input),
      });
    } catch (error) {
      throw new ServiceUnavailableException('Failed to reach AI provider', {
        cause: error,
      });
    }

    if (!response.ok || !response.body) {
      throw new ServiceUnavailableException(
        `AI provider responded with status ${response.status}`,
      );
    }

    return readAiLookupStream(response.body, onPhase);
  }
}
