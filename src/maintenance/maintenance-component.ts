// Component ids used by car-faults-web (components/workshop/workshop-part-ids.ts).
// Keep both lists in sync; the API rejects anything outside this list.
export const MAINTENANCE_COMPONENTS = [
  'battery',
  'engine-oil',
  'spark-plugs',
  'air-conditioning',
  'timing-belt',
  'front-brakes',
  'rear-brakes',
  'front-suspension',
  'rear-suspension',
  'front-tire',
  'rear-tire',
  'front-headlight',
  'rear-headlight',
] as const;

export type MaintenanceComponent = (typeof MAINTENANCE_COMPONENTS)[number];

export const TIRE_COMPONENTS: readonly MaintenanceComponent[] = [
  'front-tire',
  'rear-tire',
];

export const MAINTENANCE_STATUSES = ['saved', 'unknown'] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

export const TIRE_TYPES = ['summer', 'winter', 'all-season'] as const;
export type TireType = (typeof TIRE_TYPES)[number];
