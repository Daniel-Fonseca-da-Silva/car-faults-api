import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { postAiWithRetry } from '../ai/post-ai-with-retry';
import { MAINTENANCE_COMPONENTS } from './maintenance-component';
import {
  MaintenanceTranslateInput,
  MaintenanceTranslationItem,
  MaintenanceTranslator,
} from './maintenance-translator';

interface AiTranslateResponse {
  translations: MaintenanceTranslationItem[];
}

/** Narrows the AI response to the expected shape. Anything else is rejected. */
export function parseTranslateResponse(
  body: unknown,
): MaintenanceTranslationItem[] {
  const translations = (body as AiTranslateResponse | null)?.translations;
  if (!Array.isArray(translations)) {
    throw new ServiceUnavailableException(
      'AI provider returned an invalid body',
    );
  }
  return translations.map((entry) => {
    const { component, text } = entry as Partial<MaintenanceTranslationItem>;
    if (
      typeof text !== 'string' ||
      !MAINTENANCE_COMPONENTS.includes(component as never)
    ) {
      throw new ServiceUnavailableException(
        'AI provider returned an invalid item',
      );
    }
    return {
      component: component as MaintenanceTranslationItem['component'],
      text,
    };
  });
}

@Injectable()
export class HttpMaintenanceTranslator implements MaintenanceTranslator {
  constructor(private readonly configService: ConfigService) {}

  async translate(
    input: MaintenanceTranslateInput,
  ): Promise<MaintenanceTranslationItem[]> {
    const url = this.configService.get<string>('AI_MAINTENANCE_TRANSLATE_URL');
    if (!url) {
      throw new ServiceUnavailableException(
        'AI maintenance translator is not configured',
      );
    }
    const apiKey = this.configService.get<string>('AI_API_KEY');

    let response: Response;
    try {
      response = await postAiWithRetry(url, {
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

    return parseTranslateResponse(await response.json());
  }
}
