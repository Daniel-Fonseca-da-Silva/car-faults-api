import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { postAiWithRetry } from '../ai/post-ai-with-retry';
import {
  MaintenanceExplainInput,
  MaintenanceExplainer,
  MaintenanceExplanation,
} from './maintenance-explainer';
import { MAINTENANCE_COMPONENTS } from './maintenance-component';

const CONDITIONS = ['good', 'attention', 'critical'];

interface AiExplainResponse {
  explanations: MaintenanceExplanation[];
}

/** Narrows the AI response to the expected shape. Anything else is rejected. */
export function parseExplainResponse(body: unknown): MaintenanceExplanation[] {
  const explanations = (body as AiExplainResponse | null)?.explanations;
  if (!Array.isArray(explanations)) {
    throw new ServiceUnavailableException(
      'AI provider returned an invalid body',
    );
  }
  return explanations.map((entry) => {
    const { component, text, condition, wearPercent } =
      entry as Partial<MaintenanceExplanation>;
    const validWear =
      wearPercent === null ||
      (typeof wearPercent === 'number' &&
        Number.isInteger(wearPercent) &&
        wearPercent >= 0 &&
        wearPercent <= 100);
    if (
      typeof text !== 'string' ||
      !MAINTENANCE_COMPONENTS.includes(component as never) ||
      !CONDITIONS.includes(condition as string) ||
      !validWear
    ) {
      throw new ServiceUnavailableException(
        'AI provider returned an invalid item',
      );
    }
    return {
      component: component as MaintenanceExplanation['component'],
      text,
      condition: condition as MaintenanceExplanation['condition'],
      wearPercent: wearPercent ?? null,
    };
  });
}

@Injectable()
export class HttpMaintenanceExplainer implements MaintenanceExplainer {
  constructor(private readonly configService: ConfigService) {}

  async explain(
    input: MaintenanceExplainInput,
  ): Promise<MaintenanceExplanation[]> {
    const url = this.configService.get<string>('AI_MAINTENANCE_URL');
    if (!url) {
      throw new ServiceUnavailableException(
        'AI maintenance explainer is not configured',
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

    return parseExplainResponse(await response.json());
  }
}
