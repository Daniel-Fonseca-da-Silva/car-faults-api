import { ServiceUnavailableException } from '@nestjs/common';
import { parseTranslateResponse } from './http-maintenance-translator';

describe('parseTranslateResponse', () => {
  it('accepts translations for known components', () => {
    expect(
      parseTranslateResponse({
        translations: [{ component: 'timing-belt', text: 'Troque a correia.' }],
      }),
    ).toEqual([{ component: 'timing-belt', text: 'Troque a correia.' }]);
  });

  it('rejects a body without a translations array', () => {
    expect(() => parseTranslateResponse({ explanations: [] })).toThrow(
      ServiceUnavailableException,
    );
  });

  it('rejects an unknown component or a non-text value', () => {
    expect(() =>
      parseTranslateResponse({
        translations: [{ component: 'gearbox', text: 'x' }],
      }),
    ).toThrow(ServiceUnavailableException);
    expect(() =>
      parseTranslateResponse({
        translations: [{ component: 'timing-belt', text: 42 }],
      }),
    ).toThrow(ServiceUnavailableException);
  });
});
