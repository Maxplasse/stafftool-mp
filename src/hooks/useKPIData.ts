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
    queryKey: ['kpi', teamId, year],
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
          .select(`
            start_date, 
            end_date, 
            days_count, 
            status, 
            dates_list,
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

        console.log('Absences query with AF team excluded:', { 
          teamName,
          data: absences, 
          error: absencesError 
        });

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
        missionsData
          .filter(mission => {
            // Skip if not the right team
            if (teamName && mission.consultant?.team !== teamName) {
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

                // Track January details for the current year
                if (monthIndex === 0) {
                  januaryDetails.push({
                    missionId: mission.mission?.status || null,
                    days: days,
                    rate: tjm,
                    revenue: revenue
                  });
                  january2024Days += days;
                }
              }
            });
          });

        // Log January details for verification
        console.log(`January ${year} Revenue Details:`, januaryDetails);
        console.log(`January ${year} Total:`, januaryDetails.reduce((sum, detail) => sum + detail.revenue, 0));
        console.log(`Total days worked in January ${year}:`, january2024Days);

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
          
          // Get absences for this month
          const absenceDays = absences
            ?.reduce((total, absence) => total + getAbsenceDaysForMonth(absence, index), 0) || 0;

          // Calculate number of CR HA (consultants minus 3)
          const nbCRHA = Math.max(0, monthlyConsultants[index] - 3);

          // Calculate billable days (excluding internal missions and pipeline)
          const billableDaysWithoutPipe = missionsData
            .filter(mission => {
              // Skip if not the right team
              if (teamName && mission.consultant?.team !== teamName) {
                return false;
              }
              // Skip internal missions and pipeline
              if (mission.mission?.type === 'internal' || mission.mission?.status === 'pipeline') {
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

          // Calculate billable days (excluding only internal missions)
          const billableDaysWithPipe = missionsData
            .filter(mission => {
              // Skip if not the right team
              if (teamName && mission.consultant?.team !== teamName) {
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
              if (teamName && mission.consultant?.team !== teamName) {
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

          // Inside the monthlyRates.map function, for December (index === 11)
          if (index === 11) {
            console.log('December 2024 Rate Calculations:', {
              workingDays,
              consultants: monthlyConsultants[index],
              nbCRHA,
              absenceDays,
              totalPossibleDays,
              billableDaysWithoutPipe,
              missionsBreakdown: missionsData
                .filter(mission => 
                  mission.mission?.type !== 'internal' && 
                  mission.mission?.status !== 'pipeline'
                )
                .map(mission => ({
                  missionId: mission.mission_id,
                  missionType: mission.mission?.type,
                  missionStatus: mission.mission?.status,
                  monthlyDays: mission.monthly_days
                    ?.filter(md => md.month === '2024-12')
                    .map(md => ({
                      days: parseFloat(String(md.days)),
                      tjm: md.tjm
                    }))
                })),
              absencesBreakdown: absences?.map(absence => ({
                dates: absence.dates_list.filter(date => new Date(date).getMonth() === 11),
                daysCount: getAbsenceDaysForMonth(absence, 11)
              })),
              tauxFacturationHorsPipe: `${billableDaysWithoutPipe} / ${totalPossibleDays} * 100`
            });
          }

          return {
            withoutPipe: Math.round((billableDaysWithoutPipe / totalPossibleDays) * 100),
            withPipe: Math.round((billableDaysWithPipe / totalPossibleDays) * 100),
            prod: Math.round((allDays / totalPossibleDays) * 100)
          };
        });

        // Then calculate TJM using billable days (excluding internal missions)
        const monthlyTJM = monthlyCAVA.map((revenue, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          
          // Sum billable days (excluding internal missions)
          const billableDays = missionsData
            .filter(mission => {
              // Skip if not the right team
              if (teamName && mission.consultant?.team !== teamName) {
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
            if (teamName && mission.consultant?.team !== teamName) {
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
          ? Math.round(CAVAYearTotal / (consultantYearTotal - 3 - (yearlyWorkingDays / yearlyWorkingDays)))
          : 0;

        const yearlyRevenuePerConsultantNew = consultantYearTotal > 3 
          ? Math.round(CAVAYearTotal / (consultantYearTotal - 3 - (yearlyWorkingDays / yearlyWorkingDays)))
          : 0;

        // For January 2024 specifically
        if (year === 2024) {
          const januaryIndex = 0; // January is index 0
          
          // Log billable days without pipe
          console.log('January 2024 - Taux de facturation hors pipe:');
          console.log('Numerator (billable days without pipe):', monthlyRates[januaryIndex].withoutPipe);
          console.log('Denominator (total possible days):', monthlyWorkingDays[januaryIndex]);
          console.log('Rate:', Math.round((monthlyRates[januaryIndex].withoutPipe / monthlyWorkingDays[januaryIndex]) * 100));

          // Log billable days with pipe
          console.log('\nJanuary 2024 - Taux de facturation avec pipe:');
          console.log('Numerator (billable days with pipe):', monthlyRates[januaryIndex].withPipe);
          console.log('Denominator (total possible days):', monthlyWorkingDays[januaryIndex]);
          console.log('Rate:', Math.round((monthlyRates[januaryIndex].withPipe / monthlyWorkingDays[januaryIndex]) * 100));

          // Log production rate
          console.log('\nJanuary 2024 - Taux de prod:');
          console.log('Numerator (all days - billable + internal):', monthlyRates[januaryIndex].prod);
          console.log('Denominator (total possible days):', monthlyWorkingDays[januaryIndex]);
          console.log('Rate:', Math.round((monthlyRates[januaryIndex].prod / monthlyWorkingDays[januaryIndex]) * 100));
        }

        // Calculate yearly rates before the return statement
        const yearlyRates = {
          withoutPipe: monthlyRates.reduce((sum, rate) => sum + rate.withoutPipe, 0) / monthlyRates.length,
          withPipe: monthlyRates.reduce((sum, rate) => sum + rate.withPipe, 0) / monthlyRates.length,
          prod: monthlyRates.reduce((sum, rate) => sum + rate.prod, 0) / monthlyRates.length
        };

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