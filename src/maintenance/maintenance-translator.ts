import { MaintenanceComponent } from './maintenance-component';

/**
 * Translates already generated explanation texts into another locale. Only
 * component ids and texts leave the API: no vehicle data, no ids, no notes.
 * Separate from the known-issues translation.
 */
export interface MaintenanceTranslationItem {
  component: MaintenanceComponent;
  text: string;
}

export interface MaintenanceTranslateInput {
  sourceLanguage: string;
  targetLanguage: string;
  items: MaintenanceTranslationItem[];
}

export interface MaintenanceTranslator {
  translate(
    input: MaintenanceTranslateInput,
  ): Promise<MaintenanceTranslationItem[]>;
}

export const MAINTENANCE_TRANSLATOR = Symbol('MAINTENANCE_TRANSLATOR');
