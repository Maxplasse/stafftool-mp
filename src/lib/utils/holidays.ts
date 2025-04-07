import { 
  startOfMonth, 
  endOfMonth, 
  addDays, 
  isWeekend,
  getYear
} from 'date-fns';

export function getFrenchHolidays(year: number): Date[] {
  // Fixed holidays for any year
  const fixedHolidays = [
    `${year}-01-01`, // New Year's Day
    `${year}-05-01`, // Labor Day
    `${year}-05-08`, // Victory in Europe Day
    `${year}-07-14`, // Bastille Day
    `${year}-08-15`, // Assumption Day
    `${year}-11-01`, // All Saints' Day
    `${year}-11-11`, // Armistice Day
    `${year}-12-25`, // Christmas Day
  ];

  // Easter-based holidays for each year
  const easterBasedHolidays: Record<number, string[]> = {
    2024: ["2024-04-01", "2024-05-09", "2024-05-20"], // Easter Monday, Ascension, Pentecost
    2025: ["2025-04-21", "2025-05-29", "2025-06-09"],
    2026: ["2026-04-06", "2026-05-14", "2026-05-25"],
    2027: ["2027-03-29", "2027-05-06", "2027-05-17"],
    2028: ["2028-04-17", "2028-05-25", "2028-06-05"],
    2029: ["2029-04-02", "2029-05-10", "2029-05-21"],
    2030: ["2030-04-22", "2030-05-30", "2030-06-10"]
  };

  // Combine fixed and Easter-based holidays for the requested year
  const allHolidays = [
    ...fixedHolidays,
    ...(easterBasedHolidays[year] || [])
  ];

  return allHolidays.map(date => new Date(date));
}

export function isHoliday(date: Date): boolean {
  const holidays = getFrenchHolidays(date.getFullYear());
  const isHolidayDay = holidays.some(holiday => 
    holiday.getDate() === date.getDate() &&
    holiday.getMonth() === date.getMonth() &&
    holiday.getFullYear() === date.getFullYear()
  );
  
  if (isHolidayDay) {
    console.log(`Date ${date.toISOString().split('T')[0]} is a holiday`);
  }
  
  return isHolidayDay;
}

export function isWorkingDay(date: Date): boolean {
  // Ensure we're working with a clean date object (no time component)
  const cleanDate = new Date(date);
  cleanDate.setHours(0, 0, 0, 0);
  
  const isWeekendDay = isWeekend(cleanDate);
  const isHolidayDay = isHoliday(cleanDate);
  
  const result = !isWeekendDay && !isHolidayDay;
  
  if (!result) {
    console.log(`Date ${cleanDate.toISOString().split('T')[0]} is not a working day:`, {
      isWeekend: isWeekendDay,
      isHoliday: isHolidayDay
    });
  }
  
  return result;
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