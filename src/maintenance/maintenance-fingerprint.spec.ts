import { explanationFingerprint } from './maintenance-fingerprint';

describe('explanationFingerprint', () => {
  const inputs = {
    vehicle: { brand: 'Volkswagen', model: 'Polo', year: 2001, engine: '1.0' },
    currentKm: 120000,
    readingDate: '2026-12-01',
    purchaseDate: '2020-03-15',
  };
  const item = {
    component: 'timing-belt' as const,
    serviceDate: '2019-06-01',
    serviceKm: 60000,
  };

  it('is the same for the same data', () => {
    expect(explanationFingerprint(inputs, item)).toBe(
      explanationFingerprint(inputs, { ...item }),
    );
  });

  it('changes when the mileage, the service or the vehicle changes', () => {
    const base = explanationFingerprint(inputs, item);

    expect(
      explanationFingerprint({ ...inputs, currentKm: 121000 }, item),
    ).not.toBe(base);
    expect(
      explanationFingerprint(inputs, { ...item, serviceKm: 61000 }),
    ).not.toBe(base);
    expect(
      explanationFingerprint(
        { ...inputs, vehicle: { ...inputs.vehicle, engine: '1.6' } },
        item,
      ),
    ).not.toBe(base);
  });
});
