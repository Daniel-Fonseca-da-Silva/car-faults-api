import { MaintenanceRecord } from './entities/maintenance-record.entity';
import {
  MAINTENANCE_COMPONENTS,
  MaintenanceComponent,
  TIRE_COMPONENTS,
} from './maintenance-component';
import { MaintenanceExplainItem } from './maintenance-explainer';

export interface MaintenanceItemView {
  component: MaintenanceComponent;
  latest: MaintenanceRecord | null;
}

/** One entry per workshop component, in the order the workshop lists them. */
export function buildMaintenanceItems(
  records: MaintenanceRecord[],
): MaintenanceItemView[] {
  const latestByComponent = new Map(
    records.map((record) => [record.component, record]),
  );
  return MAINTENANCE_COMPONENTS.map((component) => ({
    component,
    latest: latestByComponent.get(component) ?? null,
  }));
}

/**
 * The items that go to the AI. Only components with a service the owner saved
 * are sent: without one there is nothing to estimate from. Vehicle-level data
 * (current km, purchase date) is sent once, in the request, not per item.
 */
export function toExplainItems(
  items: MaintenanceItemView[],
): MaintenanceExplainItem[] {
  return items
    .filter((item) => item.latest?.status === 'saved')
    .map((item) => {
      const explainItem: MaintenanceExplainItem = {
        component: item.component,
        serviceDate: item.latest?.performedAt ?? null,
        serviceKm: item.latest?.kmAtService ?? null,
      };
      if (isTireComponent(item.component)) {
        explainItem.tireWidth = item.latest?.tireWidth ?? null;
        explainItem.tireAspect = item.latest?.tireAspect ?? null;
        explainItem.tireRim = item.latest?.tireRim ?? null;
        explainItem.tireType = item.latest?.tireType ?? null;
        explainItem.tireDot = item.latest?.tireDot ?? null;
      }
      return explainItem;
    });
}

export function isTireComponent(component: MaintenanceComponent): boolean {
  return TIRE_COMPONENTS.includes(component);
}
