import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { differenceInBusinessDays, endOfMonth, startOfMonth, isWithinInterval, getDaysInMonth } from "date-fns";
import { getWorkingDaysInMonth } from '@/lib/utils/holidays';

// Helper function to calculate prorata for a consultant in a given month
function calculateConsultantProrata(
  arrivalDate: string | null,
  departureDate: string | null,
  monthDate: Date
): number {
  const monthStart = startOfMonth(monthDate);
  const monthEnd = endOfMonth(monthDate);
  
  // If no arrival date, treat as present from beginning
  const effectiveStart = arrivalDate ? new Date(arrivalDate) : monthStart;
  // If no departure date, treat as present until end
  const effectiveEnd = departureDate ? new Date(departureDate) : monthEnd;

  // Check if consultant was present during this month
  if (effectiveStart > monthEnd || (departureDate && effectiveEnd < monthStart)) {
    return 0;
  }

  // If consultant was present for the entire month, return 1
  if (effectiveStart <= monthStart && (!departureDate || effectiveEnd >= monthEnd)) {
    return 1;
  }

  // Calculate prorata only for arrival or departure months
  const totalWorkingDays = getWorkingDaysInMonth(monthDate.getFullYear(), monthDate.getMonth());
  const consultantStart = effectiveStart < monthStart ? monthStart : effectiveStart;
  const consultantEnd = effectiveEnd > monthEnd ? monthEnd : effectiveEnd;
  
  const actualWorkingDays = differenceInBusinessDays(consultantEnd, consultantStart) + 1;
  
  return actualWorkingDays / totalWorkingDays;
}

// Helper function to calculate average of non-zero values
const calculateAverage = (values: number[]) => {
  const nonZeroValues = values.filter(v => v > 0);
  return nonZeroValues.length > 0 
    ? Math.round(nonZeroValues.reduce((a, b) => a + b, 0) / nonZeroValues.length)
    : 0;
};

// Helper function to distribute absence days across months
const getAbsenceDaysForMonth = (absence: { 
  dates_with_values: any; // JSONB with objects containing date and days
  start_date: string;
  end_date: string;
  status: string;
  type?: string;
}, monthIndex: number): number => {
  if (!absence.dates_with_values || 
     (Array.isArray(absence.dates_with_values) && absence.dates_with_values.length === 0) || 
     (typeof absence.dates_with_values === 'string' && absence.dates_with_values === '[]')) {
    return 0;
  }
  
  try {
    // Parse the dates_with_values if it's a string
    const datesList = typeof absence.dates_with_values === 'string' 
      ? JSON.parse(absence.dates_with_values) 
      : absence.dates_with_values;

    // Calculate the days for the specified month
    return datesList.reduce((total, item) => {
      const date = new Date(item.date);
      if (date.getMonth() === monthIndex) {
        return total + (parseFloat(item.days) || 0);
      }
      return total;
    }, 0);
  } catch (error) {
    console.error('Error parsing dates_with_values:', error);
    return 0;
  }
};

export function useKPIData(teamId: string | null, year: number) {
  return useQuery({
    queryKey: ['kpi', teamId, year],
    queryFn: async () => {
      let missionsData: any[] = [];

      try {
        // First get team name if teamId is provided
        let teamName = null;
        if (teamId) {
          const { data: teamData, error: teamError } = await supabase
            .from('teams')
            .select('name')
            .eq('id', teamId)
            .single();

          if (teamError) throw teamError;
          teamName = teamData.name.toLowerCase(); // team enum values are lowercase
        }

        // Fetch absences data
        const query = supabase
          .from('absences')
          .select(`
            start_date, 
            end_date, 
            status,
            type,
            dates_with_values,
            profiles!inner (
              team
            )
          `)
          .eq('status', 'approved')
          .gte('start_date', `${year}-01-01`)
          .lte('end_date', `${year}-12-31`)
          .neq('profiles.team', 'af'); // Exclude AF team members

        // If team is specified, filter by team (but still excluding AF)
        if (teamName) {
          query.eq('profiles.team', teamName);
        }

        const { data: absences, error: absencesError } = await query;

        // Fetch targets, consultants, and missions in parallel
        const [targetsResult, consultantsResult, missionsQueryResult] = await Promise.all([
          // Targets query
          (async () => {
            const query = teamId 
              ? supabase
                  .from('consultants_targets')
                  .select('month, target_count')
                  .gte('month', `${year}-01-01`)
                  .lte('month', `${year}-12-31`)
                  .order('month')
                  .eq('team_id', teamId)
              : supabase
                  .from('consultants_targets')
                  .select('month, target_count')
                  .gte('month', `${year}-01-01`)
                  .lte('month', `${year}-12-31`)
                  .order('month');

            const result = await query;
            return result;
          })(),

          // Consultants query
          (async () => {
            const query = supabase
              .from('profiles')
              .select(`
                arrival_date,
                departure_date,
                team,
                user_roles (
                  role
                )
              `)
              .eq('user_roles.role', 'consultant')
              .not('arrival_date', 'is', null);

            if (teamName) {
              query.eq('team', teamName);
            }

            const result = await query;
            return result;
          })(),

          // Missions revenue query
          (async () => {
            // First get the total stored revenue
            const { data: storedRevenue } = await supabase
              .from('mission_consultants')
              .select(`
                id,
                revenue,
                daily_rate,
                monthly_days,
                mission:missions!inner (
                  status
                )
              `)
              .neq('mission.status', 'pipeline');

            // Calculate the actual revenue from daily_rate * days
            let calculatedTotal = 0;
            let storedTotal = 0;

            storedRevenue?.forEach(mission => {
              const monthlyDays = typeof mission.monthly_days === 'string' 
                ? JSON.parse(mission.monthly_days) 
                : mission.monthly_days;

              const calculatedRevenue = monthlyDays?.reduce((sum: number, md: any) => 
                sum + (md.days * mission.daily_rate), 0) || 0;

              calculatedTotal += calculatedRevenue;
              storedTotal += (mission.revenue || 0);
            });

            const query = supabase
              .from('mission_consultants')
              .select(`
                monthly_days,
                daily_rate,
                mission:missions (
                  type,
                  status
                ),
                profiles!mission_consultants_consultant_id_fkey (
                  team
                )
              `);

            if (teamName) {
              query.eq('profiles.team', teamName);
            }

            const { data, error } = await query;
            if (error) throw error;
            missionsData = data || [];

            return { data, error };
          })()
        ]);

        if (targetsResult.error) {
          console.error('Targets query error:', targetsResult.error);
          throw targetsResult.error;
        }
        if (consultantsResult.error) {
          console.error('Consultants query error:', consultantsResult.error);
          throw consultantsResult.error;
        }
        if (!missionsData) {
          throw new Error('No missions data returned');
        }

        // Process targets data - using a more efficient reduce
        const monthlyTotals = Array(12).fill(0);
        targetsResult.data?.forEach(target => {
          const monthIndex = new Date(target.month).getMonth();
          monthlyTotals[monthIndex] += target.target_count;
        });

        // Pre-calculate months array for better performance
        const months = Array.from({ length: 12 }, (_, i) => new Date(year, i, 1));
        const monthlyConsultants = months.map(month => {
          const monthStart = startOfMonth(month);
          const monthEnd = endOfMonth(month);

          return consultantsResult.data?.reduce((total, consultant) => {
            // Skip if consultant hasn't joined yet this month
            if (!consultant.arrival_date || new Date(consultant.arrival_date) > monthEnd) {
              return total;
            }

            // Skip if consultant has already left before this month
            if (consultant.departure_date && new Date(consultant.departure_date) < monthStart) {
              return total;
            }

            return total + calculateConsultantProrata(
              consultant.arrival_date,
              consultant.departure_date,
              month
            );
          }, 0) || 0;
        });

        const targetYearTotal = monthlyTotals.reduce((sum, count) => sum + count, 0);
        const consultantYearTotal = monthlyConsultants.reduce((sum, count) => sum + count, 0) / 12;

        // Initialize monthly CAVA array
        const monthlyCAVA = Array(12).fill(0);

        // Simple calculation: sum of (days * daily_rate) for each month
        missionsData
          .filter(mission => {
            // Skip if not the right team
            if (teamName && mission.profiles?.team !== teamName) {
              return false;
            }
            // Skip internal missions and pipeline
            if (mission.mission?.type === 'internal' || mission.mission?.status === 'pipeline') {
              return false;
            }
            return true;
          })
          .forEach((mission) => {
            const monthlyDays = typeof mission.monthly_days === 'string' 
              ? JSON.parse(mission.monthly_days) 
              : mission.monthly_days;

            monthlyDays?.forEach((monthData: { month: string; days: number; tjm?: number }) => {
              const monthDate = new Date(monthData.month);
              if (monthDate.getFullYear() === year) {
                const monthIndex = monthDate.getMonth();
                const days = Math.round(parseFloat(String(monthData.days).replace(',', '.')) * 100) / 100;
                const tjm = monthData.tjm ?? mission.daily_rate;
                const revenue = Math.round(days * tjm);
                monthlyCAVA[monthIndex] += revenue;
              }
            });
          });

        const CAVAYearTotal = monthlyCAVA.reduce((sum, revenue) => sum + revenue, 0);

        // First calculate working days
        const monthlyWorkingDays = Array.from({ length: 12 }, (_, monthIndex) => 
          getWorkingDaysInMonth(year, monthIndex)
        );
        const yearlyWorkingDays = monthlyWorkingDays.reduce((sum, days) => sum + days, 0);

        // Calculate CA Cible (keep this exactly as is)
        const monthlyCACible = year === 2024 
          ? [
              527250,  // January
              514030,  // February
              482470,  // March
              474100,  // April
              400850,  // May
              449820,  // June
              467090,  // July
              270080,  // August
              424900,  // September
              539860,  // October
              470090,  // November
              414390   // December
            ]
          : year === 2025
          ? [
              523720,  // January
              502430,  // February
              510770,  // March
              519150,  // April
              423380,  // May
              491350,  // June
              546730,  // July
              362180,  // August
              480990,  // September
              598620,  // October
              494450,  // November
              446670   // December
            ]
          : monthlyWorkingDays.map((days, index) => {
              const consultantTarget = monthlyTotals[index];
              const targetTJM = 900;
              return Math.round(days * consultantTarget * targetTJM);
            });

        const CACibleYearTotal = monthlyCACible.reduce((sum, revenue) => sum + revenue, 0);

        // Then calculate rates
        const monthlyRates = monthlyWorkingDays.map((workingDays, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          
          // Special logging for multiple months in 2024
          const isJanuary2024 = year === 2024 && index === 0;
          const isAugust2024 = year === 2024 && index === 7;
          const isSeptember2024 = year === 2024 && index === 8;
          const isOctober2024 = year === 2024 && index === 9;
          const isNovember2024 = year === 2024 && index === 10;
          const isDecember2024 = year === 2024 && index === 11;
          
          // January logging
          if (isJanuary2024) {
            console.log(`----- DEBUGGING "Taux de facturation hors pipe" for January 2024 -----`);
            console.log(`Month: ${monthStr}, Working days: ${workingDays}`);
          }
          
          // August logging
          if (isAugust2024) {
            console.log(`----- DEBUGGING "Taux de facturation hors pipe" for August 2024 -----`);
            console.log(`Month: ${monthStr}, Working days: ${workingDays}`);
          }
          
          // September logging
          if (isSeptember2024) {
            console.log(`----- DEBUGGING "Taux de facturation hors pipe" for September 2024 -----`);
            console.log(`Month: ${monthStr}, Working days: ${workingDays}`);
          }
          
          // October logging
          if (isOctober2024) {
            console.log(`----- DEBUGGING "Taux de facturation hors pipe" for October 2024 -----`);
            console.log(`Month: ${monthStr}, Working days: ${workingDays}`);
          }
          
          // November logging
          if (isNovember2024) {
            console.log(`----- DEBUGGING "Taux de facturation hors pipe" for November 2024 -----`);
            console.log(`Month: ${monthStr}, Working days: ${workingDays}`);
          }
          
          // December logging
          if (isDecember2024) {
            console.log(`----- DEBUGGING "Taux de facturation hors pipe" for December 2024 -----`);
            console.log(`Month: ${monthStr}, Working days: ${workingDays}`);
          }
          
          // Get absences for this month
          const absenceDays = absences
            ?.reduce((total, absence) => total + getAbsenceDaysForMonth(absence, index), 0) || 0;
            
          if (isJanuary2024) {
            console.log(`Total absence days: ${absenceDays}`);
          }
          
          if (isAugust2024) {
            console.log(`Total absence days: ${absenceDays}`);
          }
          
          if (isSeptember2024) {
            console.log(`Total absence days: ${absenceDays}`);
          }
          
          if (isOctober2024) {
            console.log(`Total absence days: ${absenceDays}`);
          }
          
          if (isNovember2024) {
            console.log(`Total absence days: ${absenceDays}`);
          }
          
          if (isDecember2024) {
            console.log(`Total absence days: ${absenceDays}`);
          }

          // Calculate number of CR HA (consultants minus 3)
          const nbCRHA = Math.max(0, monthlyConsultants[index] - 3);
          
          if (isJanuary2024) {
            console.log(`Monthly consultants: ${monthlyConsultants[index]}`);
            console.log(`NB CR HA (consultants - 3): ${nbCRHA}`);
          }
          
          if (isAugust2024) {
            console.log(`Monthly consultants: ${monthlyConsultants[index]}`);
            console.log(`NB CR HA (consultants - 3): ${nbCRHA}`);
          }
          
          if (isSeptember2024) {
            console.log(`Monthly consultants: ${monthlyConsultants[index]}`);
            console.log(`NB CR HA (consultants - 3): ${nbCRHA}`);
          }
          
          if (isOctober2024) {
            console.log(`Monthly consultants: ${monthlyConsultants[index]}`);
            console.log(`NB CR HA (consultants - 3): ${nbCRHA}`);
          }
          
          if (isNovember2024) {
            console.log(`Monthly consultants: ${monthlyConsultants[index]}`);
            console.log(`NB CR HA (consultants - 3): ${nbCRHA}`);
          }
          
          if (isDecember2024) {
            console.log(`Monthly consultants: ${monthlyConsultants[index]}`);
            console.log(`NB CR HA (consultants - 3): ${nbCRHA}`);
          }

          // Calculate billable days (excluding internal missions and pipeline)
          let billableDaysWithoutPipe = 0;
          const billableMissionsWithoutPipe = missionsData
            .filter(mission => {
              // Skip if not the right team
              if (teamName && mission.profiles?.team !== teamName) {
                return false;
              }
              // Explicitly exclude AF team members
              if (mission.profiles?.team === 'af') {
                return false;
              }
              // Skip internal missions and pipeline
              if (mission.mission?.type === 'internal' || mission.mission?.status === 'pipeline') {
                return false;
              }
              return true;
            });
            
          if (isJanuary2024) {
            console.log(`Number of billable missions (excluding pipeline): ${billableMissionsWithoutPipe.length}`);
          }
          
          if (isAugust2024) {
            console.log(`Number of billable missions (excluding pipeline): ${billableMissionsWithoutPipe.length}`);
          }
          
          if (isSeptember2024) {
            console.log(`Number of billable missions (excluding pipeline): ${billableMissionsWithoutPipe.length}`);
          }
          
          if (isOctober2024) {
            console.log(`Number of billable missions (excluding pipeline): ${billableMissionsWithoutPipe.length}`);
          }
          
          if (isNovember2024) {
            console.log(`Number of billable missions (excluding pipeline): ${billableMissionsWithoutPipe.length}`);
          }
          
          if (isDecember2024) {
            console.log(`Number of billable missions (excluding pipeline): ${billableMissionsWithoutPipe.length}`);
          }
          
          billableDaysWithoutPipe = billableMissionsWithoutPipe.reduce((total, mission) => {
              const monthlyDays = typeof mission.monthly_days === 'string' 
                ? JSON.parse(mission.monthly_days) 
                : mission.monthly_days;
                
              const missionDays = (monthlyDays
                ?.filter(md => md.month === monthStr)
                ?.reduce((sum, md) => sum + parseFloat(String(md.days)), 0) || 0);
                
              if (isJanuary2024 && missionDays > 0) {
                console.log(`Mission ${mission.mission?.name || 'Unknown'} (ID: ${mission.mission?.id || 'Unknown'}): ${missionDays} days`);
              }
              
              if (isAugust2024 && missionDays > 0) {
                console.log(`Mission ${mission.mission?.name || 'Unknown'} (ID: ${mission.mission?.id || 'Unknown'}): ${missionDays} days`);
              }
              
              if (isSeptember2024 && missionDays > 0) {
                console.log(`Mission ${mission.mission?.name || 'Unknown'} (ID: ${mission.mission?.id || 'Unknown'}): ${missionDays} days`);
              }
              
              if (isOctober2024 && missionDays > 0) {
                console.log(`Mission ${mission.mission?.name || 'Unknown'} (ID: ${mission.mission?.id || 'Unknown'}): ${missionDays} days`);
              }
              
              if (isNovember2024 && missionDays > 0) {
                console.log(`Mission ${mission.mission?.name || 'Unknown'} (ID: ${mission.mission?.id || 'Unknown'}): ${missionDays} days`);
              }
              
              if (isDecember2024 && missionDays > 0) {
                console.log(`Mission ${mission.mission?.name || 'Unknown'} (ID: ${mission.mission?.id || 'Unknown'}): ${missionDays} days`);
              }
                
              return total + missionDays;
            }, 0);
            
          if (isJanuary2024) {
            console.log(`Total billable days without pipeline: ${billableDaysWithoutPipe}`);
          }
          
          if (isAugust2024) {
            console.log(`Total billable days without pipeline: ${billableDaysWithoutPipe}`);
          }
          
          if (isSeptember2024) {
            console.log(`Total billable days without pipeline: ${billableDaysWithoutPipe}`);
          }
          
          if (isOctober2024) {
            console.log(`Total billable days without pipeline: ${billableDaysWithoutPipe}`);
          }
          
          if (isNovember2024) {
            console.log(`Total billable days without pipeline: ${billableDaysWithoutPipe}`);
          }
          
          if (isDecember2024) {
            console.log(`Total billable days without pipeline: ${billableDaysWithoutPipe}`);
          }

          // Calculate billable days (excluding only internal missions)
          const billableDaysWithPipe = missionsData
            .filter(mission => {
              // Skip if not the right team
              if (teamName && mission.profiles?.team !== teamName) {
                return false;
              }
              // Explicitly exclude AF team members
              if (mission.profiles?.team === 'af') {
                return false;
              }
              // Skip internal missions
              if (mission.mission?.type === 'internal') {
                return false;
              }
              return true;
            })
            .reduce((total, mission) => {
              const monthlyDays = typeof mission.monthly_days === 'string' 
                ? JSON.parse(mission.monthly_days) 
                : mission.monthly_days;
              return total + (monthlyDays
                ?.filter(md => md.month === monthStr)
                ?.reduce((sum, md) => sum + parseFloat(String(md.days)), 0) || 0);
            }, 0);

          // Calculate all days (including internal missions)
          const allDays = missionsData
            .filter(mission => {
              // Skip if not the right team
              if (teamName && mission.profiles?.team !== teamName) {
                return false;
              }
              // Explicitly exclude AF team members
              if (mission.profiles?.team === 'af') {
                return false;
              }
              return true;
            })
            .reduce((total, mission) => {
              const monthlyDays = typeof mission.monthly_days === 'string' 
                ? JSON.parse(mission.monthly_days) 
                : mission.monthly_days;
              return total + (monthlyDays
                ?.filter(md => md.month === monthStr)
                ?.reduce((sum, md) => sum + parseFloat(String(md.days)), 0) || 0);
            }, 0);

          // CHANGED: Use NB CR HA for full view and NB Collab Réel for team view
          const useCollabCount = teamId !== null ? monthlyConsultants[index] : nbCRHA;
          const totalPossibleDays = (workingDays * useCollabCount) - absenceDays;
          
          if (isJanuary2024) {
            console.log(`Team ID: ${teamId !== null ? teamId : 'null (using NB CR HA)'}`);
            console.log(`Using consultant count: ${useCollabCount}`);
            console.log(`Total possible days: ${workingDays} days/person × ${useCollabCount} consultants - ${absenceDays} absence days = ${totalPossibleDays}`);
          }
          
          if (isAugust2024) {
            console.log(`Team ID: ${teamId !== null ? teamId : 'null (using NB CR HA)'}`);
            console.log(`Using consultant count: ${useCollabCount}`);
            console.log(`Total possible days: ${workingDays} days/person × ${useCollabCount} consultants - ${absenceDays} absence days = ${totalPossibleDays}`);
          }
          
          if (isSeptember2024) {
            console.log(`Team ID: ${teamId !== null ? teamId : 'null (using NB CR HA)'}`);
            console.log(`Using consultant count: ${useCollabCount}`);
            console.log(`Total possible days: ${workingDays} days/person × ${useCollabCount} consultants - ${absenceDays} absence days = ${totalPossibleDays}`);
          }
          
          if (isOctober2024) {
            console.log(`Team ID: ${teamId !== null ? teamId : 'null (using NB CR HA)'}`);
            console.log(`Using consultant count: ${useCollabCount}`);
            console.log(`Total possible days: ${workingDays} days/person × ${useCollabCount} consultants - ${absenceDays} absence days = ${totalPossibleDays}`);
          }
          
          if (isNovember2024) {
            console.log(`Team ID: ${teamId !== null ? teamId : 'null (using NB CR HA)'}`);
            console.log(`Using consultant count: ${useCollabCount}`);
            console.log(`Total possible days: ${workingDays} days/person × ${useCollabCount} consultants - ${absenceDays} absence days = ${totalPossibleDays}`);
          }
          
          if (isDecember2024) {
            console.log(`Team ID: ${teamId !== null ? teamId : 'null (using NB CR HA)'}`);
            console.log(`Using consultant count: ${useCollabCount}`);
            console.log(`Total possible days: ${workingDays} days/person × ${useCollabCount} consultants - ${absenceDays} absence days = ${totalPossibleDays}`);
          }

          const rates = {
            withoutPipe: +(((billableDaysWithoutPipe / totalPossibleDays) * 100).toFixed(1)),
            withPipe: +(((billableDaysWithPipe / totalPossibleDays) * 100).toFixed(1)),
            prod: +(((allDays / totalPossibleDays) * 100).toFixed(1))
          };
          
          if (isJanuary2024) {
            console.log(`FORMULA: (billableDaysWithoutPipe / totalPossibleDays) * 100`);
            console.log(`CALCULATION: (${billableDaysWithoutPipe} / ${totalPossibleDays}) * 100 = ${rates.withoutPipe}%`);
            console.log(`----- END DEBUGGING -----`);
          }
          
          if (isAugust2024) {
            console.log(`FORMULA: (billableDaysWithoutPipe / totalPossibleDays) * 100`);
            console.log(`CALCULATION: (${billableDaysWithoutPipe} / ${totalPossibleDays}) * 100 = ${rates.withoutPipe}%`);
            console.log(`----- END DEBUGGING -----`);
          }
          
          if (isSeptember2024) {
            console.log(`FORMULA: (billableDaysWithoutPipe / totalPossibleDays) * 100`);
            console.log(`CALCULATION: (${billableDaysWithoutPipe} / ${totalPossibleDays}) * 100 = ${rates.withoutPipe}%`);
            console.log(`----- END DEBUGGING -----`);
          }
          
          if (isOctober2024) {
            console.log(`FORMULA: (billableDaysWithoutPipe / totalPossibleDays) * 100`);
            console.log(`CALCULATION: (${billableDaysWithoutPipe} / ${totalPossibleDays}) * 100 = ${rates.withoutPipe}%`);
            console.log(`----- END DEBUGGING -----`);
          }
          
          if (isNovember2024) {
            console.log(`FORMULA: (billableDaysWithoutPipe / totalPossibleDays) * 100`);
            console.log(`CALCULATION: (${billableDaysWithoutPipe} / ${totalPossibleDays}) * 100 = ${rates.withoutPipe}%`);
            console.log(`----- END DEBUGGING -----`);
          }
          
          if (isDecember2024) {
            console.log(`FORMULA: (billableDaysWithoutPipe / totalPossibleDays) * 100`);
            console.log(`CALCULATION: (${billableDaysWithoutPipe} / ${totalPossibleDays}) * 100 = ${rates.withoutPipe}%`);
            console.log(`----- END DEBUGGING -----`);
          }
          
          return rates;
        });

        // Then calculate TJM using billable days (excluding internal missions)
        const monthlyTJM = monthlyCAVA.map((revenue, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          
          // Sum billable days (excluding internal missions)
          const billableDays = missionsData
            .filter(mission => {
              // Skip if not the right team
              if (teamName && mission.profiles?.team !== teamName) {
                return false;
              }
              // Skip internal missions
              if (mission.mission?.type === 'internal') {
                return false;
              }
              return true;
            })
            .reduce((total, mission) => {
              const monthlyDays = typeof mission.monthly_days === 'string' 
                ? JSON.parse(mission.monthly_days) 
                : mission.monthly_days;
              return total + (monthlyDays
                ?.filter(md => md.month === monthStr)
                ?.reduce((sum, md) => sum + parseFloat(String(md.days)), 0) || 0);
            }, 0);

          return billableDays > 0 ? Math.round(revenue / billableDays) : 0;
        });

        // Similarly for yearly TJM
        const yearlyBillableDays = missionsData
          .filter(mission => {
            // Skip if not the right team
            if (teamName && mission.profiles?.team !== teamName) {
              return false;
            }
            // Skip internal missions
            if (mission.mission?.type === 'internal') {
              return false;
            }
            return true;
          })
          .reduce((total, mission) => {
            const monthlyDays = typeof mission.monthly_days === 'string' 
              ? JSON.parse(mission.monthly_days) 
              : mission.monthly_days;

            // Sum all days for this year
            const yearDays = monthlyDays
              ?.filter(md => md.month.startsWith(year.toString()))
              ?.reduce((sum, md) => sum + parseFloat(String(md.days)), 0) || 0;

            return total + yearDays;
          }, 0);

        const yearlyTJM = yearlyBillableDays > 0 
          ? Math.round(CAVAYearTotal / yearlyBillableDays)
          : 0;

        // Calculate revenue per consultant (Revenue par CLT)
        const monthlyRevenuePerConsultant = monthlyCAVA.map((revenue, index) => {
          // Use NB CR HA when no team is selected, otherwise use NB Collab Réel
          const nbCRHA = Math.max(0, monthlyConsultants[index] - 3);
          const divisor = teamId === null ? nbCRHA : monthlyConsultants[index];
          return divisor > 0 ? Math.round(revenue / divisor) : 0;
        });

        // Calculate new Revenue par CLT with absence adjustment
        const monthlyRevenuePerConsultantNew = monthlyCAVA.map((revenue, index) => {
          const workingDays = monthlyWorkingDays[index];
          const absenceDays = absences
            ?.reduce((total, absence) => total + getAbsenceDaysForMonth(absence, index), 0) || 0;

          // Use NB CR HA when no team is selected, otherwise use NB Collab Réel
          const nbCRHA = Math.max(0, monthlyConsultants[index] - 3);
          const baseConsultantCount = teamId === null ? nbCRHA : monthlyConsultants[index];
          // Adjust for absences
          const adjustedConsultantCount = Math.max(0, baseConsultantCount - (absenceDays / workingDays));
          return adjustedConsultantCount > 0 ? Math.round(revenue / adjustedConsultantCount) : 0;
        });

        // Yearly average calculation with absence adjustment
        const yearlyRevenuePerConsultant = consultantYearTotal > 0 
          ? Math.round(CAVAYearTotal / (teamId === null ? Math.max(0, consultantYearTotal - 3) : consultantYearTotal))
          : 0;

        // Calculate total yearly absences
        const yearlyAbsenceDays = absences?.reduce((total, absence) => {
          try {
            // Parse the dates_with_values field
            if (absence.dates_with_values) {
              const datesList = typeof absence.dates_with_values === 'string' 
                ? JSON.parse(absence.dates_with_values) 
                : absence.dates_with_values;

              // Sum all days values from the dates array
              return total + datesList.reduce((sum, item) => sum + (parseFloat(item.days) || 0), 0);
            }
            return total;
          } catch (error) {
            console.error('Error calculating yearly absence days:', error);
            return total;
          }
        }, 0) || 0;

        const yearlyConsultantCount = teamId === null ? Math.max(0, consultantYearTotal - 3) : consultantYearTotal;
        const yearlyRevenuePerConsultantNew = yearlyConsultantCount > 0 
          ? Math.round(CAVAYearTotal / (yearlyConsultantCount - (yearlyAbsenceDays / yearlyWorkingDays)))
          : 0;

        // Calculate monthly absence days
        const monthlyAbsenceDays = Array(12).fill(0).map((_, index) => {
          return absences?.reduce((total, absence) => 
            total + getAbsenceDaysForMonth(absence, index), 0) || 0;
        });

        // Calculate yearly rates before the return statement
        const yearlyRates = {
          withoutPipe: +((monthlyRates.reduce((sum, rate) => sum + rate.withoutPipe, 0) / monthlyRates.length).toFixed(1)),
          withPipe: +((monthlyRates.reduce((sum, rate) => sum + rate.withPipe, 0) / monthlyRates.length).toFixed(1)),
          prod: +((monthlyRates.reduce((sum, rate) => sum + rate.prod, 0) / monthlyRates.length).toFixed(1))
        };

        return {
          nbCollabCible: [...monthlyTotals.slice(0, 12), calculateAverage(monthlyTotals)],
          nbCollabReel: [...monthlyConsultants, consultantYearTotal],
          revenueCLT: [...monthlyRevenuePerConsultant, yearlyRevenuePerConsultant],
          revenueCLTNew: [...monthlyRevenuePerConsultantNew, yearlyRevenuePerConsultantNew],
          tjm: [...monthlyTJM, yearlyTJM],
          workingDays: [...monthlyWorkingDays, yearlyWorkingDays],
          absenceDays: [...monthlyAbsenceDays, yearlyAbsenceDays],
          cava: [...monthlyCAVA, CAVAYearTotal],
          caCible: [...monthlyCACible, CACibleYearTotal],
          tauxFacturationHorsPipe: [...monthlyRates.map(r => r.withoutPipe), yearlyRates.withoutPipe],
          tauxFacturationAvecPipe: [...monthlyRates.map(r => r.withPipe), yearlyRates.withPipe],
          tauxProd: [...monthlyRates.map(r => r.prod), yearlyRates.prod]
        };
      } catch (error) {
        console.error('Error in useKPIData:', error);
        throw error;
      }
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    // Remove suspense mode
    // suspense: true,
    // Keep reduced network requests
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });
}