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
  
  // For debugging
  console.log('Prorata calculation:', {
    consultant: { arrivalDate, departureDate },
    month: monthDate,
    workingDays: { actual: actualWorkingDays, total: totalWorkingDays },
    prorata: actualWorkingDays / totalWorkingDays
  });
  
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
  dates_list: string[]; 
  days_count: number;
}, monthIndex: number): number => {
  if (!absence.dates_list?.length) return 0;

  // Check if we have a half day (decimal in days_count)
  const hasHalfDay = absence.days_count % 1 !== 0;
  
  // Filter dates for the given month
  const datesInMonth = absence.dates_list.filter(dateStr => {
    const date = new Date(dateStr);
    return date.getMonth() === monthIndex;
  });

  if (!datesInMonth.length) return 0;

  // If the last day in dates_list is in this month and we have a half day
  if (hasHalfDay && datesInMonth.includes(absence.dates_list[absence.dates_list.length - 1])) {
    return datesInMonth.length - 0.5;
  }

  return datesInMonth.length;
};

export function useKPIData(teamId: string | null, year: number) {
  return useQuery({
    queryKey: ['kpi-data', teamId, year],
    queryFn: async () => {
      let missionsData: any[] = [];
      console.log('Starting KPI data fetch with teamId:', teamId);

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
          console.log('Found team:', teamName);
        }

        // Fetch absences data
        const query = supabase
          .from('absences')
          .select('start_date, end_date, days_count, status, dates_list')
          .eq('status', 'approved')
          .gte('start_date', `${year}-01-01`)
          .lte('end_date', `${year}-12-31`);

        // If team is specified, filter by team
        if (teamName) {
          query.eq('profiles.team', teamName);
        }

        const { data: absences, error: absencesError } = await query;

        console.log('Absences query with team filter:', { 
          teamName,
          data: absences, 
          error: absencesError 
        });

        // If we get data, then add the date filters
        if (absences && absences.length > 0) {
          const { data: filteredAbsences } = await supabase
            .from('absences')
            .select('start_date, end_date, days_count, status, dates_list')
            .eq('status', 'approved')
            .gte('start_date', `${year}-01-01`)
            .lte('start_date', `${year}-12-31`);

          console.log('Filtered absences:', filteredAbsences);
        }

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

            console.log('Targets query:', query);
            const result = await query;
            console.log('Targets result:', result);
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

            console.log('Consultants query:', query);
            const result = await query;
            console.log('Consultants result:', result);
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

              if (calculatedRevenue !== mission.revenue) {
                console.log('Revenue mismatch for mission', mission.id, {
                  calculated: calculatedRevenue,
                  stored: mission.revenue,
                  difference: calculatedRevenue - mission.revenue
                });
              }
            });

            console.log('Revenue comparison:', {
              calculatedTotal,
              storedTotal,
              difference: calculatedTotal - storedTotal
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
                consultant:profiles (
                  team,
                  user_roles (role)
                )
              `);

            if (teamName) {
              query.eq('profiles.team', teamName);
            }

            console.log('Missions query:', query);
            const { data, error } = await query;
            if (error) throw error;
            missionsData = data || [];

            // Debug log to see mission structure
            console.log('Mission data structure:', {
              firstMission: missionsData[0],
              missionTypes: missionsData.map(m => ({
                type: m.mission?.type,
                status: m.mission?.status
              }))
            });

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

        console.log('Raw targets data:', targetsResult.data);
        console.log('Raw consultants data:', consultantsResult.data);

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

        // For debugging January specifically
        let januaryDetails: Array<{
          missionId: string | null;
          days: number;
          rate: number;
          revenue: number;
        }> = [];

        // Initialize tracking for January 2024
        let january2024Days = 0;

        // Simple calculation: sum of (days * daily_rate) for each month
        missionsData.forEach((mission) => {
          const monthlyDays = typeof mission.monthly_days === 'string' 
            ? JSON.parse(mission.monthly_days) 
            : mission.monthly_days;

          monthlyDays?.forEach((monthData: { month: string; days: number }) => {
            const monthDate = new Date(monthData.month);
            if (monthDate.getFullYear() === year) {
              const monthIndex = monthDate.getMonth();
              // Convert comma to dot and parse as float, then round to 2 decimals
              const days = Math.round(parseFloat(String(monthData.days).replace(',', '.')) * 100) / 100;
              const revenue = Math.round(days * mission.daily_rate);
              monthlyCAVA[monthIndex] += revenue;

              // Track January details for the current year
              if (monthIndex === 0) {
                januaryDetails.push({
                  missionId: mission.mission?.status || null,
                  days: days,
                  rate: mission.daily_rate,
                  revenue: revenue
                });
                january2024Days += days;  // Add to January days counter
              }
            }
          });
        });

        // Log January details for verification
        console.log(`January ${year} Revenue Details:`, januaryDetails);
        console.log(`January ${year} Total:`, januaryDetails.reduce((sum, detail) => sum + detail.revenue, 0));
        console.log(`Total days worked in January ${year}:`, january2024Days);

        const CAVAYearTotal = monthlyCAVA.reduce((sum, revenue) => sum + revenue, 0);

        // Calculate TJM for each month (CAVA / total days from mission_consultants)
        const monthlyTJM = monthlyCAVA.map((revenue, index) => {
          // Sum all days for this month from mission_consultants, exactly matching SQL query approach
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          
          const totalDays = missionsData.reduce((total, mission) => {
            const monthlyDays = typeof mission.monthly_days === 'string' 
              ? JSON.parse(mission.monthly_days) 
              : mission.monthly_days;

            // Sum all days for this specific month, matching SQL's unnest approach
            const daysForMonth = monthlyDays
              ?.filter(md => md.month === monthStr)
              ?.reduce((sum, md) => sum + parseFloat(String(md.days)), 0) || 0;

            return total + daysForMonth;
          }, 0);

          // Debug log for January totals
          if (index === 0) {
            console.log('January TJM calculation:', {
              revenue,
              totalDays,
              missionsCount: missionsData.length,
              calculatedTJM: revenue / totalDays,
              roundedTJM: Math.floor(revenue / totalDays)
            });
          }

          // With 565 days and 492111 revenue, this should give us 871
          return totalDays > 0 ? Math.floor(revenue / totalDays) : 0;
        });

        // Calculate yearly TJM
        const yearlyTotalDays = missionsData.reduce((total, mission) => {
          const monthlyDays = typeof mission.monthly_days === 'string' 
            ? JSON.parse(mission.monthly_days) 
            : mission.monthly_days;

          // Sum all days for this year
          const yearDays = monthlyDays
            ?.filter(md => md.month.startsWith(year.toString()))
            ?.reduce((sum, md) => sum + parseFloat(String(md.days)), 0) || 0;

          return total + yearDays;
        }, 0);

        // Calculate yearly TJM using total CAVA and total days
        const yearlyTJM = yearlyTotalDays > 0 
          ? Math.floor(CAVAYearTotal / yearlyTotalDays)
          : 0;

        // Debug log
        console.log('Yearly TJM calculation:', {
          CAVAYearTotal,
          yearlyTotalDays,
          yearlyTJM
        });

        // Calculate working days for each month
        const monthlyWorkingDays = Array.from({ length: 12 }, (_, monthIndex) => 
          getWorkingDaysInMonth(year, monthIndex)
        );
        const yearlyWorkingDays = monthlyWorkingDays.reduce((sum, days) => sum + days, 0);

        // Calculate CA Cible (target revenue)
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

        // Calculate rates for each month and yearly totals
        const monthlyRates = monthlyWorkingDays.map((workingDays, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          
          // Get absences for this month
          const absenceDays = absences
            ?.reduce((total, absence) => total + getAbsenceDaysForMonth(absence, index), 0) || 0;

          // Calculate number of CR HA (consultants minus 3)
          const nbCRHA = Math.max(0, monthlyConsultants[index] - 3);

          // Calculate billable days (excluding internal missions and pipeline)
          const billableDaysWithoutPipe = missionsData.reduce((total, mission) => {
            if (mission.mission?.type === 'internal' || mission.mission?.status === 'pipeline') {
              return total;
            }
            const monthlyDays = typeof mission.monthly_days === 'string' 
              ? JSON.parse(mission.monthly_days) 
              : mission.monthly_days;
            return total + (monthlyDays
              ?.filter(md => md.month === monthStr)
              ?.reduce((sum, md) => sum + parseFloat(String(md.days)), 0) || 0);
          }, 0);

          // Calculate billable days (excluding only internal missions)
          const billableDaysWithPipe = missionsData.reduce((total, mission) => {
            if (mission.mission?.type === 'internal') {
              return total;
            }
            const monthlyDays = typeof mission.monthly_days === 'string' 
              ? JSON.parse(mission.monthly_days) 
              : mission.monthly_days;
            return total + (monthlyDays
              ?.filter(md => md.month === monthStr)
              ?.reduce((sum, md) => sum + parseFloat(String(md.days)), 0) || 0);
          }, 0);

          // Calculate all days (including internal missions)
          const allDays = missionsData.reduce((total, mission) => {
            const monthlyDays = typeof mission.monthly_days === 'string' 
              ? JSON.parse(mission.monthly_days) 
              : mission.monthly_days;
            return total + (monthlyDays
              ?.filter(md => md.month === monthStr)
              ?.reduce((sum, md) => sum + parseFloat(String(md.days)), 0) || 0);
          }, 0);

          // Calculate total possible days (working days * CR HA) - absences
          const totalPossibleDays = (workingDays * nbCRHA) - absenceDays;

          // Debug log for January
          if (index === 0) {
            console.log('January 2024 Rate Calculations:', {
              workingDays,
              consultants: monthlyConsultants[index],
              nbCRHA,
              absenceDays,
              totalPossibleDays,
              billableDaysWithoutPipe,
              tauxFacturationHorsPipe: `${billableDaysWithoutPipe} / ${totalPossibleDays} * 100`
            });
          }

          return {
            withoutPipe: Math.round((billableDaysWithoutPipe / totalPossibleDays) * 100),
            withPipe: Math.round((billableDaysWithPipe / totalPossibleDays) * 100),
            prod: Math.round((allDays / totalPossibleDays) * 100)
          };
        });

        // Calculate yearly totals using the same logic as monthly
        const yearlyBillableDaysWithoutPipe = missionsData.reduce((total, mission) => {
          if (mission.mission?.type === 'internal' || mission.mission?.status === 'pipeline') {
            return total;
          }
          const monthlyDays = typeof mission.monthly_days === 'string' 
            ? JSON.parse(mission.monthly_days) 
            : mission.monthly_days;
          return total + (monthlyDays
            ?.filter(md => md.month.startsWith(year.toString()))
            ?.reduce((sum, md) => sum + parseFloat(String(md.days)), 0) || 0);
        }, 0);

        const yearlyBillableDaysWithPipe = missionsData.reduce((total, mission) => {
          if (mission.mission?.type === 'internal') {
            return total;
          }
          const monthlyDays = typeof mission.monthly_days === 'string' 
            ? JSON.parse(mission.monthly_days) 
            : mission.monthly_days;
          return total + (monthlyDays
            ?.filter(md => md.month.startsWith(year.toString()))
            ?.reduce((sum, md) => sum + parseFloat(String(md.days)), 0) || 0);
        }, 0);

        const yearlyAllDays = missionsData.reduce((total, mission) => {
          const monthlyDays = typeof mission.monthly_days === 'string' 
            ? JSON.parse(mission.monthly_days) 
            : mission.monthly_days;
          return total + (monthlyDays
            ?.filter(md => md.month.startsWith(year.toString()))
            ?.reduce((sum, md) => sum + parseFloat(String(md.days)), 0) || 0);
        }, 0);

        // Calculate yearly absence days
        const yearlyAbsenceDays = absences
          ?.reduce((total, absence) => total + absence.days_count, 0) || 0;

        // Calculate yearly total possible days using CR HA
        const yearlyNbCRHA = Math.max(0, consultantYearTotal - 3);
        const yearlyTotalPossibleDays = (yearlyWorkingDays * yearlyNbCRHA) - yearlyAbsenceDays;

        // Calculate yearly rates
        const yearlyRates = {
          withoutPipe: Math.round((yearlyBillableDaysWithoutPipe / yearlyTotalPossibleDays) * 100),
          withPipe: Math.round((yearlyBillableDaysWithPipe / yearlyTotalPossibleDays) * 100),
          prod: Math.round((yearlyAllDays / yearlyTotalPossibleDays) * 100)
        };

        // At the start of the calculation
        console.log('Full mission data example:', missionsData[0]);

        // Calculate revenue per consultant (Revenue par CLT)
        const monthlyRevenuePerConsultant = monthlyCAVA.map((revenue, index) => {
          const nbCRHA = Math.max(0, monthlyConsultants[index] - 3);
          return nbCRHA > 0 ? Math.round(revenue / nbCRHA) : 0;
        });

        // Calculate new Revenue par CLT with absence adjustment
        const monthlyRevenuePerConsultantNew = monthlyCAVA.map((revenue, index) => {
          const workingDays = monthlyWorkingDays[index];
          const absenceDays = absences
            ?.reduce((total, absence) => total + getAbsenceDaysForMonth(absence, index), 0) || 0;

          const nbCRHA = Math.max(0, monthlyConsultants[index] - 3 - (absenceDays / workingDays));
          return nbCRHA > 0 ? Math.round(revenue / nbCRHA) : 0;
        });

        // Yearly average calculation with absence adjustment
        const yearlyRevenuePerConsultant = consultantYearTotal > 3 
          ? Math.round(CAVAYearTotal / (consultantYearTotal - 3 - (yearlyAbsenceDays / yearlyWorkingDays)))
          : 0;

        const yearlyRevenuePerConsultantNew = consultantYearTotal > 3 
          ? Math.round(CAVAYearTotal / (consultantYearTotal - 3 - (yearlyAbsenceDays / yearlyWorkingDays)))
          : 0;

        return {
          nbCollabCible: [...monthlyTotals.slice(0, 12), calculateAverage(monthlyTotals)],
          nbCollabReel: [...monthlyConsultants, consultantYearTotal],
          revenueCLT: [...monthlyRevenuePerConsultant, yearlyRevenuePerConsultant],
          revenueCLTNew: [...monthlyRevenuePerConsultantNew, yearlyRevenuePerConsultantNew],
          tjm: [...monthlyTJM, yearlyTJM],
          workingDays: [...monthlyWorkingDays, yearlyWorkingDays],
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