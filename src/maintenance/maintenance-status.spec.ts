import { MaintenanceRecord } from './entities/maintenance-record.entity';
import { buildMaintenanceItems, toExplainItems } from './maintenance-status';

const beltRecord = {
  id: 'rec-1',
  component: 'timing-belt',
  status: 'saved',
  performedAt: '2026-06-01',
  kmAtService: 100000,
  notes: 'nota privada do usuário',
  userVehicleId: 'uv-1',
} as unknown as MaintenanceRecord;

const unknownOilRecord = {
  id: 'rec-2',
  component: 'engine-oil',
  status: 'unknown',
  performedAt: null,
  kmAtService: null,
  notes: null,
  userVehicleId: 'uv-1',
} as unknown as MaintenanceRecord;

describe('buildMaintenanceItems', () => {
  it('returns one item per component, with the latest record when there is one', () => {
    const items = buildMaintenanceItems([beltRecord]);

    expect(items).toHaveLength(13);
    expect(items.find((item) => item.component === 'timing-belt')?.latest).toBe(
      beltRecord,
    );
    expect(
      items.find((item) => item.component === 'battery')?.latest,
    ).toBeNull();
  });
});

describe('toExplainItems', () => {
  it('sends only the components the owner saved, with the allowed fields', () => {
    const items = buildMaintenanceItems([beltRecord, unknownOilRecord]);

    const explainItems = toExplainItems(items);

    expect(explainItems).toEqual([
      {
        component: 'timing-belt',
        serviceDate: '2026-06-01',
        serviceKm: 100000,
      },
    ]);
    expect(Object.keys(explainItems[0]).sort()).toEqual([
      'component',
      'serviceDate',
      'serviceKm',
    ]);
  });

  it('sends nothing when no service was saved', () => {
    expect(toExplainItems(buildMaintenanceItems([unknownOilRecord]))).toEqual(
      [],
    );
    expect(toExplainItems(buildMaintenanceItems([]))).toEqual([]);
  });
  it('adds the tyre data only to tyre components', () => {
    const tyre = {
      ...beltRecord,
      component: 'front-tire',
      performedAt: null,
      kmAtService: null,
      tireWidth: 175,
      tireAspect: 65,
      tireRim: 13,
      tireType: 'winter',
      tireDot: '2341',
    } as unknown as MaintenanceRecord;

    const explainItems = toExplainItems(
      buildMaintenanceItems([tyre, beltRecord]),
    );

    expect(explainItems).toEqual([
      {
        component: 'timing-belt',
        serviceDate: '2026-06-01',
        serviceKm: 100000,
      },
      {
        component: 'front-tire',
        serviceDate: null,
        serviceKm: null,
        tireWidth: 175,
        tireAspect: 65,
        tireRim: 13,
        tireType: 'winter',
        tireDot: '2341',
      },
    ]);
  });
});
