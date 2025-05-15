import { ForecastData, ConsultantWithMissions } from "@/lib/forecast";
import { EmptyState } from "./EmptyState";
import { useState, useEffect, useMemo, useCallback } from "react";
import TableSkeleton from "./TableSkeleton";
import React from "react";
import { useAbsences } from "@/hooks/useAbsences";
import { ConsultantDetailsModal } from "./ConsultantDetailsModal";
import { supabase } from "@/integrations/supabase/client";
import { useForecastData } from "@/hooks/useForecastData";
import { getWorkingDaysInMonth } from "@/lib/utils/holidays";
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { Info, ChevronUp, ChevronDown } from "lucide-react";

interface Mission {
  id: string;
  label: string;
  tjm: number;
  client: {
    name: string;
  };
}

interface MissionConsultant {
  id: string;
  mission: {
    id: string;
    label: string;
    tjm: number;
    type: 'billable' | 'internal' | 'other';
    client: {
      name: string;
    };
  };
  monthly_days: Array<{
    month: string;
    days: number;
  }>;
  status?: string;
}

interface Absence {
  id: string;
  user_id: string;
  type: string;
  start_date: string;
  end_date: string;
  half_day?: string;
  days_count: number;
  status: string;
  dates_list: string[];
  dates_with_values?: { date: string; days: number }[];
}

interface ForecastViewProps {
  data: ForecastData | null;
  year: number;
  isLoading?: boolean;
  error?: Error | null;
}

interface TeamViewProps extends ForecastViewProps {
  selectedMonth: number;
  onMonthChange: (month: number) => void;
}

interface AllForecastViewProps extends ForecastViewProps {
  selectedTeam: string;
  selectedTeamName?: string;
  selectedMonth: number;
  onMonthChange: (month: number) => void;
}

// Add type for the mission data from Supabase
interface MissionConsultantData {
  id: string;
  mission_id: string;
  consultant_id: string;
  monthly_days: Array<{ month: string; days: number; }>;
  daily_rate: number;
  missions: {
    id: string;
    label: string;
    client_id: string;
    type: string;
  };
}

function MissionTable({ missions, calculationMissions, year }: { missions: MissionConsultant[], calculationMissions?: MissionConsultant[], year: number }) {
  const months = [
    "Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec."
  ];

  // Get user_id from the consultant data
  const { data: absences } = useAbsences(year, undefined, undefined, "approved");

  // Format absence dates for tooltips
  const formatAbsenceDates = (absences: any[] | undefined, monthIndex: number) => {
    if (!absences || absences.length === 0) return "";
    
    const monthStr = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    const monthAbsences = absences.filter(absence => {
      // Check if any of the dates fall in the specified month
      const datesInMonth = absence.dates_list ? absence.dates_list.filter(date => date.startsWith(monthStr)) : [];
      return datesInMonth.length > 0;
    });
    
    if (monthAbsences.length === 0) return "";
    
    // Get month name in French
    const monthNames = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
    const monthName = monthNames[monthIndex];
    
    return monthAbsences.map(absence => {
      // Replace holidays terminology with CP
      let absenceType = absence.type;
      if (absenceType === 'holidays_current_year' || absenceType === 'holidays_previous_year') {
        absenceType = 'CP' as any; // Type assertion to avoid type error
      }
      
      // Get dates in the month
      const datesInMonth = absence.dates_list ? absence.dates_list.filter(date => date.startsWith(monthStr)) : [];
      if (datesInMonth.length === 0) return "";
      
      // Extract day numbers and sort them
      const dayNumbers = datesInMonth.map(date => new Date(date).getDate()).sort((a, b) => a - b);
      
      // Check if this is a half day and get the indicator
      const halfDayInfo = absence.half_day ? (absence.half_day === 'morning' ? ' (matin)' : ' (après-midi)') : '';
      
      // For single-day absences with half-day info, display it differently
      if (datesInMonth.length === 1 && absence.half_day) {
        return `${absenceType}: ${dayNumbers[0]} ${monthName}${halfDayInfo}`;
      }
      
      // Find consecutive ranges in the sorted day numbers
      const ranges: [number, number][] = [];
      let rangeStart = dayNumbers[0];
      let rangeEnd = dayNumbers[0];
      
      for (let i = 1; i < dayNumbers.length; i++) {
        const current = dayNumbers[i];
        const previous = dayNumbers[i - 1];
        
        if (current === previous + 1) {
          // Continue the current range
          rangeEnd = current;
        } else {
          // End the current range and start a new one
          ranges.push([rangeStart, rangeEnd]);
          rangeStart = current;
          rangeEnd = current;
        }
      }
      
      // Add the last range
      ranges.push([rangeStart, rangeEnd]);
      
      // Format the ranges
      const formattedRanges = ranges.map(([start, end]) => {
        if (start === end) {
          return `${start} ${monthName}`;
        } else {
          return `Du ${start} au ${end} ${monthName}`;
        }
      });
      
      // Add half-day information only if it's a single day or the last day of the absence
      const lastDayOfAbsence = new Date(absence.end_date).getDate();
      const isLastDayInThisMonth = dayNumbers.includes(lastDayOfAbsence);
      
      // If the last day of the absence is in this month and it's a half day, mention it
      if (isLastDayInThisMonth && absence.half_day) {
        return `${absenceType}: ${formattedRanges.join(', ')}${halfDayInfo}`;
      }
      
      return `${absenceType}: ${formattedRanges.join(', ')}`;
    }).join('\n');
  };

  // Use calculationMissions for metrics if provided, otherwise use all missions
  const missionsForCalculations = calculationMissions || missions;

  // Sort missions: billable first (grouped by client), then internal
  const sortedMissions = useMemo(() => {
    // First separate missions by type
    const billableMissions = missions.filter(m => m.mission.type === 'billable');
    const internalMissions = missions.filter(m => m.mission.type === 'internal');
    const otherMissions = missions.filter(m => m.mission.type !== 'billable' && m.mission.type !== 'internal');
    
    // Group missions by mission ID
    const missionGroups: Record<string, MissionConsultant[]> = {};
    
    // Combine all missions for grouping by mission ID
    const allMissions = [...billableMissions, ...internalMissions, ...otherMissions];
    
    allMissions.forEach(mission => {
      const missionId = mission.mission.id;
      if (!missionGroups[missionId]) {
        missionGroups[missionId] = [];
      }
      missionGroups[missionId].push(mission);
    });
    
    // Merge missions with the same ID
    const uniqueMissions: MissionConsultant[] = [];
    
    Object.values(missionGroups).forEach(group => {
      if (group.length === 1) {
        // If only one mission with this ID, use it as is
        uniqueMissions.push(group[0]);
      } else {
        // Merge multiple missions with the same ID
        const baseMission = { ...group[0] };
        
        // Initialize merged monthly_days with zeros for each month
        const mergedMonthlyDays: Array<{ month: string; days: number }> = [];
        
        // Get all unique months across all missions in the group
        const uniqueMonths = new Set<string>();
        group.forEach(mission => {
          mission.monthly_days.forEach(md => uniqueMonths.add(md.month));
        });
        
        // Initialize with zeros
        uniqueMonths.forEach(month => {
          mergedMonthlyDays.push({ month, days: 0 });
        });
        
        // Sum the days for each month
        group.forEach(mission => {
          mission.monthly_days.forEach(md => {
            const existingMonth = mergedMonthlyDays.find(item => item.month === md.month);
            if (existingMonth) {
              existingMonth.days += md.days;
            }
          });
        });
        
        // Update the monthly_days in the base mission
        baseMission.monthly_days = mergedMonthlyDays;
        
        uniqueMissions.push(baseMission);
      }
    });
    
    // Now group the unique missions again by type and client
    const uniqueBillableMissions = uniqueMissions.filter(m => m.mission.type === 'billable');
    const uniqueInternalMissions = uniqueMissions.filter(m => m.mission.type === 'internal');
    const uniqueOtherMissions = uniqueMissions.filter(m => m.mission.type !== 'billable' && m.mission.type !== 'internal');
    
    // Group billable missions by client
    const clientGroups: Record<string, MissionConsultant[]> = {};
    
    uniqueBillableMissions.forEach(mission => {
      const clientName = mission.mission.client?.name || 'Unnamed Client';
      if (!clientGroups[clientName]) {
        clientGroups[clientName] = [];
      }
      clientGroups[clientName].push(mission);
    });
    
    // Flatten the grouped billable missions
    const sortedBillableMissions = Object.values(clientGroups).flat();
    
    // Combine all mission types in the desired order
    return [...sortedBillableMissions, ...uniqueInternalMissions, ...uniqueOtherMissions];
  }, [missions]);

  // Calculate absence days per month
  const absenceDays = months.map((_, index) => {
    const month = index + 1;
    const monthStr = `${year}-${String(month).padStart(2, '0')}`;

    return absences?.reduce((total, absence) => {
      // Use dates_with_values field if available
      if (absence.dates_with_values?.length) {
        return total + absence.dates_with_values
          .filter(item => item.date.startsWith(monthStr))
          .reduce((sum, item) => sum + item.days, 0);
      }
      
      // Fallback to old calculation method
      // Generate dates list between start and end date
      const dates = [];
      const currentDate = new Date(absence.start_date);
      const endDate = new Date(absence.end_date);
      
      while (currentDate <= endDate) {
        dates.push(currentDate.toISOString().split('T')[0]);
        currentDate.setDate(currentDate.getDate() + 1);
      }

      // Count days in this month
      const daysInMonth = dates.filter(date => 
        date.startsWith(monthStr)
      ).length;

      if (daysInMonth > 0) {
        // If this is the last date and it's a half day
        const isLastDayInMonth = dates
          .filter(date => date.startsWith(monthStr))
          .includes(dates[dates.length - 1]);

        if (isLastDayInMonth && absence.half_day) {
          return total + daysInMonth - 0.5;
        }
        return total + daysInMonth;
      }
      return total;
    }, 0) || 0;
  });

  // Calculate metrics for each month
  const workingDays = Array(12).fill(0).map((_, index) => 
    getWorkingDaysInMonth(year, index)
  );
  
  // Function to check if a month is in the past
  const isPastMonth = (monthIndex: number) => {
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth(); // 0-indexed
    
    return (year < currentYear) || (year === currentYear && monthIndex < currentMonth);
  };
  
  // Check if this is the current month or a future month
  const isCurrentOrFutureMonth = (monthIndex: number) => {
    const currentDate = new Date();
    return (year === currentDate.getFullYear() && monthIndex >= currentDate.getMonth()) ||
           (year > currentDate.getFullYear());
  };
  
  // Calculate total days declared per month
  const totalDaysDeclared = months.map((_, i) => {
    const monthStr = `${year}-${String(i + 1).padStart(2, '0')}`;
    
    // We should use the provided missions directly, which already have CRA data incorporated
    // for past months in PersonalForecastView
    return missions.reduce((total, mission) => {
      // Get days from either CRA data (already incorporated in missions) or allocation
      const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
      // For past months (not including current month), exclude pipeline missions
      if (isPastMonth(i) && mission.status === 'pipeline') {
        return total;
      }
      return total + days;
    }, 0);
  });
  
  // Calculate billable days per month (excluding internal missions and pipeline)
  const totalDaysBilled = Array(12).fill(0).map((_, index) => {
    const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
    return missions
      .filter(mission => mission.mission.type === 'billable' && mission.status !== 'pipeline')
      .reduce((total, mission) => {
        const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
        return total + days;
      }, 0);
  });
  
  // Calculate billable days per month (including pipeline for current and future months)
  const totalBillableDaysWithPipe = Array(12).fill(0).map((_, index) => {
    const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
    
    if (isPastMonth(index)) {
      // For past months (excluding current month), use only non-pipeline missions
      return missions
        .filter(mission => mission.mission.type === 'billable' && mission.status !== 'pipeline')
        .reduce((total, mission) => {
          const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
          return total + days;
        }, 0);
    } else {
      // For current and future months, include pipeline missions
      return missions
        .filter(mission => mission.mission.type === 'billable')
        .reduce((total, mission) => {
          const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
          return total + days;
        }, 0);
    }
  });
  
  // Calculate inter-contract days
  const intercontractDays = workingDays.map((days, index) => {
    return Math.max(0, days - totalDaysDeclared[index] - absenceDays[index]);
  });
  
  // Calculate staffing rate (production rate)
  const staffingRate = workingDays.map((days, index) => {
    // Adjust working days by subtracting absence days
    const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
    
    // Calculate days to use for the staffing rate
    let daysToUse = totalDaysDeclared[index];
    
    // For current and future months, exclude days from pipeline missions
    if (isCurrentOrFutureMonth(index)) {
      const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
      const pipelineDays = missions
        .filter(mission => mission.status === 'pipeline')
        .reduce((total, mission) => {
          const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
          return total + days;
        }, 0);
      
      daysToUse = Math.max(0, daysToUse - pipelineDays);
    }
    
    return adjustedWorkingDays > 0 ? (daysToUse / adjustedWorkingDays) * 100 : 0;
  });
  
  // Calculate billing rate (excluding pipeline)
  const billingRateWithoutPipe = workingDays.map((days, index) => {
    const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
    
    // For both past and future months, use the same source of data as totalDaysBilled
    // but get it from 'missions' parameter which already has CRA data incorporated
    const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
    const billableDays = missions
      .filter(mission => mission.mission.type === 'billable' && mission.status !== 'pipeline')
      .reduce((total, mission) => {
        const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
        return total + days;
      }, 0);

    return adjustedWorkingDays > 0 ? (billableDays / adjustedWorkingDays) * 100 : 0;
  });
  
  // Calculate billing rate (including pipeline for current and future months)
  const billingRateWithPipe = workingDays.map((days, index) => {
    const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
    
    // Check if this is the current month or a future month
    const isCurrentOrFutureMonth = (() => {
      const currentDate = new Date();
      return (year === currentDate.getFullYear() && index >= currentDate.getMonth()) ||
            (year > currentDate.getFullYear());
    })();
    
    // Get billable days depending on month (past or future)
    const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
    let billableDays;
    
    if (isPastMonth(index)) {
      // For past months (excluding current month), exclude pipeline missions
      billableDays = missions
        .filter(mission => mission.mission.type === 'billable' && mission.status !== 'pipeline')
        .reduce((total, mission) => {
          const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
          return total + days;
        }, 0);
    } else {
      // For current and future months, include all billable missions
      billableDays = missions
        .filter(mission => mission.mission.type === 'billable')
        .reduce((total, mission) => {
          const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
          return total + days;
        }, 0);
    }
    
    return adjustedWorkingDays > 0 ? (billableDays / adjustedWorkingDays) * 100 : 0;
  });
  
  // Calculate invoicing rate (excluding pipeline)
  const invoicingRateWithoutPipe = workingDays.map((days, index) => {
    const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
    
    // For both past and future months, use billable missions excluding pipeline
    const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
    const billableDays = missions
      .filter(mission => mission.mission.type === 'billable' && mission.status !== 'pipeline')
      .reduce((total, mission) => {
        const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
        return total + days;
      }, 0);
    
    return adjustedWorkingDays > 0 ? (billableDays / adjustedWorkingDays) * 100 : 0;
  });
  
  // Calculate invoicing rate (including pipeline for current and future months)
  const invoicingRateWithPipe = workingDays.map((days, index) => {
    const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
    
    // Use the same calculation as billingRateWithPipe
    const isCurrentOrFutureMonth = (() => {
      const currentDate = new Date();
      return (year === currentDate.getFullYear() && index >= currentDate.getMonth()) ||
            (year > currentDate.getFullYear());
    })();
    
    // Get billable days depending on month (past or future)
    const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
    let billableDays;
    
    if (isPastMonth(index)) {
      // For past months (excluding current month), exclude pipeline missions
      billableDays = missions
        .filter(mission => mission.mission.type === 'billable' && mission.status !== 'pipeline')
        .reduce((total, mission) => {
          const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
          return total + days;
        }, 0);
    } else {
      // For current and future months, include all billable missions
      billableDays = missions
        .filter(mission => mission.mission.type === 'billable')
        .reduce((total, mission) => {
          const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
          return total + days;
        }, 0);
    }
    
    return adjustedWorkingDays > 0 ? (billableDays / adjustedWorkingDays) * 100 : 0;
  });

  // Helper function to style past vs. future months
  const getFutureMonthStyle = (monthIndex: number) => {
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth(); // 0-indexed
    
    return (year < currentYear) || (year === currentYear && monthIndex < currentMonth)
      ? 'opacity-50'
      : '';
  };

  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="border-b">
          <th className="text-left py-1.5 px-2.5">Missions / Absences</th>
          <th className="text-right py-1.5 px-2.5">TJM</th>
          {months.map(month => (
            <th key={month} className="text-right py-1.5 px-2.5">{month}</th>
          ))}
        </tr>
      </thead>
      <tbody>
          {/* Add Absences row */}
          <tr className="border-b bg-gray-50">
          <td className="py-1.5 px-2.5 font-medium">Absences</td>
          <td className="text-right py-1.5 px-2.5">-</td>
          {absenceDays.map((days, index) => (
            <td key={index} className="text-right py-1.5 px-2.5">
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className={days > 0 ? "cursor-help" : ""}>
                      {days > 0 ? days : '-'}
                    </span>
                  </TooltipTrigger>
                  {days > 0 && (
                    <TooltipContent className="max-w-sm whitespace-pre-line">
                      {formatAbsenceDates(absences, index)}
                    </TooltipContent>
                  )}
                </Tooltip>
              </TooltipProvider>
            </td>
          ))}
        </tr>
        {sortedMissions.map(mission => {
          const isPipeline = mission.status === 'pipeline';
          return (
            <tr key={mission.id} className={`border-b ${isPipeline ? 'bg-purple-50' : ''}`}>
              <td className="py-1.5 px-2.5 max-w-[220px] break-words">
                <div className="flex flex-col gap-1">
                  <span>{mission.mission.label}</span>
                  <div className="flex gap-1 mt-0.5">
                    {isPipeline && (
                      <span className="px-2 py-1 text-xs font-medium rounded-md bg-purple-100 text-purple-800">
                        Pipeline
                      </span>
                    )}
                    <span className={`px-2 py-1 text-xs font-medium rounded-md ${
                      mission.mission.type === 'billable' 
                        ? 'bg-green-100 text-green-800' 
                        : 'bg-gray-100 text-gray-800'
                    }`}>
                      {mission.mission.type === 'billable' ? 'Facturable' : 'Interne'}
                    </span>
                  </div>
                </div>
              </td>
              <td className="text-right py-1.5 px-2.5">{mission.mission.tjm}€</td>
              {months.map((_, index) => {
                const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
                const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
                
                // Determine if this is a past month (CRA data would be used)
                const isPastMonthValue = isPastMonth(index);
                const isCraData = isPastMonthValue && !mission.status?.includes('pipeline');
                const textColorClass = isPipeline ? 'text-purple-700' : '';
                
                return (
                  <td key={monthStr} className={`text-right py-1.5 px-2.5 ${textColorClass}`}>
                    {days ? (
                      <span 
                        className={isCraData ? 'bg-blue-100 rounded px-1 py-0.5 cursor-help' : ''}
                        title={isCraData ? "Jours issus du CRA" : ""}
                      >
                        {days.toFixed(1)}
                      </span>
                    ) : '-'}
                  </td>
                );
              })}
            </tr>
          );
        })}
        
        {/* Metrics section with separator */}
        <tr className="border-b bg-blue-100">
          <td colSpan={14} className="py-1.5 px-2.5 font-semibold text-blue-800">Métriques</td>
        </tr>
        
        {/* Metrics rows */}
        <tr className="border-b hover:bg-gray-50">
          <td className="py-1.5 px-2.5 font-medium">Jours ouvrés</td>
          <td className="text-right py-1.5 px-2.5">-</td>
          {workingDays.map((days, i) => (
            <td key={i} className="text-right py-1.5 px-2.5">{days}</td>
          ))}
        </tr>
        <tr className="border-b hover:bg-gray-50">
          <td className="py-1.5 px-2.5 font-medium">
            <div className="flex items-center gap-2">
              Jours déclarés
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger>
                    <Info className="h-4 w-4 text-muted-foreground" />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Utilise les jours réels du CRA pour les mois passés, et les jours prévus pour les mois futurs.</p>
                    <p>Les jours en pipe sont exclus pour les mois passés mais inclus pour les mois futurs.</p>
                    <p>Les valeurs avec un <span className="bg-blue-100 rounded px-1 py-0.5">fond bleu</span> indiquent des données CRA.</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </td>
          <td className="text-right py-1.5 px-2.5">-</td>
          {totalDaysDeclared.map((days, i) => (
            <td key={i} className="text-right py-1.5 px-2.5">
              <span 
                className={isPastMonth(i) ? 'bg-blue-100 rounded px-1 py-0.5 cursor-help' : ''}
                title={isPastMonth(i) ? "Valeur basée sur les données CRA" : ""}
              >
                {days.toFixed(1)}
              </span>
            </td>
          ))}
        </tr>
        <tr className="border-b hover:bg-gray-50">
          <td className="py-1.5 px-2.5 font-medium">Jours facturés</td>
          <td className="text-right py-1.5 px-2.5">-</td>
          {totalDaysBilled.map((days, i) => (
            <td key={i} className="text-right py-1.5 px-2.5">
              <span 
                className={isPastMonth(i) ? 'bg-blue-100 rounded px-1 py-0.5 cursor-help' : ''}
                title={isPastMonth(i) ? "Valeur basée sur les données CRA" : ""}
              >
                {days.toFixed(1)}
              </span>
            </td>
          ))}
        </tr>
        <tr className="border-b hover:bg-gray-50">
          <td className="py-1.5 px-2.5 font-medium">Absences</td>
          <td className="text-right py-1.5 px-2.5">-</td>
          {absenceDays.map((days, i) => (
            <td key={i} className="text-right py-1.5 px-2.5">
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className={days > 0 ? "cursor-help" : ""}>
                      {days > 0 ? days.toFixed(1) : '-'}
                    </span>
                  </TooltipTrigger>
                  {days > 0 && (
                    <TooltipContent className="max-w-sm whitespace-pre-line">
                      {formatAbsenceDates(absences, i)}
                    </TooltipContent>
                  )}
                </Tooltip>
              </TooltipProvider>
            </td>
          ))}
        </tr>
        <tr className="border-b hover:bg-gray-50">
          <td className="py-1.5 px-2.5 font-medium">Inter-contrat</td>
          <td className="text-right py-1.5 px-2.5">-</td>
          {intercontractDays.map((days, i) => (
            <td key={i} className="text-right py-1.5 px-2.5">{days.toFixed(1)}</td>
          ))}
        </tr>
        <tr className="border-b hover:bg-gray-50">
          <td className="py-1.5 px-2.5 font-medium">Taux de staffing</td>
          <td className="text-right py-1.5 px-2.5">-</td>
          {staffingRate.map((rate, i) => (
            <td key={i} className="text-right py-1.5 px-2.5">
              <span 
                className={isPastMonth(i) ? 'bg-blue-100 rounded px-1 py-0.5 cursor-help' : ''}
                title={isPastMonth(i) ? "Valeur basée sur les données CRA" : ""}
              >
                {Math.round(rate)}%
              </span>
            </td>
          ))}
        </tr>
        <tr className="border-b hover:bg-gray-50">
          <td className="py-1.5 px-2.5 font-medium">Taux de facturation (hors pipe)</td>
          <td className="text-right py-1.5 px-2.5">-</td>
          {billingRateWithoutPipe.map((rate, i) => (
            <td key={i} className="text-right py-1.5 px-2.5">
              <span 
                className={isPastMonth(i) ? 'bg-blue-100 rounded px-1 py-0.5 cursor-help' : ''}
                title={isPastMonth(i) ? "Valeur basée sur les données CRA" : ""}
              >
                {Math.round(rate)}%
              </span>
            </td>
          ))}
        </tr>
        <tr className="border-b hover:bg-gray-50">
          <td className="py-1.5 px-2.5 font-medium">Taux de facturation (avec pipe)</td>
          <td className="text-right py-1.5 px-2.5">-</td>
          {billingRateWithPipe.map((rate, i) => (
            <td key={i} className="text-right py-1.5 px-2.5">
              <span 
                className={isPastMonth(i) ? 'bg-blue-100 rounded px-1 py-0.5 cursor-help' : ''}
                title={isPastMonth(i) ? "Valeur basée sur les données CRA" : ""}
              >
                {Math.round(rate)}%
              </span>
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

export function PersonalForecastView({ data, year, isLoading, error }: ForecastViewProps) {
  const [reportedDays, setReportedDays] = useState<Record<string, number[]>>({});
  const [totalDaysDeclaredFromCra, setTotalDaysDeclaredFromCra] = useState<number[]>(Array(12).fill(0));
  const [isDataLoaded, setIsDataLoaded] = useState(false);

  // Fetch CRA data for past months
  useEffect(() => {
    const fetchCraData = async () => {
      if (!data?.consultants?.[0]?.id) return;
      
      try {
        // Get consultant ID
        const consultantId = data.consultants[0].id;
        
        // Initialize arrays to hold data for each month
        const totalDaysDeclaredFromCra = Array(12).fill(0);
        let missionReportedDays: Record<string, number[]> = {};
        
        // Get CRA data for this consultant for the selected year
        const yearStart = `${year}-01-01`;
        const yearEnd = `${year}-12-31`;
        
        // Query to get CRA entries with date in the selected year range
        const { data: craData, error } = await supabase
          .from('cra')
          .select('*')
          .eq('user_id', consultantId)
          .gte('date', yearStart)
          .lte('date', yearEnd);
          
        // Second query to fetch entries with days_values that might not be caught by date range
        const { data: craDataWithDaysValues, error: daysValuesError } = await supabase
          .from('cra')
          .select('*')
          .eq('user_id', consultantId)
          .not('days_values', 'is', null);
        
        // Combine results, deduplicating by ID
        const combinedCraData = [...(craData || [])];
        if (craDataWithDaysValues?.length) {
          const existingIds = new Set(combinedCraData.map(entry => entry.id));
          craDataWithDaysValues.forEach(entry => {
            if (!existingIds.has(entry.id)) {
              combinedCraData.push(entry);
            }
          });
        }
        
        if (error || daysValuesError) {
          console.error('Error fetching CRA data:', error || daysValuesError);
        } else {
          // Create a map of unique mission IDs
          const uniqueMissionIds = new Set<string>();
          data.consultants[0].missions.forEach(mission => {
            if (mission.mission?.id) {
              uniqueMissionIds.add(mission.mission.id);
            }
          });
          
          // Initialize missionReportedDays with zeroes for all months for each unique mission
          uniqueMissionIds.forEach(missionId => {
            missionReportedDays[missionId] = Array(12).fill(0);
          });
          
          // Process CRA data
          if (combinedCraData && combinedCraData.length > 0) {
            combinedCraData.forEach(cra => {
              const missionId = cra.mission_id;
              
              // Skip if no mission ID
              if (!missionId) return;
              
              // Initialize array for this mission if not exists (might be needed for missions not in the consultant.missions list)
              if (!missionReportedDays[missionId]) {
                missionReportedDays[missionId] = Array(12).fill(0);
              }
              
              // Prioritize days_values if available (contains more detailed information)
              // Otherwise fall back to the date field and days_count
              if (cra.days_values) {
                try {
                  // Parse JSON if it's a string
                  let daysValues = cra.days_values;
                  if (typeof daysValues === 'string') {
                    try {
                      daysValues = JSON.parse(daysValues);
                    } catch (e) {
                      console.error('Failed to parse days_values JSON string:', e);
                      return; // Skip this entry
                    }
                  }
                  
                  if (daysValues && typeof daysValues === 'object') {
                    // Process each day's value
                    Object.entries(daysValues).forEach(([dateStr, value]) => {
                      if (!value) return;
                      
                      // Convert value to number
                      const numValue = typeof value === 'number' ? value : 
                                      typeof value === 'string' ? parseFloat(value) : 0;
                      
                      if (numValue <= 0) return;
                      
                      // Extract month from date string
                      let month = -1;
                      
                      if (dateStr.includes('-')) {
                        // Format: "2025-03-06"
                        const parts = dateStr.split('-');
                        if (parts.length >= 2) {
                          // Verify year matches selected year
                          const dateYear = parseInt(parts[0], 10);
                          if (dateYear !== year) return;
                          
                          month = parseInt(parts[1], 10) - 1; // 0-indexed
                        }
                      } else if (dateStr.match(/^\d{8}$/)) {
                        // Format: "20250306"
                        const dateYear = parseInt(dateStr.substring(0, 4), 10);
                        if (dateYear !== year) return;
                        
                        month = parseInt(dateStr.substring(4, 6), 10) - 1;
                      }
                      
                      // Skip if invalid month
                      if (month < 0 || month > 11) return;
                      
                      // Add to totals
                      missionReportedDays[missionId][month] += numValue;
                      totalDaysDeclaredFromCra[month] += numValue;
                    });
                  }
                } catch (e) {
                  console.error('Error processing days_values for mission', missionId, e);
                }
              } 
              // Only process date and days_count if days_values wasn't processed
              else if (cra.date) {
                const date = new Date(cra.date);
                const month = date.getMonth();
                const value = parseFloat(cra.days_count) || 0;
                
                if (value > 0) {
                  missionReportedDays[missionId][month] += value;
                  totalDaysDeclaredFromCra[month] += value;
                }
              }
            });
          }
          
          // Update state with processed data
          setReportedDays(missionReportedDays);
          setTotalDaysDeclaredFromCra(totalDaysDeclaredFromCra);
        }
      } catch (error) {
        console.error('Error fetching or processing CRA data:', error);
      }
      
      setIsDataLoaded(true);
    };
    
    fetchCraData();
  }, [data, year]);

  useEffect(() => {
    // If we don't have any consultant data yet, return early
    if (!data?.consultants?.[0]?.id) return;
    
    const fetchAllMissionConsultantData = async () => {
      try {
        const consultantId = data.consultants[0].id;
        
        // Fetch all mission consultants for this consultant
        const { data: missionConsultantsData, error } = await supabase
          .from('mission_consultants')
          .select(`
            id,
            mission_id,
            consultant_id,
            monthly_days,
            daily_rate,
            status,
            missions (
              id,
              label,
              client_id,
              type,
              clients (
                id,
                name
              )
            )
          `)
          .eq('consultant_id', consultantId);
        
        if (error) {
          throw error;
        }
        
        if (missionConsultantsData && missionConsultantsData.length > 0) {
          // Group mission consultants by mission ID
          const missionGroups: Record<string, MissionConsultant[]> = {};
          
          missionConsultantsData.forEach(mc => {
            if (!mc.missions) return;
            
            // Get mission data
            const mission = Array.isArray(mc.missions) ? mc.missions[0] : mc.missions;
            if (!mission) return;
            
            // Get client name using type assertions for safety
            let clientName = 'Sans client';
            if (mission.clients) {
              const clientData = mission.clients as any;
              if (Array.isArray(clientData)) {
                clientName = clientData[0]?.name || 'Sans client';
              } else {
                clientName = clientData.name || 'Sans client';
              }
            }
            
            // Only include missions with data for the selected year
            const monthlyDays = mc.monthly_days || [];
            const hasDataForYear = monthlyDays.some(md => 
              md.month.startsWith(`${year}-`)
            );
            
            if (hasDataForYear) {
              // Filter monthly_days to only include data for the selected year
              const filteredMonthlyDays = monthlyDays.filter(md => 
                md.month.startsWith(`${year}-`)
              );
              
              // Create a MissionConsultant object
              const missionConsultant: MissionConsultant = {
                id: mc.id,
                mission: {
                  id: mission.id || '',
                  label: mission.label || '',
                  tjm: mc.daily_rate,
                  type: (mission.type as 'billable' | 'internal' | 'other') || 'other',
                  client: {
                    name: clientName
                  }
                },
                monthly_days: filteredMonthlyDays,
                status: mc.status
              };
              
              // Add to the mission group
              const missionId = mission.id;
              if (!missionGroups[missionId]) {
                missionGroups[missionId] = [];
              }
              missionGroups[missionId].push(missionConsultant);
            }
          });
          
          // Merge missions within each group
          const mergedMissions: MissionConsultant[] = [];
          
          Object.entries(missionGroups).forEach(([missionId, missions]) => {
            if (missions.length === 1) {
              // No need to merge if there's only one
              mergedMissions.push(missions[0]);
            } else {
              // Create a base mission using the first mission's metadata
              const baseMission = { ...missions[0] };
              
              // Create a set of all months across all mission consultants
              const allMonths = new Set<string>();
              missions.forEach(mission => {
                mission.monthly_days.forEach(md => {
                  allMonths.add(md.month);
                });
              });
              
              // Initialize merged monthly days with zeros
              const mergedMonthlyDays: Array<{ month: string; days: number }> = 
                Array.from(allMonths).map(month => ({ month, days: 0 }));
              
              // Sum up days for each month
              missions.forEach(mission => {
                mission.monthly_days.forEach(md => {
                  const monthEntry = mergedMonthlyDays.find(item => item.month === md.month);
                  if (monthEntry) {
                    monthEntry.days += md.days;
                  }
                });
              });
              
              // Sort months chronologically
              mergedMonthlyDays.sort((a, b) => a.month.localeCompare(b.month));
              
              // Update base mission with merged monthly days
              baseMission.monthly_days = mergedMonthlyDays;
              
              mergedMissions.push(baseMission);
            }
          });
          
          // Update the consultant's missions with our merged data
          if (data.consultants && data.consultants[0]) {
            data.consultants[0].missions = mergedMissions;
          }
        }
        
        setIsDataLoaded(true);
      } catch (error) {
        console.error('Error fetching or processing mission consultants data:', error);
        setIsDataLoaded(true);
      }
    };
    
    fetchAllMissionConsultantData();
  }, [data, year]);

  if (isLoading || !isDataLoaded) return <TableSkeleton />;
  if (error) return <div>Error loading forecast: {(error as Error).message}</div>;
  if (!data) return <EmptyState message="Données non disponibles" />;
  if (!data.consultants?.[0]?.missions?.length) {
    return <EmptyState message="Aucune mission pour cette année" />;
  }

  // Function to check if a month is in the past
  const isPastMonth = (monthIndex: number) => {
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth(); // 0-indexed
    
    return (year < currentYear) || (year === currentYear && monthIndex < currentMonth);
  };
  
  // Check if this is the current month or a future month
  const isCurrentOrFutureMonth = (monthIndex: number) => {
    const currentDate = new Date();
    return (year === currentDate.getFullYear() && monthIndex >= currentDate.getMonth()) ||
           (year > currentDate.getFullYear());
  };
  
  // Get all missions, already merged by mission ID in the useEffect
  const missions = data.consultants[0].missions;
  
  // Separate missions by type
  const billableMissions = missions.filter(m => m.mission.type === 'billable');
  const internalMissions = missions.filter(m => m.mission.type !== 'billable');
  
  // Further separate billable missions by status
  const billableSignedMissions = billableMissions.filter(m => m.status !== 'pipeline');
  const billablePipelineMissions = billableMissions.filter(m => m.status === 'pipeline');
  
  // Group billable signed missions by client
  const clientGroups: Record<string, MissionConsultant[]> = {};
  billableSignedMissions.forEach(mission => {
    const clientName = mission.mission.client?.name || 'Sans client';
    if (!clientGroups[clientName]) {
      clientGroups[clientName] = [];
    }
    clientGroups[clientName].push(mission);
  });
  
  // Group billable pipeline missions by client
  const pipelineClientGroups: Record<string, MissionConsultant[]> = {};
  billablePipelineMissions.forEach(mission => {
    const clientName = mission.mission.client?.name || 'Sans client';
    if (!pipelineClientGroups[clientName]) {
      pipelineClientGroups[clientName] = [];
    }
    pipelineClientGroups[clientName].push(mission);
  });
  
  // Flatten grouped billable missions
  const sortedBillableSignedMissions = Object.keys(clientGroups).sort().flatMap(client => clientGroups[client]);
  const sortedBillablePipelineMissions = Object.keys(pipelineClientGroups).sort().flatMap(client => pipelineClientGroups[client]);
  
  // Combine all missions in the desired order:
  // 1. Billable signed missions grouped by client
  // 2. Billable pipeline missions grouped by client
  // 3. Internal missions
  const sortedMissions = [...sortedBillableSignedMissions, ...sortedBillablePipelineMissions, ...internalMissions];
  
  // Enhance missions with CRA data for past months
  const enhancedMissions = sortedMissions.map(mission => {
    // Create a deep copy of the mission object
    const enhancedMission = { ...mission, monthly_days: [...mission.monthly_days] };
    
    // Check if mission is pipeline
    const isPipeline = mission.status === 'pipeline';
    
    // For past months, check if we have CRA data and replace allocation days
    // Only for non-pipeline missions
    if (!isPipeline && mission.mission?.id && reportedDays[mission.mission.id]) {
      enhancedMission.monthly_days = enhancedMission.monthly_days.map((md) => {
        const month = parseInt(md.month.split('-')[1], 10) - 1; // Convert '2024-01' to 0 (January)
        const monthStr = md.month; // Keep the original month string format
        
        // For past months with CRA data, replace allocation days with reported days
        if (isPastMonth(month) && reportedDays[mission.mission.id][month] > 0) {
          return {
            month: monthStr,
            days: reportedDays[mission.mission.id][month]
          };
        }
        
        // For future months or no CRA data, keep original allocation
        return md;
      });
    }
    
    return enhancedMission;
  });

  // Calculate total days declared from missions for future months
  const totalDaysDeclaredFromMissions = Array(12).fill(0).map((_, index) => {
    const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
    return missions.reduce((total, mission) => {
      const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
      return total + days;
    }, 0);
  });

  // Use CRA data for past months and mission allocations for future months
  const totalDaysDeclared = Array(12).fill(0).map((_, index) => {
    if (isPastMonth(index) && totalDaysDeclaredFromCra[index] > 0) {
      return totalDaysDeclaredFromCra[index];
    } else {
      return totalDaysDeclaredFromMissions[index];
    }
  });

  // Return the MissionTable component with all missions
  // Important: We're passing all missions to ensure pipeline missions are included for billingRateWithPipe calculation
  return (
    <div>
      <div className="flex flex-wrap gap-3 mb-4 text-xs mt-4">
        <div className="flex items-center gap-1">
          <span className="w-5 h-5 inline-flex items-center justify-center bg-purple-50 border border-purple-200 rounded-sm text-purple-600 text-[10px]">XX</span>
          <span>Pipeline</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="w-5 h-5 inline-flex items-center justify-center bg-blue-100 border border-blue-200 rounded-sm text-[10px]">XX</span>
          <span>Données CRA</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="w-5 h-5 inline-flex items-center justify-center border border-gray-200 rounded-sm text-[10px]">XX</span>
          <span>Jours prévus signés</span>
        </div>
      </div>
      <MissionTable 
        missions={enhancedMissions} 
        calculationMissions={missions} 
        year={year} 
      />
    </div>
  );
}

export function TeamForecastView({ 
  data, 
  year, 
  isLoading, 
  error,
  selectedMonth,
  onMonthChange = () => {}
}: TeamViewProps) {
  const [selectedConsultant, setSelectedConsultant] = useState<ConsultantWithMissions | null>(null);
  const [missionsCountMap, setMissionsCountMap] = useState<Record<string, number>>({});
  const [absenceDaysMap, setAbsenceDaysMap] = useState<Record<string, number>>({});
  const [productionRates, setProductionRates] = useState<Record<string, number>>({});
  const [invoicingRatesExclPipe, setInvoicingRatesExclPipe] = useState<Record<string, number>>({});
  const [invoicingRatesInclPipe, setInvoicingRatesInclPipe] = useState<Record<string, number>>({});
  const [managedConsultants, setManagedConsultants] = useState<string[]>([]);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [isAllTeams, setIsAllTeams] = useState(false);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc' | null>(null);
  const [sortColumn, setSortColumn] = useState<'production' | 'invoicing' | 'invoicingPipe' | null>(null);
  
  // Get all absences for tooltips - moved to top level to follow React hooks rules
  const { data: allAbsences } = useAbsences(year, undefined, undefined, "approved");

  // Format absence dates for tooltips
  const getAbsencesTooltip = useCallback((consultantId: string) => {
    if (!allAbsences || allAbsences.length === 0) return "";
    
    // Filter absences for this consultant
    const consultantAbsences = allAbsences.filter(absence => absence.user_id === consultantId);
    if (consultantAbsences.length === 0) return "";
    
    // Filter by selected month if needed
    const filteredAbsences = selectedMonth > 0 
      ? consultantAbsences.filter(absence => {
          const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
          return absence.dates_list ? absence.dates_list.some(date => date.startsWith(monthStr)) : false;
        })
      : consultantAbsences;
    
    if (filteredAbsences.length === 0) return "";
    
    // Format the absences for display
    return filteredAbsences.map(absence => {
      // Replace holidays terminology with CP
      let absenceType = absence.type;
      if (absenceType === 'holidays_current_year' || absenceType === 'holidays_previous_year') {
        absenceType = 'CP' as any; // Type assertion to avoid type error
      }
      
      const absenceStartDate = new Date(absence.start_date);
      const absenceEndDate = new Date(absence.end_date);
      
      // Format as "Du dd/mm au dd/mm" (French format)
      const formatDate = (date: Date) => {
        return `${date.getDate().toString().padStart(2, '0')}/${(date.getMonth() + 1).toString().padStart(2, '0')}`;
      };
      
      return `${absenceType}: Du ${formatDate(absenceStartDate)} au ${formatDate(absenceEndDate)} (${absence.days_count} jours)`;
    }).join('\n');
  }, [allAbsences, selectedMonth, year]);
  
  // Fetch current user's managed consultants
  useEffect(() => {
    const fetchManagedConsultants = async () => {
      try {
        // Get current user
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          console.log('No authenticated user found');
          setIsDataLoaded(true);
          return;
        }
        
        console.log('Current user:', user.id);
        
        try {
          // Get user role to check if admin or manager
          const { data: roleData, error: roleError } = await supabase
            .from('user_roles')
            .select('role')
            .eq('user_id', user.id)
            .single();
            
          if (roleError) {
            console.error('Error fetching user role:', roleError);
            setIsDataLoaded(true);
            return;
          }
          
          // If user is admin or manager, they can see all consultants
          const isAdminOrManager = roleData?.role === 'admin' || roleData?.role === 'manager';
          
          if (isAdminOrManager) {
            console.log('User is admin or manager, showing all consultants');
            setManagedConsultants([]); // Empty array means show all
            setIsDataLoaded(true);
            return;
          }
          
          // For non-admin/manager users, get only managed consultants
          const { data: profileData, error: profileError } = await supabase
            .from('profiles')
            .select('managed')
            .eq('id', user.id)
            .single();
            
          if (profileError) {
            console.error('Error fetching profile data:', profileError);
            setIsDataLoaded(true);
            return;
          }
          
          console.log('Profile data:', profileData);
          
          // Check if user has managed consultants
          if (profileData?.managed && Array.isArray(profileData.managed) && profileData.managed.length > 0) {
            console.log('Setting managed consultants:', profileData.managed);
            setManagedConsultants(profileData.managed);
          } else {
            console.log('No managed consultants found for regular user');
            setManagedConsultants([]); 
          }
          
          setIsDataLoaded(true);
        } catch (error) {
          console.error('Error processing user data:', error);
          setManagedConsultants([]);
          setIsDataLoaded(true);
        }
      } catch (error) {
        console.error('Error fetching managed consultants:', error);
        setManagedConsultants([]);
        setIsDataLoaded(true);
      }
    };
    
    fetchManagedConsultants();
  }, []);
  
  // Check if this is all teams view
  useEffect(() => {
    // Check if all consultants have different teams (all teams view)
    if (data?.consultants?.length) {
      const teams = new Set(data.consultants.map(c => c.team?.toLowerCase()));
      setIsAllTeams(teams.size > 1);
    } else {
      setIsAllTeams(false);
    }
  }, [data]);
  
  // Fetch missions count and absence days for each consultant
  useEffect(() => {
    const fetchConsultantData = async () => {
      if (!data?.consultants?.length) return;
      
      // Initialize empty maps
      const missionsCount: Record<string, number> = {};
      const absenceDays: Record<string, number> = {};
      const productionRates: Record<string, number> = {};
      const invoicingRatesExclPipe: Record<string, number> = {};
      const invoicingRatesInclPipe: Record<string, number> = {};
      
      // Create a lookup map for all consultants to use throughout the function
      const consultantsByStringId = new Map();
      data.consultants.forEach(c => {
        const stringId = c.id.toString();
        consultantsByStringId.set(stringId, c);
      });
      
      // Calculate working days for the selected month or year
      let workingDaysInPeriod = 0;
      
      if (selectedMonth > 0) {
        // For a specific month, get working days using the utility function
        workingDaysInPeriod = getWorkingDaysInMonth(year, selectedMonth - 1); // -1 because the function expects 0-indexed month
      } else {
        // For the entire year, sum up working days for each month
        for (let month = 0; month < 12; month++) {
          workingDaysInPeriod += getWorkingDaysInMonth(year, month);
        }
      }
      
      // FIRST fetch absences data for all consultants
      try {
        const { data: absencesData, error } = await supabase
          .from('absences')
          .select('user_id, days_count, dates_with_values, start_date, end_date')
          .eq('status', 'approved');
        
        if (error) throw error;
        
        // Group absences by consultant ID
        const absencesByConsultant = new Map();
        
        (absencesData || []).forEach(absence => {
          if (!absence.user_id) return;
          
          const userId = absence.user_id.toString();
          
          if (!consultantsByStringId.has(userId)) return;
          
          if (!absencesByConsultant.has(userId)) {
            absencesByConsultant.set(userId, []);
          }
          
          absencesByConsultant.get(userId).push(absence);
        });
        
        // Calculate total absence days for each consultant
        data.consultants.forEach(consultant => {
          const consultantId = consultant.id.toString();
          const consultantAbsences = absencesByConsultant.get(consultantId) || [];
          let totalAbsenceDays = 0;
          
          consultantAbsences.forEach(absence => {
            // Use dates_with_values if available for more accurate counting
            if (absence.dates_with_values?.length) {
              absence.dates_with_values.forEach(item => {
                // Apply month/year filter
                if (selectedMonth > 0) {
                  const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
                  if (item.date.startsWith(monthStr)) {
                    totalAbsenceDays += parseFloat(item.days.toString()) || 0;
                  }
                } else if (item.date.startsWith(`${year}`)) {
                  totalAbsenceDays += parseFloat(item.days.toString()) || 0;
                }
              });
            } else {
              // Fallback to days_count if dates_with_values not available
              const startDate = new Date(absence.start_date);
              const endDate = new Date(absence.end_date);
              
              // Check if the absence period overlaps with our selected time period
              if (selectedMonth > 0) {
                // For specific month
                const monthStart = new Date(year, selectedMonth - 1, 1);
                const monthEnd = new Date(year, selectedMonth, 0);
                
                if (startDate <= monthEnd && endDate >= monthStart) {
                  // Calculate overlap
                  totalAbsenceDays += absence.days_count || 0;
                }
              } else {
                // For whole year
                const yearStart = new Date(year, 0, 1);
                const yearEnd = new Date(year, 11, 31);
                
                if (startDate <= yearEnd && endDate >= yearStart) {
                  totalAbsenceDays += absence.days_count || 0;
                }
              }
            }
          });
          
          // Store the total
          absenceDays[consultantId] = totalAbsenceDays;
        });
        
        // Store absences first so they're available for production rate calculations
        setAbsenceDaysMap(absenceDays);
        
        // SECOND - process CRA data for production rate AFTER we have absence data
        try {
          // Get ALL CRA data without filtering by consultant IDs first
          const { data: craData, error: craError } = await supabase
            .from('cra')
            .select('*')
            .in('status', ['soumis', 'en_cours']);
          
          if (craError) {
            console.error("Error fetching CRA data:", craError);
          }
          
          // Also fetch CRA entries with days_values that might not be caught by date range
          const { data: craDataWithDaysValues, error: daysValuesError } = await supabase
            .from('cra')
            .select('*')
            .not('days_values', 'is', null);
          
          if (daysValuesError) {
            console.error("Error fetching CRA data with days_values:", daysValuesError);
          }
          
          // Combine results, deduplicating by ID
          const combinedCraData = [...(craData || [])];
          if (craDataWithDaysValues?.length) {
            const existingIds = new Set(combinedCraData.map(entry => entry.id));
            craDataWithDaysValues.forEach(entry => {
              if (!existingIds.has(entry.id)) {
                combinedCraData.push(entry);
              }
            });
          }
          
          // Group CRA entries by consultant ID 
          const craByConsultant = new Map();
          
          combinedCraData.forEach(cra => {
            if (!cra.user_id) return;
            
            const userId = cra.user_id.toString();
            
            // Only include if this is one of our consultants
            if (!consultantsByStringId.has(userId)) return;
            
            if (!craByConsultant.has(userId)) {
              craByConsultant.set(userId, []);
            }
            
            craByConsultant.get(userId).push(cra);
          });
          
          // Calculate production rate for each consultant (same as staffing rate in the modal)
          data.consultants.forEach(consultant => {
            const consultantId = consultant.id.toString();
            const consultantCras = craByConsultant.get(consultantId) || [];
            
            // Initialize total days declared from CRA
            let totalDaysDeclared = 0;
            
            // Get absence days for this consultant
            const consultantAbsenceDays = absenceDays[consultantId] || 0;
            
            // Adjust working days by subtracting absence days
            const adjustedWorkingDays = Math.max(0, workingDaysInPeriod - consultantAbsenceDays);
            
            // Check if the selected period is in the past (we have actual CRA data)
            const currentDate = new Date();
            const currentYear = currentDate.getFullYear();
            const currentMonth = currentDate.getMonth() + 1; // JavaScript months are 0-indexed
            
            const isPastPeriod = (year < currentYear) || 
                               (year === currentYear && 
                                (selectedMonth === 0 || selectedMonth < currentMonth));
            
            // Calculate production rate (same as staffing rate in the modal)
            if (isPastPeriod && consultantCras.length > 0) {
              // Process each CRA entry to calculate total days declared
              consultantCras.forEach(cra => {
                // Prioritize days_values if available (contains more detailed information)
                // Otherwise fall back to the date field and days_count
                if (cra.days_values) {
                  try {
                    // Parse JSON if it's a string
                    let daysValues = cra.days_values;
                    if (typeof daysValues === 'string') {
                      try {
                        daysValues = JSON.parse(daysValues);
                      } catch (e) {
                        console.error('Failed to parse days_values JSON string:', e);
                        return; // Skip this entry
                      }
                    }
                    
                    if (daysValues && typeof daysValues === 'object') {
                      // Process each day's value
                      Object.entries(daysValues).forEach(([dateStr, value]) => {
                        if (!value) return;
                        
                        // Convert value to number
                        const numValue = typeof value === 'number' ? value : 
                                        typeof value === 'string' ? parseFloat(value) : 0;
                        
                        if (numValue <= 0) return;
                        
                        // Check if date is in our selected period
                        if (selectedMonth > 0) {
                          // For specific month
                          const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
                          if (dateStr.startsWith(monthStr)) {
                            totalDaysDeclared += numValue;
                          }
                        } else if (dateStr.startsWith(`${year}`)) {
                          // For whole year
                          totalDaysDeclared += numValue;
                        }
                      });
                    }
                  } catch (e) {
                    console.error('Error processing days_values:', e);
                  }
                } 
                // Only process date and days_count if days_values wasn't processed
                else if (cra.date) {
                  const craDate = new Date(cra.date);
                  const craYear = craDate.getFullYear();
                  const craMonth = craDate.getMonth() + 1; // Make 1-indexed
                  
                  if (
                    (selectedMonth > 0 && craYear === year && craMonth === selectedMonth) || 
                    (selectedMonth === 0 && craYear === year)
                  ) {
                    totalDaysDeclared += (parseFloat(cra.days_count) || 0);
                  }
                }
              });
              
              // Calculate the production rate based on real CRA days
              // Remove absence days from the denominator for production rate
              const denominator = Math.max(0, workingDaysInPeriod - consultantAbsenceDays);
              productionRates[consultantId] = denominator > 0 
                ? (totalDaysDeclared / denominator) * 100 
                : 0;
              
              // Log numerator and denominator for current month calculation
              const currentDate = new Date();
              const isCurrentMonth = selectedMonth > 0 && 
                                     year === currentDate.getFullYear() && 
                                     selectedMonth === currentDate.getMonth() + 1;
              if (isCurrentMonth) {
                console.log(`TAUX DE PRODUCTION - CURRENT MONTH (${consultant.full_name}):`, {
                  numerator: totalDaysDeclared,
                  denominator: denominator,
                  workingDays: workingDaysInPeriod,
                  absenceDays: consultantAbsenceDays,
                  formula: `(${totalDaysDeclared} / (${workingDaysInPeriod} - ${consultantAbsenceDays})) * 100 = ${productionRates[consultantId].toFixed(1)}%`,
                  source: "CRA_DATA"
                });
              }
              
              // We still need to calculate invoicing rates even when using CRA data for production rate
              // Calculate days billed (excluding internal missions)
              let totalDaysBilled = 0;
              let totalMissionDays = 0;
              let totalBillableDaysWithPipe = 0;
              
              // For calculating invoicing rates, we need to consider mission types from the CRA data
              // Create a mapping of mission IDs to reported days from CRA data
              const missionReportedDays = new Map();
              
              // Initialize with zeros first
              consultant.missions.forEach(mission => {
                if (mission.mission?.id) {
                  missionReportedDays.set(mission.mission.id, 0);
                }
              });
              
              // Populate from CRA data
              consultantCras.forEach(cra => {
                const missionId = cra.mission_id;
                if (!missionId) return;
                
                if (!missionReportedDays.has(missionId)) {
                  missionReportedDays.set(missionId, 0);
                }
                
                // Add days from days_values if available
                if (cra.days_values) {
                  try {
                    let daysValues = cra.days_values;
                    if (typeof daysValues === 'string') {
                      daysValues = JSON.parse(daysValues);
                    }
                    
                    if (daysValues && typeof daysValues === 'object') {
                      Object.entries(daysValues).forEach(([dateStr, value]) => {
                        if (!value) return;
                        
                        const numValue = typeof value === 'number' ? value : 
                                        typeof value === 'string' ? parseFloat(value) : 0;
                        
                        if (numValue <= 0) return;
                        
                        // Check if date is in our selected period
                        if (selectedMonth > 0) {
                          // For specific month
                          const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
                          if (dateStr.startsWith(monthStr)) {
                            missionReportedDays.set(missionId, missionReportedDays.get(missionId) + numValue);
                          }
                        } else if (dateStr.startsWith(`${year}`)) {
                          // For whole year
                          missionReportedDays.set(missionId, missionReportedDays.get(missionId) + numValue);
                        }
                      });
                    }
                  } catch (e) {
                    console.error('Error processing mission days_values:', e);
                  }
                }
                // Fall back to days_count if days_values not available
                else if (cra.date) {
                  const craDate = new Date(cra.date);
                  const craYear = craDate.getFullYear();
                  const craMonth = craDate.getMonth() + 1; // Make 1-indexed
                  
                  if (
                    (selectedMonth > 0 && craYear === year && craMonth === selectedMonth) || 
                    (selectedMonth === 0 && craYear === year)
                  ) {
                    missionReportedDays.set(
                      missionId, 
                      missionReportedDays.get(missionId) + (parseFloat(cra.days_count) || 0)
                    );
                  }
                }
              });
              
              // Calculate totals based on mission type and status
              consultant.missions.forEach(mission => {
                // Type assertion for mission with status
                const missionWithStatus = mission as MissionConsultant & { status?: 'pipeline' | 'signed' | 'completed' };
                const missionId = mission.mission?.id;
                
                if (!missionId) return;
                
                // Get days from CRA data for this mission
                const missionDays = missionReportedDays.get(missionId) || 0;
                
                // Skip pipeline missions for internal projects
                if (mission.mission.type === 'internal' && missionWithStatus.status === 'pipeline') {
                  return;
                }
                
                // Check if this is a past period
                const isPastPeriod = (() => {
                  const currentDate = new Date();
                  const currentYear = currentDate.getFullYear();
                  const currentMonth = currentDate.getMonth() + 1; // Make 1-indexed
                  
                  return (year < currentYear) || 
                        (year === currentYear && 
                          (selectedMonth === 0 || selectedMonth < currentMonth));
                })();
                
                const isCurrentOrFutureMonth = !isPastPeriod;
                
                // Add to total days declared (all missions except internal pipeline)
                totalMissionDays += missionDays;
                
                // Add to billable days only if mission is billable
                if (mission.mission.type === 'billable') {
                  // For pipeline missions, only include in the "with pipe" calculation for current/future months
                  if (missionWithStatus.status === 'pipeline') {
                    // Only include pipeline days for current/future months
                    if (isCurrentOrFutureMonth) {
                      totalBillableDaysWithPipe += missionDays;
                    }
                  } else {
                    // For non-pipeline missions, always include in both calculations
                    totalBillableDaysWithPipe += missionDays;
                    totalDaysBilled += missionDays;
                  }
                }
              });
              
              // Calculate invoicing rates (use adjusted working days for these)
              if (adjustedWorkingDays > 0) {
                // Excluding pipeline (only billable missions)
                invoicingRatesExclPipe[consultantId] = (totalDaysBilled / adjustedWorkingDays) * 100;
                
                // Including pipeline (all billable missions including pipeline)
                invoicingRatesInclPipe[consultantId] = (totalBillableDaysWithPipe / adjustedWorkingDays) * 100;
              } else {
                invoicingRatesExclPipe[consultantId] = 0;
                invoicingRatesInclPipe[consultantId] = 0;
              }
              
              console.log(`DEBUG - Production and invoicing rates from CRA DATA for ${consultant.full_name}:`, {
                id: consultant.id,
                stringId: consultantId,
                totalDaysDeclared,
                totalMissionDays,
                totalDaysBilled,
                totalBillableDaysWithPipe,
                workingDaysInPeriod,
                absenceDays: consultantAbsenceDays,
                adjustedWorkingDays,
                productionRate: productionRates[consultantId],
                invoicingRateExclPipe: invoicingRatesExclPipe[consultantId],
                invoicingRateInclPipe: invoicingRatesInclPipe[consultantId],
                source: "CRA_DATA",
                isPastPeriod,
                craEntries: consultantCras.length,
                missions: consultant.missions.length
              });
            } else {
              // FALLBACK: For future periods or when no CRA data available, calculate from mission allocations
              let totalMissionDays = 0;
              let totalBillableDays = 0;
              let totalBillableDaysWithPipe = 0;
              let totalValidMissionDays = 0;
              
              // Get all mission days for this consultant in the selected period
              consultant.missions.forEach(mission => {
                // Type assertion for mission with status
                const missionWithStatus = mission as MissionConsultant & { status?: 'pipeline' | 'signed' | 'completed' };
                
                let missionDays = 0;
                
                if (selectedMonth > 0) {
                  // For specific month
                  const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
                  const monthData = mission.monthly_days.find(md => md.month === monthStr);
                  if (monthData) {
                    missionDays = monthData.days;
                  }
                } else {
                  // For whole year
                  mission.monthly_days.forEach(md => {
                    if (md.month.startsWith(`${year}-`)) {
                      missionDays += md.days;
                    }
                  });
                }
                
                // Skip if there are no days in the period
                if (missionDays <= 0) {
                  return;
                }
                
                // Skip pipeline missions for internal projects
                if (mission.mission.type === 'internal' && missionWithStatus.status === 'pipeline') {
                  return;
                }
                
                // Check if this is the current month or a future month
                const isPastPeriod = (() => {
                  const currentDate = new Date();
                  const currentYear = currentDate.getFullYear();
                  const currentMonth = currentDate.getMonth() + 1; // Make 1-indexed
                  
                  return (year < currentYear) || 
                         (year === currentYear && 
                          (selectedMonth === 0 || selectedMonth < currentMonth));
                })();
                
                const isCurrentOrFutureMonth = !isPastPeriod;
                
                // For current and future months, exclude pipeline days from production rate calculation
                if (isCurrentOrFutureMonth && missionWithStatus.status === 'pipeline') {
                  // Skip pipeline missions for production rate in current and future months
                  // Still count it for totalValidMissionDays for other calculations
                  totalValidMissionDays += missionDays;
                } else {
                  // For past months or non-pipeline missions, add to both totals
                  totalValidMissionDays += missionDays;
                  totalMissionDays += missionDays;
                }
                
                // Only billable missions that are NOT pipeline
                if (mission.mission.type === 'billable' && missionWithStatus.status !== 'pipeline') {
                  totalBillableDays += missionDays;
                }
                
                // All billable missions including pipeline - but only for current/future months
                if (mission.mission.type === 'billable') {
                  if (isCurrentOrFutureMonth || (isPastPeriod && missionWithStatus.status !== 'pipeline')) {
                    totalBillableDaysWithPipe += missionDays;
                  }
                }
              });
              
              // Calculate production rate using working days minus absence days as denominator
              const denominator = Math.max(0, workingDaysInPeriod - consultantAbsenceDays);
              productionRates[consultantId] = denominator > 0 
                ? (totalMissionDays / denominator) * 100 
                : 0;
              
              // Log numerator and denominator for current month calculation
              const currentDate = new Date();
              const isCurrentMonth = selectedMonth > 0 && 
                                     year === currentDate.getFullYear() && 
                                     selectedMonth === currentDate.getMonth() + 1;
              if (isCurrentMonth) {
                console.log(`TAUX DE PRODUCTION - CURRENT MONTH (${consultant.full_name}):`, {
                  numerator: totalMissionDays,
                  denominator: denominator,
                  workingDays: workingDaysInPeriod,
                  absenceDays: consultantAbsenceDays,
                  formula: `(${totalMissionDays} / (${workingDaysInPeriod} - ${consultantAbsenceDays})) * 100 = ${productionRates[consultantId].toFixed(1)}%`,
                  source: "MISSION_ALLOCATION"
                });
              }
              
              // For invoicing rates, continue using adjusted working days
              // Excluding pipeline (only billable missions that are not pipeline)
              invoicingRatesExclPipe[consultantId] = adjustedWorkingDays > 0
                ? (totalBillableDays / adjustedWorkingDays) * 100
                : 0;
              
              // Including pipeline (all billable missions including pipeline, but only for current/future)
              invoicingRatesInclPipe[consultantId] = adjustedWorkingDays > 0
                ? (totalBillableDaysWithPipe / adjustedWorkingDays) * 100
                : 0;
              
              // Special detailed logging for consultant with ID 41ada571-4efa-4158-9b00-ff94ddeac31f or named "Clément Schoofs"
              const isTargetConsultant = consultantId === '41ada571-4efa-4158-9b00-ff94ddeac31f' || 
                                        consultant.full_name.includes('Clément Schoofs');
              
              if (isTargetConsultant && (selectedMonth === 0 || selectedMonth === 5)) { // Check for all months or specifically May (5)
                console.log(`==================== DETAILED CALCULATION FOR ${consultant.full_name} (${selectedMonth === 5 ? 'MAI' : 'ALL MONTHS'}) ====================`);
                console.log(`CONSULTANT ID: ${consultantId}`);
                
                console.log(`TAUX DE PRODUCTION RAW DATA:`, {
                  consultantName: consultant.full_name,
                  totalMissionDays,
                  workingDaysInPeriod,
                  absenceDays: consultantAbsenceDays,
                  adjustedWorkingDays,
                  formula: `(${totalMissionDays} / (${workingDaysInPeriod} - ${consultantAbsenceDays})) * 100`,
                  calculation: `(${totalMissionDays} / ${adjustedWorkingDays}) * 100 = ${productionRates[consultantId].toFixed(1)}%`
                });
                
                // List all missions with their days
                console.log(`MISSIONS BREAKDOWN:`, consultant.missions.map(m => ({
                  id: m.id,
                  label: m.mission?.label,
                  type: m.mission?.type,
                  status: (m as any).status,
                  daysInPeriod: selectedMonth > 0 
                    ? m.monthly_days.find(md => md.month === `${year}-${String(selectedMonth).padStart(2, '0')}`)?.days || 0
                    : m.monthly_days.filter(md => md.month.startsWith(`${year}-`))
                        .reduce((sum, md) => sum + md.days, 0)
                })));
                
                // Also show additional key calculations
                console.log(`ADDITIONAL METRICS:`, {
                  // Taux de facturation calculations
                  invoicingRateExclPipe: {
                    formula: `(${totalBillableDays} / ${adjustedWorkingDays}) * 100`,
                    result: `${invoicingRatesExclPipe[consultantId].toFixed(1)}%`
                  },
                  invoicingRateInclPipe: {
                    formula: `(${totalBillableDaysWithPipe} / ${adjustedWorkingDays}) * 100`,
                    result: `${invoicingRatesInclPipe[consultantId].toFixed(1)}%`
                  }
                });
                
                console.log(`==================== END CALCULATION FOR ${consultant.full_name} ====================`);
              }
              
              console.log(`DEBUG - Production and invoicing rates from MISSION ALLOCATION for ${consultant.full_name}:`, {
                id: consultant.id,
                stringId: consultantId,
                totalMissionDays,
                totalBillableDays,
                totalBillableDaysWithPipe,
                totalValidMissionDays,
                workingDaysInPeriod,
                absenceDays: consultantAbsenceDays,
                adjustedWorkingDays,
                productionRate: productionRates[consultantId],
                invoicingRateExclPipe: invoicingRatesExclPipe[consultantId],
                invoicingRateInclPipe: invoicingRatesInclPipe[consultantId],
                source: "MISSION_ALLOCATION",
                isPastPeriod,
                craEntries: 0,
                missions: consultant.missions.length
              });
            }
          });
          
          // Update state with all rates
          setProductionRates(productionRates);
          setInvoicingRatesExclPipe(invoicingRatesExclPipe);
          setInvoicingRatesInclPipe(invoicingRatesInclPipe);
        } catch (error) {
          console.error('Error calculating production rates:', error);
        }
      } catch (error) {
        console.error('Error fetching absence data:', error);
      }
      
      // THIRD fetch mission data after both absences and production rates
      try {
        const { data: missionData, error: missionError } = await supabase
          .from('mission_consultants')
          .select('id, consultant_id, status, monthly_days')
          .neq('status', 'pipeline');
        
        if (missionError) throw missionError;
        
        // Group missions by consultant ID
        const missionsByConsultant = new Map();
        
        (missionData || []).forEach(mission => {
          if (!mission.consultant_id) return;
          
          const consultantId = mission.consultant_id.toString();
          
          if (!consultantsByStringId.has(consultantId)) return;
          
          if (!missionsByConsultant.has(consultantId)) {
            missionsByConsultant.set(consultantId, []);
          }
          
          missionsByConsultant.get(consultantId).push(mission);
        });
        
        // Count non-pipeline missions per consultant for selected period only
        data.consultants.forEach(consultant => {
          const consultantId = consultant.id.toString();
          let consultantMissions = missionsByConsultant.get(consultantId) || [];
          
          // Apply month filter if selected
          if (selectedMonth > 0) {
            const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
            consultantMissions = consultantMissions.filter(m => 
              (m.monthly_days || []).some(md => md.month === monthStr && md.days > 0)
            );
          } else {
            // Filter by year only
            const yearStr = `${year}-`;
            consultantMissions = consultantMissions.filter(m => 
              (m.monthly_days || []).some(md => md.month?.startsWith(yearStr) && md.days > 0)
            );
          }
          
          // Store the count
          missionsCount[consultantId] = consultantMissions.length;
        });
        
        setMissionsCountMap(missionsCount);
      } catch (error) {
        console.error('Error fetching mission data:', error);
      }
    };
    
    fetchConsultantData();
  }, [data, year, selectedMonth]);
  
  // Function to handle sort clicking
  const handleSortClick = (column: 'production' | 'invoicing' | 'invoicingPipe') => {
    if (sortColumn !== column) {
      // New column selected - start with descending
      setSortColumn(column);
      setSortDirection('desc');
    } else if (sortDirection === null) {
      setSortDirection('desc'); // First click, sort descending (highest to lowest)
    } else if (sortDirection === 'desc') {
      setSortDirection('asc'); // Second click, sort ascending (lowest to highest)
    } else {
      setSortDirection(null); // Third click, remove sorting
      setSortColumn(null);
    }
  };
  
  // Function to sort consultants based on selected column
  const sortConsultants = (consultants: ConsultantWithMissions[]) => {
    if (sortDirection === null || sortColumn === null) {
      return consultants.slice().sort((a, b) => a.full_name.localeCompare(b.full_name)); // Default sort by name
    }
    
    return consultants.slice().sort((a, b) => {
      const aStringId = a.id.toString();
      const bStringId = b.id.toString();
      
      if (sortColumn === 'production') {
        const aRate = productionRates[aStringId] || 0;
        const bRate = productionRates[bStringId] || 0;
        return sortDirection === 'asc' ? aRate - bRate : bRate - aRate;
      } else if (sortColumn === 'invoicing') { 
        const aRate = invoicingRatesExclPipe[aStringId] || 0;
        const bRate = invoicingRatesExclPipe[bStringId] || 0;
        return sortDirection === 'asc' ? aRate - bRate : bRate - aRate;
      } else { // invoicingPipe
        const aRate = invoicingRatesInclPipe[aStringId] || 0;
        const bRate = invoicingRatesInclPipe[bStringId] || 0;
        return sortDirection === 'asc' ? aRate - bRate : bRate - aRate;
      }
    });
  };
  
  if (isLoading) return <TableSkeleton />;
  if (error) return <div>Error loading forecast: {(error as Error).message}</div>;
  if (!data?.consultants?.length) {
    return <EmptyState message="Aucune mission pour cette année" />;
  }
  
  if (!isDataLoaded) {
    return <TableSkeleton />;
  }
  
  // Filter consultants by managed IDs
  const filteredConsultants = managedConsultants.length > 0
    ? data.consultants.filter(consultant => managedConsultants.includes(consultant.id.toString()))
    : data.consultants; // Admin without managed list can see all

  if (!filteredConsultants.length) {
    return <EmptyState message="Aucun consultant dans votre équipe" />;
  }

  const handleConsultantClick = async (consultant: ConsultantWithMissions) => {
    try {
      // Fetch all missions for this consultant (including pipeline)
      const { data, error } = await supabase
        .from('mission_consultants')
        .select(`
          id,
          mission_id,
          consultant_id,
          monthly_days,
          daily_rate,
          status,
          missions (
            id,
            label,
            client_id,
            type
          )
        `)
        .eq('consultant_id', consultant.id);

      if (error) throw error;

      // Process the missions data and apply year filter
      const formattedMissions: MissionConsultant[] = [];
      
      for (const mc of data || []) {
        try {
          // Skip if missions property is not valid
          if (!mc || !mc.missions) continue;
          
          // Get mission data
          const mission = Array.isArray(mc.missions) ? mc.missions[0] : mc.missions;
          if (!mission) continue;
          
          // Check if this mission has data for the selected year
          const monthlyDays = mc.monthly_days || [];
          const hasDataForYear = monthlyDays.some(md => 
            md.month.startsWith(`${year}-`)
          );
          
          // Only include missions with data for the selected year
          if (hasDataForYear) {
            formattedMissions.push({
              id: mc.id,
              mission: {
                id: mission.id || '',
                label: mission.label || '',
                tjm: mc.daily_rate,
                type: (mission.type as 'billable' | 'internal' | 'other') || 'other',
                client: {
                  name: ''
                }
              },
              monthly_days: monthlyDays,
              status: mc.status
            });
          }
        } catch (err) {
          console.error('Error processing mission:', err);
        }
      }

      // Create consultant object with all missions
      const consultantWithMissions = {
        ...consultant,
        missions: formattedMissions
      };

      setSelectedConsultant(consultantWithMissions);
    } catch (error) {
      console.error('Error fetching consultant missions:', error);
      setSelectedConsultant(consultant); // Fallback to original consultant data
    }
  };

  const handleCloseModal = () => {
    setSelectedConsultant(null);
  };

  // Group consultants by team for display
  const consultantsByTeam: Record<string, ConsultantWithMissions[]> = {};

  // First, organize consultants by team
  data.consultants.forEach(consultant => {
    const team = consultant.team?.toLowerCase() || 'sans équipe';
    if (!consultantsByTeam[team]) {
      consultantsByTeam[team] = [];
    }
    consultantsByTeam[team].push(consultant);
  });

  // Sort teams alphabetically
  const sortedTeams = Object.keys(consultantsByTeam).sort();

  return (
    <>
      <div className="space-y-6">
        {isAllTeams ? (
          // When viewing all teams, show a flat list without team grouping
          <div className="space-y-3">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-1.5 px-2.5">Consultant</th>
                  <th className="text-left py-1.5 px-2.5">Équipe</th>
                  <th className="text-right py-1.5 px-2.5">Nb missions</th>
                  <th className="text-right py-1.5 px-2.5">Absences</th>
                  <th 
                    className="text-right py-1.5 px-2.5 cursor-pointer select-none"
                    onClick={() => handleSortClick('production')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      Taux de production
                      {sortColumn === 'production' && sortDirection === 'desc' && <ChevronDown className="h-4 w-4" />}
                      {sortColumn === 'production' && sortDirection === 'asc' && <ChevronUp className="h-4 w-4" />}
                      {(sortColumn !== 'production' || sortDirection === null) && (
                        <div className="flex flex-col">
                          <ChevronUp className="h-3 w-3" />
                          <ChevronDown className="h-3 w-3" />
                        </div>
                      )}
                    </div>
                  </th>
                  <th 
                    className="text-right py-1.5 px-2.5 cursor-pointer select-none"
                    onClick={() => handleSortClick('invoicing')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      Taux de facturation (hors pipe)
                      {sortColumn === 'invoicing' && sortDirection === 'desc' && <ChevronDown className="h-4 w-4" />}
                      {sortColumn === 'invoicing' && sortDirection === 'asc' && <ChevronUp className="h-4 w-4" />}
                      {(sortColumn !== 'invoicing' || sortDirection === null) && (
                        <div className="flex flex-col">
                          <ChevronUp className="h-3 w-3" />
                          <ChevronDown className="h-3 w-3" />
                        </div>
                      )}
                    </div>
                  </th>
                  <th 
                    className="text-right py-1.5 px-2.5 cursor-pointer select-none"
                    onClick={() => handleSortClick('invoicingPipe')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      Taux de facturation (avec pipe)
                      {sortColumn === 'invoicingPipe' && sortDirection === 'desc' && <ChevronDown className="h-4 w-4" />}
                      {sortColumn === 'invoicingPipe' && sortDirection === 'asc' && <ChevronUp className="h-4 w-4" />}
                      {(sortColumn !== 'invoicingPipe' || sortDirection === null) && (
                        <div className="flex flex-col">
                          <ChevronUp className="h-3 w-3" />
                          <ChevronDown className="h-3 w-3" />
                        </div>
                      )}
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortConsultants(data.consultants).map(consultant => {
                  // Get actual missions count for this year
                  const consultantStringId = consultant.id.toString();
                  const missionsCount = missionsCountMap[consultantStringId] || 0;
                  // Get absences data
                  const absenceDays = absenceDaysMap[consultantStringId] || 0;
                  const absencesTooltip = getAbsencesTooltip(consultantStringId);
                  
                  return (
                    <tr 
                      key={consultant.id} 
                      className="border-b hover:bg-gray-50 cursor-pointer"
                      onClick={() => handleConsultantClick(consultant)}
                    >
                      <td className="py-1.5 px-2.5">
                        <div className="flex items-center gap-2">
                          {consultant.full_name}
                        </div>
                      </td>
                      <td className="py-1.5 px-2.5 capitalize">
                        {consultant.team || 'Sans équipe'}
                      </td>
                      <td className="text-right py-1.5 px-2.5">{missionsCount}</td>
                      <td className="text-right py-1.5 px-2.5">
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className={absenceDays > 0 ? "cursor-help" : ""}>
                                {(absenceDays).toFixed(1)}
                              </span>
                            </TooltipTrigger>
                            {absenceDays > 0 && absencesTooltip && (
                              <TooltipContent className="max-w-sm whitespace-pre-line">
                                {absencesTooltip}
                              </TooltipContent>
                            )}
                          </Tooltip>
                        </TooltipProvider>
                      </td>
                      <td className="text-right py-1.5 px-2.5">{(productionRates[consultantStringId] || 0).toFixed(1)}%</td>
                      <td className="text-right py-1.5 px-2.5">{(invoicingRatesExclPipe[consultantStringId] || 0).toFixed(1)}%</td>
                      <td className="text-right py-1.5 px-2.5">{(invoicingRatesInclPipe[consultantStringId] || 0).toFixed(1)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          // For single team view, keep the team grouping
          sortedTeams.map(team => {
            const teamConsultants = consultantsByTeam[team];
            if (!teamConsultants.length) return null;
            
            // Sort team consultants if sorting is enabled
            const sortedTeamConsultants = sortConsultants(teamConsultants);
            
            return (
              <div key={team} className="space-y-3">
                <h3 className="text-lg font-semibold capitalize">{team}</h3>

                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-1.5 px-2.5">Consultant</th>
                      <th className="text-right py-1.5 px-2.5">Nb missions</th>
                      <th className="text-right py-1.5 px-2.5">Absences</th>
                      <th 
                        className="text-right py-1.5 px-2.5 cursor-pointer select-none"
                        onClick={() => handleSortClick('production')}
                      >
                        <div className="flex items-center justify-end gap-1">
                          Taux de production
                          {sortColumn === 'production' && sortDirection === 'desc' && <ChevronDown className="h-4 w-4" />}
                          {sortColumn === 'production' && sortDirection === 'asc' && <ChevronUp className="h-4 w-4" />}
                          {(sortColumn !== 'production' || sortDirection === null) && (
                            <div className="flex flex-col">
                              <ChevronUp className="h-3 w-3" />
                              <ChevronDown className="h-3 w-3" />
                            </div>
                          )}
                        </div>
                      </th>
                      <th 
                        className="text-right py-1.5 px-2.5 cursor-pointer select-none"
                        onClick={() => handleSortClick('invoicing')}
                      >
                        <div className="flex items-center justify-end gap-1">
                          Taux de facturation (hors pipe)
                          {sortColumn === 'invoicing' && sortDirection === 'desc' && <ChevronDown className="h-4 w-4" />}
                          {sortColumn === 'invoicing' && sortDirection === 'asc' && <ChevronUp className="h-4 w-4" />}
                          {(sortColumn !== 'invoicing' || sortDirection === null) && (
                            <div className="flex flex-col">
                              <ChevronUp className="h-3 w-3" />
                              <ChevronDown className="h-3 w-3" />
                            </div>
                          )}
                        </div>
                      </th>
                      <th 
                        className="text-right py-1.5 px-2.5 cursor-pointer select-none"
                        onClick={() => handleSortClick('invoicingPipe')}
                      >
                        <div className="flex items-center justify-end gap-1">
                          Taux de facturation (avec pipe)
                          {sortColumn === 'invoicingPipe' && sortDirection === 'desc' && <ChevronDown className="h-4 w-4" />}
                          {sortColumn === 'invoicingPipe' && sortDirection === 'asc' && <ChevronUp className="h-4 w-4" />}
                          {(sortColumn !== 'invoicingPipe' || sortDirection === null) && (
                            <div className="flex flex-col">
                              <ChevronUp className="h-3 w-3" />
                              <ChevronDown className="h-3 w-3" />
                            </div>
                          )}
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedTeamConsultants.map(consultant => {
                      // Get actual missions count for this year
                      const consultantStringId = consultant.id.toString();
                      const missionsCount = missionsCountMap[consultantStringId] || 0;
                      // Get absences data
                      const absenceDays = absenceDaysMap[consultantStringId] || 0;
                      const absencesTooltip = getAbsencesTooltip(consultantStringId);
                      
                      return (
                        <tr 
                          key={consultant.id} 
                          className="border-b hover:bg-gray-50 cursor-pointer"
                          onClick={() => handleConsultantClick(consultant)}
                        >
                          <td className="py-1.5 px-2.5">
                            <div className="flex items-center gap-2">
                              {consultant.full_name}
                            </div>
                          </td>
                          <td className="text-right py-1.5 px-2.5">{missionsCount}</td>
                          <td className="text-right py-1.5 px-2.5">
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span className={absenceDays > 0 ? "cursor-help" : ""}>
                                    {(absenceDays).toFixed(1)}
                                  </span>
                                </TooltipTrigger>
                                {absenceDays > 0 && absencesTooltip && (
                                  <TooltipContent className="max-w-sm whitespace-pre-line">
                                    {absencesTooltip}
                                  </TooltipContent>
                                )}
                              </Tooltip>
                            </TooltipProvider>
                          </td>
                          <td className="text-right py-1.5 px-2.5">{(productionRates[consultantStringId] || 0).toFixed(1)}%</td>
                          <td className="text-right py-1.5 px-2.5">{(invoicingRatesExclPipe[consultantStringId] || 0).toFixed(1)}%</td>
                          <td className="text-right py-1.5 px-2.5">{(invoicingRatesInclPipe[consultantStringId] || 0).toFixed(1)}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })
        )}
      </div>

      <ConsultantDetailsModal 
        consultant={selectedConsultant as any}
        year={year}
        month={selectedMonth} 
        isOpen={selectedConsultant !== null} 
        onClose={handleCloseModal}
      />
    </>
  );
}

// Add month to the modal interface (this is likely defined elsewhere, we're guessing it would be similar to this)
interface ConsultantDetailsModalProps {
  consultant: ConsultantWithMissions | null;
  year: number;
  month?: number; // Make it optional for backward compatibility
  isOpen: boolean;
  onClose: () => void;
}

// Exported ForecastApp function (likely to be defined in this file)
export function ForecastApp({ data, year: initialYear }: { data: ForecastData | null, year: number }) {
  const [year, setYear] = useState(initialYear);
  const [selectedTeam, setSelectedTeam] = useState("all");
  const [selectedTeamName, setSelectedTeamName] = useState<string | undefined>(undefined);
  const currentDate = new Date();
  // Get previous month (for January, this will be 12/December)
  const prevMonth = currentDate.getMonth() === 0 ? 12 : currentDate.getMonth();
  const [selectedMonth, setSelectedMonth] = useState(prevMonth);
  const [tab, setTab] = useState("all"); // "all" | "personal" | "team"
  
  // For debugging purposes
  console.log('FORECAST APP STATE:', { 
    tab, 
    selectedMonth, 
    year,
    monthFilterShouldBeVisible: tab === "all" || tab === "team"
  });

  const { data: forecastData, isLoading, error } = useForecastData(year) as unknown as { 
    data: ForecastData, 
    isLoading: boolean, 
    error: Error | null 
  };
  
  // Get unique team names from the forecast data
  const teamNames = useMemo(() => {
    if (!forecastData?.consultants) return [];
    
    const teams = forecastData.consultants
      .map(c => c.team)
      .filter((team, index, self) => 
        team && self.indexOf(team) === index
      ) as string[];
    
    return teams.sort();
  }, [forecastData]);
  
  const handleYearChange = (newYear: number) => {
    setYear(newYear);
  };
  
  const handleTeamChange = (team: string, teamName?: string) => {
    setSelectedTeam(team);
    setSelectedTeamName(teamName);
  };
  
  const handleMonthChange = (month: number) => {
    setSelectedMonth(month);
  };
  
  return (
    <div className="container mx-auto my-8 px-4">
      <div className="mb-8 flex flex-wrap gap-4 items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold mb-2">Forecast</h1>
          <div className="flex gap-2">
            <button
              onClick={() => setTab("all")}
              className={`px-3 py-1 rounded-md ${
                tab === "all" ? "bg-blue-600 text-white" : "bg-gray-100"
              }`}
            >
              Général
            </button>
            <button
              onClick={() => setTab("personal")}
              className={`px-3 py-1 rounded-md ${
                tab === "personal" ? "bg-blue-600 text-white" : "bg-gray-100"
              }`}
            >
              Mes missions
            </button>
            <button
              onClick={() => setTab("team")}
              className={`px-3 py-1 rounded-md ${
                tab === "team" ? "bg-blue-600 text-white" : "bg-gray-100"
              }`}
            >
              Par équipe
            </button>
          </div>
        </div>
        
        <div className="flex gap-2 items-center">
          {tab === "all" && (
            <select
              value={selectedTeam}
              onChange={(e) => {
                const value = e.target.value;
                if (value === "all") {
                  handleTeamChange("all");
                } else {
                  // Find the team name for the value
                  const teamName = teamNames.find(t => t.toLowerCase() === value.toLowerCase());
                  handleTeamChange(value, teamName);
                }
              }}
              className="border border-gray-300 rounded-md px-3 py-2"
            >
              <option value="all">Toutes les équipes</option>
              {teamNames.map(team => (
                <option key={team} value={team.toLowerCase()}>{team}</option>
              ))}
            </select>
          )}
          
          <div className="flex gap-4 items-center">
            {/* Month filter with prominent styling */}
            {(() => {
              const shouldShowMonthFilter = tab === "all" || tab === "team";
              console.log('MONTH FILTER RENDERING:', { 
                tab, 
                shouldShowMonthFilter,
                condition: '(tab === "all" || tab === "team")'
              });
              return shouldShowMonthFilter && (
                <div className="flex items-center bg-blue-50 p-2 rounded-md border-2 border-blue-300">
                  <span className="font-bold mr-2 text-blue-700">Mois:</span>
                  <select
                    value={(selectedMonth || 0).toString()}
                    onChange={(e) => handleMonthChange(parseInt(e.target.value))}
                    className="border border-blue-300 rounded-md px-3 py-2 w-40 bg-white font-medium"
                  >
                    <option value="0">Tous les mois</option>
                    <option value="1">Janvier</option>
                    <option value="2">Février</option>
                    <option value="3">Mars</option>
                    <option value="4">Avril</option>
                    <option value="5">Mai</option>
                    <option value="6">Juin</option>
                    <option value="7">Juillet</option>
                    <option value="8">Août</option>
                    <option value="9">Septembre</option>
                    <option value="10">Octobre</option>
                    <option value="11">Novembre</option>
                    <option value="12">Décembre</option>
                  </select>
                </div>
              );
            })()}
            
            <div className="flex items-center">
              <span className="font-medium mr-2">Année:</span>
              <select
                value={year}
                onChange={(e) => handleYearChange(parseInt(e.target.value))}
                className="border border-gray-300 rounded-md px-3 py-2 bg-white"
              >
                <option value="2023">2023</option>
                <option value="2024">2024</option>
                <option value="2025">2025</option>
              </select>
            </div>
          </div>
        </div>
      </div>
      
      <div>
        {tab === "personal" && (
          <PersonalForecastView 
            data={forecastData}
            year={year}
            isLoading={isLoading}
            error={error}
          />
        )}
        {tab === "team" && (
          <TeamForecastView 
            data={forecastData}
            year={year}
            isLoading={isLoading}
            error={error}
            selectedMonth={selectedMonth}
            onMonthChange={handleMonthChange}
          />
        )}
      </div>
    </div>
  );
}

export { TeamForecastView as DigiView }; 