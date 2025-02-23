import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { differenceInBusinessDays, endOfMonth, startOfMonth, isWithinInterval } from "date-fns";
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

        // Initialize tracking for January 2023
        let january2023Days = 0;

        // Add after january2023Days initialization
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

              // Track January details
              if (monthIndex === 0) {
                januaryDetails.push({
                  missionId: mission.mission?.status || null,
                  days: days,
                  rate: mission.daily_rate,
                  revenue: revenue
                });
              }

              // Track January days
              if (monthDate.getFullYear() === 2024 && monthDate.getMonth() === 0) {
                january2024Days += days;
              }
            }
          });
        });

        // Log January details for verification
        console.log('January 2023 Revenue Details:', januaryDetails);
        console.log('January 2023 Total:', januaryDetails.reduce((sum, detail) => sum + detail.revenue, 0));

        console.log('Total days worked in January 2023:', january2023Days);
        console.log('Total days worked in January 2024:', january2024Days);

        const CAVAYearTotal = monthlyCAVA.reduce((sum, revenue) => sum + revenue, 0);

        // Calculate TJM for each month (CAVA / total days from mission_consultants)
        const monthlyTJM = monthlyCAVA.map((revenue, index) => {
          // Sum all days for this month from mission_consultants
          const totalDays = missionsData.reduce((total, mission) => {
            const monthlyDays = typeof mission.monthly_days === 'string' 
              ? JSON.parse(mission.monthly_days) 
              : mission.monthly_days;

            const monthData = monthlyDays?.find((md: { month: string; days: number }) => {
              const date = new Date(md.month);
              return date.getFullYear() === year && date.getMonth() === index;
            });

            // Parse days as float and handle comma decimal separator
            const days = monthData ? parseFloat(String(monthData.days).replace(',', '.')) : 0;
            return total + days;
          }, 0);

          return totalDays > 0 ? Math.round(revenue / totalDays) : 0;
        });

        // Calculate yearly TJM
        const yearlyTJM = CAVAYearTotal > 0 
          ? Math.round(CAVAYearTotal / missionsData.reduce((total, mission) => {
              const monthlyDays = typeof mission.monthly_days === 'string' 
                ? JSON.parse(mission.monthly_days) 
                : mission.monthly_days;

              return total + monthlyDays?.reduce((sum: number, md: { days: number }) => 
                sum + parseFloat(String(md.days).replace(',', '.')), 0) || 0;
            }, 0))
          : 0;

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

        // Calculate revenue per consultant (Revenue par CLT)
        const monthlyRevenuePerConsultant = monthlyCAVA.map((revenue, index) => {
          // Get NB CR HA by subtracting 3 from NB Collab Réel
          const nbCRHA = Math.max(0, monthlyConsultants[index] - 3);
          // Divide CAVA by NB CR HA
          return nbCRHA > 0 ? Math.round(revenue / nbCRHA) : 0;
        });

        // Yearly average calculation
        const yearlyRevenuePerConsultant = consultantYearTotal > 3 
          ? Math.round(CAVAYearTotal / (consultantYearTotal - 3))
          : 0;

        // In the Chiffre d'affaires group, add these calculations
        const monthlyRates = monthlyWorkingDays.map((workingDays, index) => {
          const totalPossibleDays = workingDays * monthlyConsultants[index];
          if (totalPossibleDays === 0) return { withoutPipe: 0, withPipe: 0, prod: 0 };

          // Get actual worked days and pipeline days for this month
          const { actualDays, pipelineDays, productionDays } = missionsData.reduce((acc, mission) => {
            const monthlyDays = typeof mission.monthly_days === 'string' 
              ? JSON.parse(mission.monthly_days) 
              : mission.monthly_days;

            const monthData = monthlyDays?.find(md => {
              const date = new Date(md.month);
              return date.getFullYear() === year && date.getMonth() === index;
            });

            if (monthData) {
              if (mission.mission[0]?.status === 'pipeline') {
                acc.pipelineDays += monthData.days;
              } else if (mission.mission[0]?.status === 'production') {
                acc.productionDays += monthData.days;
              } else {
                acc.actualDays += monthData.days;
              }
            }
            return acc;
          }, { actualDays: 0, pipelineDays: 0, productionDays: 0 }) || { actualDays: 0, pipelineDays: 0, productionDays: 0 };

          return {
            withoutPipe: Math.round((actualDays / totalPossibleDays) * 100),
            withPipe: Math.round(((actualDays + pipelineDays) / totalPossibleDays) * 100),
            prod: Math.round(((actualDays + pipelineDays + productionDays) / totalPossibleDays) * 100)
          };
        });

        // At the start of the calculation
        console.log('Mission structure example:', missionsData[0]);

        return {
          nbCollabCible: [...monthlyTotals.slice(0, 12), calculateAverage(monthlyTotals)],
          nbCollabReel: [...monthlyConsultants, consultantYearTotal],
          revenueCLT: [...monthlyRevenuePerConsultant, yearlyRevenuePerConsultant],
          tjm: [...monthlyTJM, yearlyTJM],
          workingDays: [...monthlyWorkingDays, yearlyWorkingDays],
          cava: [...monthlyCAVA, CAVAYearTotal],
          caCible: [...monthlyCACible, CACibleYearTotal],
          tauxFacturationHorsPipe: [...monthlyRates.map(r => r.withoutPipe), calculateAverage(monthlyRates.map(r => r.withoutPipe))],
          tauxFacturationAvecPipe: [...monthlyRates.map(r => r.withPipe), calculateAverage(monthlyRates.map(r => r.withPipe))],
          tauxProd: [...monthlyRates.map(r => r.prod), calculateAverage(monthlyRates.map(r => r.prod))]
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