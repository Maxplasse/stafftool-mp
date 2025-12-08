// Utility functions for handling yearly TJM/CJM rates

export type YearlyRates = Record<string, number>;

/**
 * Get the rate (TJM or CJM) for a specific year from the JSONB structure
 * @param rates - The JSONB object containing yearly rates { "2024": 800, "2025": 850, ... }
 * @param year - The year to get the rate for (defaults to current year)
 * @param defaultValue - Default value if rate is not found (defaults to 0)
 */
export function getRateForYear(
  rates: YearlyRates | null | undefined,
  year?: number | string,
  defaultValue: number = 0
): number {
  if (!rates || typeof rates !== 'object') {
    return defaultValue;
  }
  
  const targetYear = year?.toString() || new Date().getFullYear().toString();
  const rate = rates[targetYear];
  
  return typeof rate === 'number' ? rate : defaultValue;
}

/**
 * Get TJM for a specific year
 */
export function getTJM(
  tjm: YearlyRates | null | undefined,
  year?: number | string,
  defaultValue: number = 0
): number {
  return getRateForYear(tjm, year, defaultValue);
}

/**
 * Get CJM for a specific year
 */
export function getCJM(
  cjm: YearlyRates | null | undefined,
  year?: number | string,
  defaultValue: number = 0
): number {
  return getRateForYear(cjm, year, defaultValue);
}

/**
 * Get the current year as a string
 */
export function getCurrentYear(): string {
  return new Date().getFullYear().toString();
}

/**
 * Get year from a date string (e.g., "2025-01" -> "2025")
 */
export function getYearFromMonth(month: string): string {
  return month.split('-')[0];
}

/**
 * Create or update a yearly rates object
 */
export function setRateForYear(
  rates: YearlyRates | null | undefined,
  year: string,
  value: number
): YearlyRates {
  return {
    ...(rates || {}),
    [year]: value
  };
}

/**
 * Available years for rate configuration
 */
export const AVAILABLE_YEARS = ['2024', '2025', '2026', '2027'];
