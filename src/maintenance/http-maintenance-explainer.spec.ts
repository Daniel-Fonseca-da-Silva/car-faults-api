import { ServiceUnavailableException } from '@nestjs/common';
import { parseExplainResponse } from './http-maintenance-explainer';

describe('parseExplainResponse', () => {
  it('accepts explanations for known components', () => {
    expect(
      parseExplainResponse({
        explanations: [
          {
            component: 'timing-belt',
            text: 'Troque a correia.',
            condition: 'critical',
            wearPercent: 100,
          },
        ],
      }),
    ).toEqual([
      {
        component: 'timing-belt',
        text: 'Troque a correia.',
        condition: 'critical',
        wearPercent: 100,
      },
    ]);
  });

  it('rejects a body without an explanations array', () => {
    expect(() => parseExplainResponse({ text: 'x' })).toThrow(
      ServiceUnavailableException,
    );
  });

  it('rejects an unknown condition or a wear outside 0 to 100', () => {
    expect(() =>
      parseExplainResponse({
        explanations: [
          {
            component: 'timing-belt',
            text: 'x',
            condition: 'urgent',
            wearPercent: 10,
          },
        ],
      }),
    ).toThrow(ServiceUnavailableException);
    expect(() =>
      parseExplainResponse({
        explanations: [
          {
            component: 'timing-belt',
            text: 'x',
            condition: 'good',
            wearPercent: 101,
          },
        ],
      }),
    ).toThrow(ServiceUnavailableException);
  });

  it('rejects an unknown component', () => {
    expect(() =>
      parseExplainResponse({
        explanations: [{ component: 'gearbox', text: 'x' }],
      }),
    ).toThrow(ServiceUnavailableException);
  });

  it('rejects a non-string text', () => {
    expect(() =>
      parseExplainResponse({
        explanations: [{ component: 'timing-belt', text: 42 }],
      }),
    ).toThrow(ServiceUnavailableException);
  });
});
