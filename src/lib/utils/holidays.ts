import { 
  startOfMonth, 
  endOfMonth, 
  addDays, 
  isWeekend 
} from 'date-fns';

// French holidays for 2024-2025
export const FRENCH_HOLIDAYS = [
  // 2024
  new Date(2024, 0, 1),  // Jour de l'An
  new Date(2024, 3, 1),  // Lundi de Pâques
  new Date(2024, 4, 1),  // Fête du Travail
  new Date(2024, 4, 8),  // Victoire 1945
  new Date(2024, 4, 9),  // Ascension
  new Date(2024, 4, 20), // Lundi de Pentecôte
  new Date(2024, 6, 14), // Fête Nationale
  new Date(2024, 7, 15), // Assomption
  new Date(2024, 10, 1), // Toussaint
  new Date(2024, 10, 11),// Armistice 1918
  new Date(2024, 11, 25),// Noël
  // 2025
  new Date(2025, 0, 1),  // Jour de l'An
  new Date(2025, 3, 21), // Lundi de Pâques
  new Date(2025, 4, 1),  // Fête du Travail
  new Date(2025, 4, 8),  // Victoire 1945
  new Date(2025, 4, 29), // Ascension
  new Date(2025, 5, 9),  // Lundi de Pentecôte
  new Date(2025, 6, 14), // Fête Nationale
  new Date(2025, 7, 15), // Assomption
  new Date(2025, 10, 1), // Toussaint
  new Date(2025, 10, 11),// Armistice 1918
  new Date(2025, 11, 25),// Noël
];

export function isHoliday(date: Date): boolean {
  return FRENCH_HOLIDAYS.some(holiday => 
    holiday.getDate() === date.getDate() &&
    holiday.getMonth() === date.getMonth() &&
    holiday.getFullYear() === date.getFullYear()
  );
}

export function getWorkingDaysInMonth(year: number, month: number): number {
  const start = startOfMonth(new Date(year, month));
  const end = endOfMonth(new Date(year, month));
  
  let workingDays = 0;
  let currentDate = start;

  while (currentDate <= end) {
    // Check if it's not a weekend and not a holiday
    if (
      !isWeekend(currentDate) && 
      !isHoliday(currentDate)
    ) {
      workingDays++;
    }
    currentDate = addDays(currentDate, 1);
  }

  return workingDays;
} 