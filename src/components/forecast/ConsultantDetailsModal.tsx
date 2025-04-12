import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MissionConsultant } from "@/lib/forecast";
import React, { useEffect, useState } from "react";
import { useAbsences } from "@/hooks/useAbsences";
import { getWorkingDaysInMonth } from "@/lib/utils/holidays";
import { supabase } from "@/integrations/supabase/client";

// Extended interface to ensure status is one of our specific types
interface ExtendedMissionConsultant extends Omit<MissionConsultant, 'status'> {
  status?: 'pipeline' | 'signed' | 'completed';
}

interface ConsultantDetailsModalProps {
  consultant: {
    id: string;
    full_name: string;
    missions: ExtendedMissionConsultant[];
  } | null;
  year: number;
  month?: number;
  isOpen: boolean;
  onClose: () => void;
}

export function ConsultantDetailsModal({ consultant, year, month, isOpen, onClose }: ConsultantDetailsModalProps) {
  if (!consultant) return null;

  const months = [
    "Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec."
  ];

  // Function to check if a month is in the past
  const isPastMonth = (monthIndex: number) => {
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth(); // 0-indexed
    
    return (year < currentYear) || (year === currentYear && monthIndex <= currentMonth);
  };

  // State for metrics
  const [metrics, setMetrics] = useState<{
    totalDaysDeclared: number[];
    totalDaysBilled: number[];
    absenceDays: number[];
    workingDays: number[];
    intercontractDays: number[];
    staffingRate: number[];
    billingRateWithoutPipe: number[];
    billingRateWithPipe: number[];
  }>({
    totalDaysDeclared: Array(12).fill(0),
    totalDaysBilled: Array(12).fill(0),
    absenceDays: Array(12).fill(0),
    workingDays: Array(12).fill(0),
    intercontractDays: Array(12).fill(0),
    staffingRate: Array(12).fill(0),
    billingRateWithoutPipe: Array(12).fill(0),
    billingRateWithPipe: Array(12).fill(0)
  });

  // Initialize arrays to hold CRA data for each month
  const [totalDaysDeclaredFromCra, setTotalDaysDeclaredFromCra] = useState<number[]>(Array(12).fill(0));
  // State for reported days by mission
  const [reportedDays, setReportedDays] = useState<Record<string, number[]>>({});

  // Get user_id from the consultant data
  const { data: absences } = useAbsences(year, undefined, consultant.id, "approved");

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
  
  // Calculate metrics
  useEffect(() => {
    if (!consultant) return;
    
    // Calculate working days for each month
    const workingDays = Array(12).fill(0).map((_, index) => 
      getWorkingDaysInMonth(year, index)
    );
    
    // Fetch CRA data for consultant
    const fetchCraData = async () => {
      // Initialize arrays to hold data for each month
      const totalDaysDeclaredFromCra = Array(12).fill(0);
      let missionReportedDays: Record<string, number[]> = {};
      
      try {
        // Get CRA data for this consultant for the selected year
        const yearStart = `${year}-01-01`;
        const yearEnd = `${year}-12-31`;
        
        console.log('FETCHING CRA DATA with parameters:', {
          userId: consultant.id,
          yearStart,
          yearEnd
        });

        // Query to get CRA entries with date in the selected year range
        const { data: craData, error } = await supabase
          .from('cra')
          .select('*')
          .eq('user_id', consultant.id)
          .gte('date', yearStart)
          .lte('date', yearEnd);
          
        // Second query to fetch entries with days_values that might not be caught by date range
        const { data: craDataWithDaysValues, error: daysValuesError } = await supabase
          .from('cra')
          .select('*')
          .eq('user_id', consultant.id)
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
        
        // Log the raw CRA data for debugging
        console.log('RAW CRA DATA:', {
          count: combinedCraData.length,
          daysValuesEntries: combinedCraData.filter(entry => entry.days_values).length,
          targetMissionEntries: combinedCraData.filter(entry => entry.mission_id === "87d3c027-60b9-42e1-99d5-8304d0a1c518").length,
          sample: combinedCraData.find(entry => entry.days_values && entry.mission_id === "87d3c027-60b9-42e1-99d5-8304d0a1c518")?.days_values
        });
        
        if (error || daysValuesError) {
          console.error('Error fetching CRA data:', error || daysValuesError);
        } else {
          // Initialize missionReportedDays with zeroes for all months for each mission
          consultant.missions.forEach(mission => {
            if (mission.mission?.id) {
              missionReportedDays[mission.mission.id] = Array(12).fill(0);
            }
          });
          
          // Process CRA data
          if (combinedCraData && combinedCraData.length > 0) {
            console.log(`Found ${combinedCraData.length} CRA entries`);
            
            combinedCraData.forEach(cra => {
              const missionId = cra.mission_id;
              
              // Skip if no mission ID
              if (!missionId) return;
              
              // Initialize array for this mission if not exists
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
                    // Log for target mission
                    if (missionId === "87d3c027-60b9-42e1-99d5-8304d0a1c518") {
                      console.log('Processing days_values for target mission:', daysValues);
                    }
                    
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
                      
                      // Log for target mission
                      if (missionId === "87d3c027-60b9-42e1-99d5-8304d0a1c518") {
                        console.log(`Adding ${numValue} day(s) for date ${dateStr} (month: ${month})`);
                      }
                      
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
          
          // Log for our target mission
          const TARGET_MISSION_ID = "87d3c027-60b9-42e1-99d5-8304d0a1c518";
          console.log('PROCESSED CRA DATA:', {
            targetMissionId: TARGET_MISSION_ID,
            reportedDays: missionReportedDays[TARGET_MISSION_ID] || 'No data for target mission',
            marchReportedDays: missionReportedDays[TARGET_MISSION_ID]?.[2] || 0 // March is index 2
          });
        }
        
        // Calculate days from mission allocations for all months
        const totalDaysDeclaredFromMissions = Array(12).fill(0).map((_, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          return consultant.missions.reduce((total, mission) => {
            const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
            return total + days;
          }, 0);
        });
        
        // Calculate billable days per month (excluding internal missions)
        const totalDaysBilled = Array(12).fill(0).map((_, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          return consultant.missions
            .filter(mission => mission.mission.type === 'billable' && mission.status !== 'pipeline')
            .reduce((total, mission) => {
              const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
              return total + days;
            }, 0);
        });
        
        // Calculate pipeline days per month (only billable missions with pipeline status)
        const pipelineDays = Array(12).fill(0).map((_, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          return consultant.missions
            .filter(mission => mission.mission.type === 'billable' && mission.status === 'pipeline')
            .reduce((total, mission) => {
              const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
              return total + days;
            }, 0);
        });
        
        // Calculate total valid mission days for billing rate calculation
        // Excludes internal missions with pipeline status
        const totalValidMissionDays = Array(12).fill(0).map((_, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          return consultant.missions
            .filter(mission => !(mission.mission.type === 'internal' && mission.status === 'pipeline'))
            .reduce((total, mission) => {
              const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
              return total + days;
            }, 0);
        });
        
        // Use CRA data for past months and mission allocations for future months
        const totalDaysDeclared = Array(12).fill(0).map((_, index) => {
          const isPastMonthValue = isPastMonth(index);
          if (isPastMonthValue && totalDaysDeclaredFromCra[index] > 0) {
            return totalDaysDeclaredFromCra[index];
          } else {
            return totalDaysDeclaredFromMissions[index];
          }
        });
        
        // Calculate billable days from CRA for past months
        const billableDaysFromCra = Array(12).fill(0).map((_, index) => {
          return consultant.missions
            .filter(mission => mission.mission.type === 'billable' && mission.status !== 'pipeline')
            .reduce((total, mission) => {
              // Use reported days for this mission if available
              if (mission.mission?.id && reportedDays[mission.mission.id] && isPastMonth(index)) {
                return total + (reportedDays[mission.mission.id][index] || 0);
              }
              return total;
            }, 0);
        });
        
        // Calculate billable days with pipeline from CRA for past months
        const billableDaysWithPipeFromCra = Array(12).fill(0).map((_, index) => {
          return consultant.missions
            .filter(mission => (mission.mission.type === 'billable') || 
                               (mission.mission.type === 'internal' && mission.status !== 'pipeline'))
            .reduce((total, mission) => {
              // Use reported days for this mission if available
              if (mission.mission?.id && reportedDays[mission.mission.id] && isPastMonth(index)) {
                return total + (reportedDays[mission.mission.id][index] || 0);
              }
              return total;
            }, 0);
        });
        
        // Calculate inter-contract days
        const intercontractDays = workingDays.map((days, index) => {
          return Math.max(0, days - totalDaysDeclared[index] - absenceDays[index]);
        });
        
        // Calculate staffing rate (production rate)
        const staffingRate = workingDays.map((days, index) => {
          // Adjust working days by subtracting absence days
          const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
          return adjustedWorkingDays > 0 ? (totalDaysDeclared[index] / adjustedWorkingDays) * 100 : 0;
        });
        
        // Calculate billing rate (excluding pipeline)
        const billingRateWithoutPipe = workingDays.map((days, index) => {
          const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
          
          // For past months with CRA data, use billable days from CRA
          // For future months, use mission allocation data
          const daysToUse = isPastMonth(index) && billableDaysFromCra[index] > 0 
            ? billableDaysFromCra[index] 
            : totalDaysBilled[index];
            
          return adjustedWorkingDays > 0 ? (daysToUse / adjustedWorkingDays) * 100 : 0;
        });
        
        // Calculate billing rate (including pipeline but excluding internal pipeline)
        const billingRateWithPipe = workingDays.map((days, index) => {
          const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
          
          // For past months with CRA data, use billable days with pipeline from CRA
          // For future months, use mission allocation data
          const daysToUse = isPastMonth(index) && billableDaysWithPipeFromCra[index] > 0 
            ? billableDaysWithPipeFromCra[index] 
            : totalValidMissionDays[index];
            
          return adjustedWorkingDays > 0 ? (daysToUse / adjustedWorkingDays) * 100 : 0;
        });
        
        setMetrics({
          totalDaysDeclared,
          totalDaysBilled,
          absenceDays,
          workingDays,
          intercontractDays,
          staffingRate,
          billingRateWithPipe,
          billingRateWithoutPipe
        });
        
      } catch (error) {
        console.error('Error fetching or processing CRA data:', error);
        
        // Fallback to mission allocation data if CRA fetch fails
        const totalDaysDeclared = Array(12).fill(0).map((_, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          return consultant.missions.reduce((total, mission) => {
            const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
            return total + days;
          }, 0);
        });
        
        // Calculate other metrics as before
        const totalDaysBilled = Array(12).fill(0).map((_, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          return consultant.missions
            .filter(mission => mission.mission.type === 'billable' && mission.status !== 'pipeline')
            .reduce((total, mission) => {
              const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
              return total + days;
            }, 0);
        });
        
        // Calculate total valid mission days for billing rate calculation
        const totalValidMissionDays = Array(12).fill(0).map((_, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          return consultant.missions
            .filter(mission => !(mission.mission.type === 'internal' && mission.status === 'pipeline'))
            .reduce((total, mission) => {
              const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
              return total + days;
            }, 0);
        });
        
        // Calculate other metrics based on mission data
        const intercontractDays = workingDays.map((days, index) => {
          return Math.max(0, days - totalDaysDeclared[index] - absenceDays[index]);
        });
        
        const staffingRate = workingDays.map((days, index) => {
          const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
          return adjustedWorkingDays > 0 ? (totalDaysDeclared[index] / adjustedWorkingDays) * 100 : 0;
        });
        
        const billingRateWithoutPipe = workingDays.map((days, index) => {
          const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
          return adjustedWorkingDays > 0 ? (totalDaysBilled[index] / adjustedWorkingDays) * 100 : 0;
        });
        
        const billingRateWithPipe = workingDays.map((days, index) => {
          const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
          return adjustedWorkingDays > 0 ? (totalValidMissionDays[index] / adjustedWorkingDays) * 100 : 0;
        });
        
        setMetrics({
          totalDaysDeclared,
          totalDaysBilled,
          absenceDays,
          workingDays,
          intercontractDays,
          staffingRate,
          billingRateWithPipe,
          billingRateWithoutPipe
        });
      }
    };
    
    fetchCraData();
  }, [consultant, year, absenceDays]);

  // Sort missions by type and group billable missions by client
  const sortedMissions = (() => {
    if (!consultant?.missions?.length) return [];
    
    // Separate missions by type
    const billableMissions = consultant.missions.filter(m => m.mission.type === 'billable');
    const internalMissions = consultant.missions.filter(m => m.mission.type === 'internal');
    const otherMissions = consultant.missions.filter(m => 
      m.mission.type !== 'billable' && m.mission.type !== 'internal'
    );
    
    // Group billable missions by client
    const clientGroups: { [clientName: string]: ExtendedMissionConsultant[] } = {};
    billableMissions.forEach(mission => {
      const clientName = mission.mission.client?.name || 'Sans client';
      if (!clientGroups[clientName]) {
        clientGroups[clientName] = [];
      }
      clientGroups[clientName].push(mission);
    });
    
    // Flatten grouped billable missions
    const sortedBillableMissions = Object.keys(clientGroups).sort().flatMap(client => clientGroups[client]);
    
    // Combine all missions in the desired order
    return [...sortedBillableMissions, ...internalMissions, ...otherMissions];
  })();

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-[95vw] md:max-w-[90vw] lg:max-w-[85vw] w-full">
        <DialogHeader>
          <DialogTitle className="text-xl">
            Détails - {consultant.full_name}
          </DialogTitle>
        </DialogHeader>
        
        <div className="mt-4 max-h-[70vh] overflow-x-auto overflow-y-auto">
          <table className="w-full text-sm min-w-max">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b">
                <th className="text-left p-2.5 max-w-[220px]">Missions / Absences / Métriques</th>
                <th className="text-right p-2.5 whitespace-nowrap w-20">TJM</th>
                {months.map(month => (
                  <th key={month} className="text-right p-2 whitespace-nowrap w-16">{month}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* Add Absences row */}
              <tr className="border-b bg-gray-50">
                <td className="p-2.5 font-medium max-w-[220px]">Absences</td>
                <td className="text-right p-2.5">-</td>
                {absenceDays.map((days, index) => (
                  <td key={index} className="text-right p-2">
                    {days > 0 ? days : '-'}
                  </td>
                ))}
              </tr>
              {sortedMissions.map((mission: ExtendedMissionConsultant) => (
                <tr 
                  key={mission.id} 
                  className={`border-b hover:bg-gray-50 ${mission.status === 'pipeline' ? 'bg-blue-50' : ''}`}
                >
                  <td className="p-2.5 max-w-[220px] break-words">
                    <div className="flex items-center gap-2">
                      <span>{mission.mission.label}</span>
                      {mission.status === 'pipeline' && (
                        <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-blue-100 text-blue-800">
                          Pipeline
                        </span>
                      )}
                      <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                        mission.mission.type === 'billable' 
                          ? 'bg-green-100 text-green-800' 
                          : 'bg-gray-100 text-gray-800'
                      }`}>
                        {mission.mission.type === 'billable' ? 'Facturable' : 'Interne'}
                      </span>
                    </div>
                  </td>
                  <td className="text-right p-2.5">{mission.mission.tjm}€</td>
                  {months.map((_, index) => {
                    const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
                    // Use reported days for past months if available, otherwise use allocation
                    let displayDays;
                    const hasCraData = mission.mission?.id && reportedDays[mission.mission.id] && reportedDays[mission.mission.id][index] > 0;
                    const isPastMonthValue = isPastMonth(index);
                    
                    if (isPastMonthValue && hasCraData) {
                      // For past months, use actual reported days from CRA
                      displayDays = reportedDays[mission.mission.id][index];
                    } else {
                      // For future months, use mission allocations
                      displayDays = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
                    }
                    
                    // Log data for target mission in March
                    if (mission.mission?.id === "87d3c027-60b9-42e1-99d5-8304d0a1c518" && index === 2) {
                      console.log('MARCH MISSION DISPLAY:', {
                        missionId: mission.mission.id,
                        isPastMonth: isPastMonthValue,
                        hasCraData,
                        reportedDays: hasCraData ? reportedDays[mission.mission.id][index] : 'N/A',
                        allocationDays: mission.monthly_days.find(md => md.month === monthStr)?.days || 0,
                        finalDisplay: displayDays || '-'
                      });
                    }
                    
                    return (
                      <td key={monthStr} className={`text-right p-2 ${isPastMonthValue && hasCraData ? 'font-medium text-blue-700' : ''}`}>
                        {displayDays || '-'}
                      </td>
                    );
                  })}
                </tr>
              ))}
              
              {/* Metrics section with separator */}
              <tr className="border-b bg-blue-100">
                <td colSpan={14} className="py-1.5 px-2.5 font-semibold text-blue-800">Métriques</td>
              </tr>
              
              {/* Metrics rows */}
              <tr className="border-b hover:bg-gray-50">
                <td className="p-2.5 font-medium max-w-[220px]">Jours ouvrés</td>
                <td className="text-right p-2.5">-</td>
                {metrics.workingDays.map((days, i) => (
                  <td key={i} className="text-right p-2">{days}</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-2.5 font-medium max-w-[220px]">Jours déclarés</td>
                <td className="text-right p-2.5">-</td>
                {metrics.totalDaysDeclared.map((days, i) => (
                  <td key={i} className="text-right p-2">{days.toFixed(1)}</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-2.5 font-medium max-w-[220px]">Jours facturés</td>
                <td className="text-right p-2.5">-</td>
                {metrics.totalDaysBilled.map((days, i) => (
                  <td key={i} className="text-right p-2">{days.toFixed(1)}</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-2.5 font-medium max-w-[220px]">Absences</td>
                <td className="text-right p-2.5">-</td>
                {metrics.absenceDays.map((days, i) => (
                  <td key={i} className="text-right p-2">{days > 0 ? days.toFixed(1) : '-'}</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-2.5 font-medium max-w-[220px]">Inter-contrat</td>
                <td className="text-right p-2.5">-</td>
                {metrics.intercontractDays.map((days, i) => (
                  <td key={i} className="text-right p-2">{days.toFixed(1)}</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-2.5 font-medium max-w-[220px]">Taux de production</td>
                <td className="text-right p-2.5">-</td>
                {metrics.staffingRate.map((rate, i) => (
                  <td key={i} className="text-right p-2">{rate.toFixed(1)}%</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-2.5 font-medium max-w-[220px]">Taux de facturation (hors pipe)</td>
                <td className="text-right p-2.5">-</td>
                {metrics.billingRateWithoutPipe.map((rate, i) => (
                  <td key={i} className="text-right p-2">{rate.toFixed(1)}%</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-2.5 font-medium max-w-[220px]">Taux de facturation (avec pipe)</td>
                <td className="text-right p-2.5">-</td>
                {metrics.billingRateWithPipe.map((rate, i) => (
                  <td key={i} className="text-right p-2">{rate.toFixed(1)}%</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
} 