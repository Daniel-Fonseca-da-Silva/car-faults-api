import { createHash } from 'crypto';
import type {
  MaintenanceExplainItem,
  MaintenanceExplainVehicle,
} from './maintenance-explainer';

/**
 * Bump when the AI prompt or the response shape changes: every saved
 * explanation then counts as stale and is generated again.
 */
export const MAINTENANCE_EXPLANATION_VERSION = 'v8';

export interface ExplanationInputs {
  vehicle: MaintenanceExplainVehicle;
  currentKm: number | null;
  readingDate: string | null;
  purchaseDate: string | null;
}

/**
 * Fingerprint of everything the AI sees for one component. The language is not
 * part of it: it is stored as its own column, so each language has its own row.
 */
export function explanationFingerprint(
  inputs: ExplanationInputs,
  item: MaintenanceExplainItem,
): string {
  const canonical = JSON.stringify({
    version: MAINTENANCE_EXPLANATION_VERSION,
    vehicle: {
      brand: inputs.vehicle.brand,
      model: inputs.vehicle.model,
      year: inputs.vehicle.year,
      engine: inputs.vehicle.engine,
    },
    currentKm: inputs.currentKm,
    readingDate: inputs.readingDate,
    purchaseDate: inputs.purchaseDate,
    component: item.component,
    serviceDate: item.serviceDate,
    serviceKm: item.serviceKm,
    tireWidth: item.tireWidth ?? null,
    tireAspect: item.tireAspect ?? null,
    tireRim: item.tireRim ?? null,
    tireType: item.tireType ?? null,
    tireDot: item.tireDot ?? null,
  });
  return createHash('sha256').update(canonical).digest('hex');
}
