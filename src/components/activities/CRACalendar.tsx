import { useState, useEffect } from 'react';
import { Calendar } from '@/components/ui/calendar';
import { fr } from 'date-fns/locale';
import { format } from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useAbsences } from '@/hooks/useAbsences';
import { Icons } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Gift, Sun, Flower, Award, Flag, PartyPopper, GlassWater, Salad, Snowflake } from "lucide-react";

interface CRACalendarProps {
  year: number;
  month: number;
  onDayClick?: (date: Date) => void;
  isClickable?: boolean;
}

// Utility function to check for French national holidays
const isFrenchHoliday = (date: Date): { isHoliday: boolean; name: string } => {
  const year = date.getFullYear();
  const month = date.getMonth() + 1; // Month is 0-indexed in JS
  const day = date.getDate();
  
  // Format date for easy comparison
  const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  
  // Fixed French holidays
  const fixedHolidays: Record<string, string> = {
    [`${year}-01-01`]: "Jour de l'an",
    [`${year}-05-01`]: "Fête du Travail",
    [`${year}-05-08`]: "Victoire 1945",
    [`${year}-07-14`]: "Fête Nationale",
    [`${year}-08-15`]: "Assomption",
    [`${year}-11-01`]: "Toussaint",
    [`${year}-11-11`]: "Armistice 1918",
    [`${year}-12-25`]: "Noël",
  };
  
  // Check for fixed holidays
  if (fixedHolidays[dateStr]) {
    return { isHoliday: true, name: fixedHolidays[dateStr] };
  }
  
  // Easter-based holidays require calculating Easter date first
  // This is a simplified implementation of the Meeus/Jones/Butcher algorithm
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month_easter = Math.floor((h + l - 7 * m + 114) / 31);
  const day_easter = ((h + l - 7 * m + 114) % 31) + 1;
  
  // Create Easter date
  const easterDate = new Date(year, month_easter - 1, day_easter);
  
  // Easter Monday (day after Easter)
  const easterMonday = new Date(easterDate);
  easterMonday.setDate(easterDate.getDate() + 1);
  
  // Ascension Thursday (40 days after Easter)
  const ascensionThursday = new Date(easterDate);
  ascensionThursday.setDate(easterDate.getDate() + 39);
  
  // Pentecost Monday (50 days after Easter + 1)
  const pentecostMonday = new Date(easterDate);
  pentecostMonday.setDate(easterDate.getDate() + 50);
  
  // Format dates for comparison
  const easterMondayStr = `${easterMonday.getFullYear()}-${String(easterMonday.getMonth() + 1).padStart(2, '0')}-${String(easterMonday.getDate()).padStart(2, '0')}`;
  const ascensionThursdayStr = `${ascensionThursday.getFullYear()}-${String(ascensionThursday.getMonth() + 1).padStart(2, '0')}-${String(ascensionThursday.getDate()).padStart(2, '0')}`;
  const pentecostMondayStr = `${pentecostMonday.getFullYear()}-${String(pentecostMonday.getMonth() + 1).padStart(2, '0')}-${String(pentecostMonday.getDate()).padStart(2, '0')}`;
  
  // Check Easter-based holidays
  if (dateStr === easterMondayStr) {
    return { isHoliday: true, name: "Lundi de Pâques" };
  }
  if (dateStr === ascensionThursdayStr) {
    return { isHoliday: true, name: "Jeudi de l'Ascension" };
  }
  if (dateStr === pentecostMondayStr) {
    return { isHoliday: true, name: "Lundi de Pentecôte" };
  }
  
  return { isHoliday: false, name: "" };
};

// Helper function to get the appropriate holiday icon based on the holiday name
const getHolidayIcon = (holidayName: string) => {
  switch (holidayName) {
    case "Jour de l'an":
      return <PartyPopper className="h-3 w-3 text-red-500" />;
    case "Lundi de Pâques":
      return <Flower className="h-3 w-3 text-pink-500" />;
    case "Fête du Travail":
      return <Award className="h-3 w-3 text-red-500" />;
    case "Victoire 1945":
      return <Flag className="h-3 w-3 text-blue-500" />;
    case "Jeudi de l'Ascension":
      return <GlassWater className="h-3 w-3 text-cyan-500" />;
    case "Lundi de Pentecôte":
      return <Salad className="h-3 w-3 text-green-500" />;
    case "Fête Nationale":
      return <Flag className="h-3 w-3 text-blue-500" />;
    case "Assomption":
      return <Sun className="h-3 w-3 text-amber-500" />;
    case "Toussaint":
      return <Award className="h-3 w-3 text-orange-500" />;
    case "Armistice 1918":
      return <Flag className="h-3 w-3 text-blue-500" />;
    case "Noël":
      return <Gift className="h-3 w-3 text-red-500" />;
    default:
      return <Snowflake className="h-3 w-3 text-red-500" />;
  }
};

export default function CRACalendar({ year, month, onDayClick, isClickable = true }: CRACalendarProps) {
  const selectedMonth = new Date(year, month - 1);
  
  // Fetch absences data
  const { data: absences } = useAbsences(year, month, undefined, ["approved", "pending"]);

  // Format month string for queries
  const monthStr = `${year}-${String(month).padStart(2, '0')}`;

  // Fetch CRA entries for the current month
  const { data: craData } = useQuery({
    queryKey: ['all-cras', monthStr],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;

      // First get CRAs using date range
      const { data: cras } = await supabase
        .from('cra')
        .select('days_values, mission_id, mission_consultant_id')
        .eq('user_id', session.user.id)
        .gte('date', `${year}-${String(month).padStart(2, '0')}-01`)
        .lt('date', `${year}-${String(month + 1).padStart(2, '0')}-01`);

      if (!cras) return null;

      // Then get mission labels
      const { data: missions } = await supabase
        .from('missions')
        .select('id, label')
        .in('id', cras.map(cra => cra.mission_id));

      return cras.map(cra => ({
        ...cra,
        mission: missions?.find(m => m.id === cra.mission_id)
      }));
    }
  });

  // Helper function to check if a date has absences
  const isHoliday = (date: Date) => {
    if (!absences) return { isFullDay: false, isHalfDay: false, isPending: false };
    
    // Format the date to YYYY-MM-DD for consistent comparisons
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    
    // Find any absences that include this date
    for (const absence of absences) {
      // First check the dates_with_values for specific date entries
      if (absence.dates_with_values) {
        try {
          // Handle the case where dates_with_values is an object (key-value pairs)
          if (typeof absence.dates_with_values === 'object' && !Array.isArray(absence.dates_with_values)) {
            const dayValue = absence.dates_with_values[dateStr];
            if (dayValue === 1) {
              return { 
                isFullDay: true, 
                isHalfDay: false, 
                isPending: absence.status === 'pending' 
              };
            } else if (dayValue === 0.5) {
              return { 
                isFullDay: false, 
                isHalfDay: true, 
                isPending: absence.status === 'pending' 
              };
            }
          } 
          // Handle the case where dates_with_values is an array of objects with date and days properties
          else if (Array.isArray(absence.dates_with_values)) {
            const matchingDay = absence.dates_with_values.find((dv: any) => 
              (dv.date && dv.date.split('T')[0] === dateStr) || 
              (typeof dv === 'object' && dv.date === dateStr)
            );
            
            if (matchingDay) {
              const dayValue = matchingDay.days || 0;
              if (dayValue === 1) {
                return { 
                  isFullDay: true, 
                  isHalfDay: false, 
                  isPending: absence.status === 'pending' 
                };
              } else if (dayValue === 0.5) {
                return { 
                  isFullDay: false, 
                  isHalfDay: true, 
                  isPending: absence.status === 'pending' 
                };
              }
            }
          }
        } catch (error) {
          console.error('Error processing dates_with_values for date', dateStr, error, absence.dates_with_values);
        }
      }
      
      // Fallback: Check if date is within start_date and end_date range
      const startDate = new Date(absence.start_date);
      const endDate = new Date(absence.end_date);
      
      // Reset times to compare dates only
      startDate.setHours(0, 0, 0, 0);
      endDate.setHours(0, 0, 0, 0);
      const checkDate = new Date(date);
      checkDate.setHours(0, 0, 0, 0);
      
      if (checkDate >= startDate && checkDate <= endDate) {
        return {
          isFullDay: !absence.half_day,
          isHalfDay: Boolean(absence.half_day),
          isPending: absence.status === 'pending'
        };
      }
    }
    
    return { isFullDay: false, isHalfDay: false, isPending: false };
  };

  // Helper to get CRA entries for a specific day
  const getCRAEntries = (date: Date) => {
    if (!craData) return [];
    
    // Format the date to YYYY-MM-DD for comparison
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    
    return craData.filter(cra => {
      if (!cra.days_values) return false;
      
      // Cast days_values to a Record<string, number> to fix type issues
      const daysValues = cra.days_values as Record<string, number>;
      return daysValues[dateStr] > 0;
    }).map(cra => {
      const daysValues = cra.days_values as Record<string, number>;
      return {
        mission_id: cra.mission_id,
        mission_consultant_id: cra.mission_consultant_id,
        label: cra.mission?.label || 'Mission',
        days: daysValues[dateStr]
      };
    });
  };

  // Helper function to truncate text
  const truncateText = (text: string, limit: number) => {
    if (!text || text.length <= limit) return text || '';
    return text.slice(0, limit) + '...';
  };

  return (
    <div className="border rounded-lg">
      <div className="py-2 px-4 border-b font-medium text-center">
        Récapitulatif {format(selectedMonth, 'MMMM yyyy', { locale: fr })}
      </div>
      <Calendar
        mode="single"
        selected={undefined}
        onSelect={undefined} // No selection possible
        month={selectedMonth}
        locale={fr}
        weekStartsOn={1}
        className="w-full [&_.rdp-table]:h-full [&_.rdp-head_cell]:h-16"
        disableNavigation
        modifiers={{
          weekend: (date) => {
            return date.getDay() === 0 || date.getDay() === 6;
          },
          frenchHoliday: (date) => {
            return isFrenchHoliday(date).isHoliday;
          }
        }}
        modifiersClassNames={{
          weekend: "opacity-30 text-gray-400 cursor-not-allowed",
          frenchHoliday: "bg-red-50 text-red-700 cursor-not-allowed"
        }}
        components={{
          Caption: () => null,
          Day: ({ date, ...props }) => {
            // Format date string for comparison
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            const dateStr = `${year}-${month}-${day}`;
            
            const frenchHoliday = isFrenchHoliday(date);
            const holiday = isHoliday(date);
            const craEntries = getCRAEntries(date);
            const isWeekend = date.getDay() === 0 || date.getDay() === 6;
            const isOutsideCurrentMonth = date.getMonth() !== selectedMonth.getMonth();
            const isFadedDay = isOutsideCurrentMonth || isWeekend;
            
            // Handle French holidays with a special display
            if (frenchHoliday.isHoliday && !isOutsideCurrentMonth) {
              return (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div 
                        className={cn(
                          "relative flex flex-col items-center justify-between",
                          "h-16 w-20 p-1",
                          "rounded-md",
                          "bg-red-50 border border-red-100 text-red-700 cursor-not-allowed"
                        )}
                      >
                        <div className="relative w-full">
                          <time dateTime={dateStr} className="font-normal">
                            {date.getDate()}
                          </time>
                          <div className="absolute top-0 right-0">
                            {getHolidayIcon(frenchHoliday.name)}
                          </div>
                        </div>
                        <div className="flex flex-col items-center justify-center h-full">
                          <span className="text-[8px] font-medium text-center">
                            {frenchHoliday.name}
                          </span>
                        </div>
                      </div>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Jour férié : {frenchHoliday.name}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              );
            }
            
            return (
              <div 
                className={cn(
                  "relative flex flex-col items-center justify-between",
                  "h-16 w-20 p-1",
                  "rounded-md",
                  isFadedDay && "opacity-30 text-gray-400 cursor-not-allowed",
                  // Different styles for absences
                  holiday.isFullDay && !holiday.isPending && "bg-blue-100 text-blue-600 cursor-not-allowed",
                  holiday.isFullDay && holiday.isPending && "bg-blue-50 text-blue-500 cursor-not-allowed border border-dashed border-blue-300",
                  holiday.isHalfDay && !holiday.isPending && "bg-gradient-to-r from-blue-100 to-transparent text-blue-600",
                  holiday.isHalfDay && holiday.isPending && "bg-gradient-to-r from-blue-50 to-transparent text-blue-500 border-l border-dashed border-blue-300",
                  // All days are not clickable when isClickable is false
                  (!isClickable || isFadedDay || holiday.isFullDay || holiday.isHalfDay || frenchHoliday.isHoliday) && "cursor-not-allowed",
                  // Only apply hover and pointer cursor when days are clickable
                  isClickable && !isFadedDay && !holiday.isFullDay && !holiday.isHalfDay && !frenchHoliday.isHoliday && "cursor-pointer hover:bg-accent"
                )}
                onClick={() => {
                  if (isClickable && onDayClick && !isFadedDay && !holiday.isFullDay && !holiday.isHalfDay && !frenchHoliday.isHoliday) {
                    onDayClick(date);
                  }
                }}
              >
                <div className="relative w-full">
                  <time dateTime={dateStr} className="font-normal">
                    {date.getDate()}
                  </time>
                  {frenchHoliday.isHoliday ? (
                    <div className="absolute top-0 right-0">
                      {getHolidayIcon(frenchHoliday.name)}
                    </div>
                  ) : (holiday.isFullDay || holiday.isHalfDay) && (
                    <div className="absolute top-0 right-0">
                      <Icons.holiday className="h-3 w-3 text-blue-500" />
                    </div>
                  )}
                </div>
                
                {/* Show CRA entries */}
                {craEntries.length > 0 && (
                  <div className="leading-tight font-medium w-full h-full flex flex-col justify-center gap-1 px-1">
                    {craEntries.map((cra, index) => (
                      <div key={index} className="flex flex-col w-full">
                        <span className="flex justify-center items-center gap-0.5 flex-shrink-0">
                          <span className="text-[2px]">•</span>
                          <span className={cn(
                            "font-medium whitespace-nowrap",
                            craEntries.length > 1 ? "text-[6px]" : "text-[8px]"
                          )}>
                            {cra.days}j
                          </span>
                        </span>
                        <div className="flex flex-col">
                          <span className={cn(
                            "block text-center",
                            craEntries.length > 1 ? "text-[6px]" : "text-[7px]"
                          )}>
                            {truncateText(cra.label || 'Mission', 10)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          }
        }}
      />
    </div>
  );
} 