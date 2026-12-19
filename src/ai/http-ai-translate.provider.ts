import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AiTranslateInput,
  AiTranslateProvider,
  AiTranslateResult,
} from './ai-translate.provider';
import { AiLookupPhase } from './ai-lookup.provider';
import { parseAiTranslateResult } from './dto/ai-translate-result.dto';
import { postAiWithRetry } from './post-ai-with-retry';
import { readAiStream } from './read-ai-lookup-stream';

@Injectable()
export class HttpAiTranslateProvider implements AiTranslateProvider {
  constructor(private readonly configService: ConfigService) {}

  async translate(
    input: AiTranslateInput,
    onPhase?: (phase: AiLookupPhase) => void,
  ): Promise<AiTranslateResult> {
    if (onPhase) {
      return this.translateStreamed(input, onPhase);
    }

    const apiUrl = this.configService.getOrThrow<string>('AI_TRANSLATE_URL');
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

    return parseAiTranslateResult(await response.json());
  }

  /** Same request as above against `${AI_TRANSLATE_URL}/stream`, reporting phases. */
  private async translateStreamed(
    input: AiTranslateInput,
    onPhase: (phase: AiLookupPhase) => void,
  ): Promise<AiTranslateResult> {
    const apiUrl = this.configService.getOrThrow<string>('AI_TRANSLATE_URL');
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

    return readAiStream(response.body, onPhase, parseAiTranslateResult);
  }
}
