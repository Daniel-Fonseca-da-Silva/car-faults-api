import { MaintenanceComponent } from './maintenance-component';

/**
 * Only these fields may leave the API towards the AI service. Nothing is
 * computed or curated: the AI estimates the next service of each component
 * from the vehicle's own data. No user id, vehicle id, plate, name, e-mail or
 * free-text notes.
 */
export interface MaintenanceExplainItem {
  component: MaintenanceComponent;
  serviceDate: string | null;
  serviceKm: number | null;
  // Tyre components only: the owner's tyre data from the workshop form.
  tireWidth?: number | null;
  tireAspect?: number | null;
  tireRim?: number | null;
  tireType?: string | null;
  tireDot?: string | null;
}

export interface MaintenanceExplainVehicle {
  brand: string;
  model: string;
  year: number;
  engine: string;
}

export interface MaintenanceExplainInput {
  language: string;
  vehicle: MaintenanceExplainVehicle;
  currentKm: number | null;
  // `YYYY-MM-DD`: the date the owner reported currentKm.
  readingDate: string | null;
  purchaseDate: string | null;
  items: MaintenanceExplainItem[];
}

export type MaintenanceCondition = 'good' | 'attention' | 'critical';

export interface MaintenanceExplanation {
  component: MaintenanceComponent;
  text: string;
  condition: MaintenanceCondition;
  // Share of the expected service life used, 0 to 100. Null when there is
  // not enough data for an estimate.
  wearPercent: number | null;
}

export interface MaintenanceExplainer {
  explain(input: MaintenanceExplainInput): Promise<MaintenanceExplanation[]>;
}

export const MAINTENANCE_EXPLAINER = Symbol('MAINTENANCE_EXPLAINER');
