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

export function useKPIData(teamId: string | null, year: number) {
  return useQuery({
    queryKey: ['kpi-data', teamId, year],
    queryFn: async () => {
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
        const [targetsResult, consultantsResult, missionsResult] = await Promise.all([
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
            const query = supabase
              .from('mission_consultants')
              .select(`
                monthly_days,
                daily_rate,
                mission:missions!inner (
                  status
                ),
                consultant:profiles!inner (
                  team,
                  user_roles (role)
                )
              `)
              .eq('profiles.user_roles.role', 'consultant')
              .neq('missions.status', 'pipeline'); // Exclude pipeline missions

            if (teamName) {
              query.eq('profiles.team', teamName);
            }

            console.log('Missions query:', query);
            const result = await query;
            console.log('Missions result:', result);
            return result;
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
        if (missionsResult.error) {
          console.error('Missions query error:', missionsResult.error);
          throw missionsResult.error;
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

        // Calculate monthly revenue and CAVA
        const monthlyRevenue = Array(12).fill(0);
        const monthlyCAVA = Array(12).fill(0);
        const monthlyDaysWorked = Array(12).fill(0); // For TJM calculation
        
        missionsResult.data?.forEach(mission => {
          const monthlyDays = mission.monthly_days as Array<{ month: string; days: number }>;
          monthlyDays?.forEach(({ month, days }) => {
            const monthDate = new Date(month);
            if (monthDate.getFullYear() === year) {
              const monthIndex = monthDate.getMonth();
              const revenue = days * mission.daily_rate;
              monthlyRevenue[monthIndex] += revenue;
              monthlyCAVA[monthIndex] += revenue; // Since we filtered pipeline missions in the query
              monthlyDaysWorked[monthIndex] += days;
            }
          });
        });

        const revenueYearTotal = monthlyRevenue.reduce((sum, revenue) => sum + revenue, 0);
        const CAVAYearTotal = monthlyCAVA.reduce((sum, revenue) => sum + revenue, 0);

        // Calculate TJM for each month (revenue / days worked)
        const monthlyTJM = monthlyRevenue.map((revenue, index) => {
          const daysWorked = monthlyDaysWorked[index];
          return daysWorked > 0 ? Math.round(revenue / daysWorked) : 0;
        });

        // Calculate yearly TJM
        const yearlyRevenue = monthlyRevenue.reduce((sum, rev) => sum + rev, 0);
        const yearlyDays = monthlyDaysWorked.reduce((sum, days) => sum + days, 0);
        const yearlyTJM = yearlyDays > 0 ? Math.round(yearlyRevenue / yearlyDays) : 0;

        // Calculate working days for each month
        const monthlyWorkingDays = Array.from({ length: 12 }, (_, monthIndex) => 
          getWorkingDaysInMonth(year, monthIndex)
        );
        const yearlyWorkingDays = monthlyWorkingDays.reduce((sum, days) => sum + days, 0);

        // Calculate CA Cible (target revenue)
        const monthlyCACible = monthlyWorkingDays.map((days, index) => {
          const consultantTarget = monthlyTotals[index];
          const averageTJM = monthlyTJM[index] || 0;
          return Math.round(days * consultantTarget * averageTJM);
        });

        const CACibleYearTotal = monthlyCACible.reduce((sum, revenue) => sum + revenue, 0);

        // Calculate revenue per consultant (Revenue par CLT)
        const monthlyRevenuePerConsultant = monthlyRevenue.map((revenue, index) => {
          const consultantCount = monthlyConsultants[index];
          return consultantCount > 0 ? Math.round(revenue / consultantCount) : 0;
        });

        const yearlyRevenuePerConsultant = consultantYearTotal > 0 
          ? Math.round(revenueYearTotal / consultantYearTotal)
          : 0;

        const calculateAverage = (values: number[]) => {
          const nonZeroValues = values.slice(0, 12).filter(v => v > 0);
          return nonZeroValues.length > 0 
            ? nonZeroValues.reduce((a, b) => a + b, 0) / nonZeroValues.length 
            : 0;
        };

        return {
          nbCollabCible: [...monthlyTotals.slice(0, 12), calculateAverage(monthlyTotals)],
          nbCollabReel: [...monthlyConsultants, consultantYearTotal],
          revenueCLT: [...monthlyRevenuePerConsultant, yearlyRevenuePerConsultant],
          tjm: [...monthlyTJM, yearlyTJM],
          workingDays: [...monthlyWorkingDays, yearlyWorkingDays],
          cava: [...monthlyCAVA, CAVAYearTotal],
          caCible: [...monthlyCACible, CACibleYearTotal]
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