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
  // Check if dates_with_values exists and has data
  const hasDatesWithValues = absence.dates_with_values && 
    !(Array.isArray(absence.dates_with_values) && absence.dates_with_values.length === 0) && 
    !(typeof absence.dates_with_values === 'string' && (absence.dates_with_values === '[]' || absence.dates_with_values === ''));
  
  if (!hasDatesWithValues) {
    // If no dates_with_values, we can optionally fall back to date range calculation
    // For now, return 0 to be consistent with the fix in other components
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

// Helper function to fetch revenue targets from the database
const getRevenueTargets = async (year: number, teamName: string | null) => {
  // Fetch revenue targets from revenue_targets table
  let query = supabase
    .from('revenue_targets')
    .select('*')
    .eq('year', year);
  
  const { data, error } = await query;
  
  if (error) {
    console.error('Error fetching revenue targets:', error);
    return Array(12).fill(0); // Return zeros on error
  }

  // If we have data, extract the monthly values
  if (data && data.length > 0) {
    console.log('Revenue targets data:', data);
    
    // Convert teamName to lowercase for case-insensitive comparison
    const normalizedTeamName = teamName?.toLowerCase();
    
    // Find the matching category for the team name
    let targetCategory = 'total'; // Default to total
    
    if (normalizedTeamName) {
      // Check if there's a direct matching category
      if (data.some(target => target.category?.toLowerCase() === normalizedTeamName)) {
        targetCategory = normalizedTeamName;
      } else {
        // Map team names to categories
        if (normalizedTeamName === 'marketing' || normalizedTeamName === 'brand_experience') {
          targetCategory = 'marketing';
        } else if (normalizedTeamName === 'product' || normalizedTeamName === 'software') {
          targetCategory = 'product';
        } else if (normalizedTeamName === 'ux' || normalizedTeamName === 'ux_design') {
          targetCategory = 'ux';
        } else if (normalizedTeamName === 'transvers' || normalizedTeamName === 'transverse') {
          targetCategory = 'transvers';
        }
        // If no match is found, we'll use 'total' as default
      }
    }
    
    console.log(`Using target category "${targetCategory}" for team "${teamName}"`);
    
    // Find targets for the selected category
    const categoryTargets = data.filter(target => target.category === targetCategory);
    
    if (categoryTargets.length > 0) {
      // Process by month to get the target value for each month
      return Array(12).fill(0).map((_, idx) => {
        const month = idx + 1;
        const monthTarget = categoryTargets.find(item => item.month === month);
        return monthTarget?.value || 0;
      });
    }
    
    // Fallback to total category if specific category doesn't have data
    if (targetCategory !== 'total') {
      const totalTargets = data.filter(target => target.category === 'total');
      if (totalTargets.length > 0) {
        console.log('Falling back to total category targets');
        return Array(12).fill(0).map((_, idx) => {
          const month = idx + 1;
          const monthTarget = totalTargets.find(item => item.month === month);
          return monthTarget?.value || 0;
        });
      }
    }
  }

  console.log('Using hardcoded revenue targets for year:', year);
  // Fallback to hardcoded values if no data in database or no match found
  return year === 2024 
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
    : Array(12).fill(0); // Default for years other than 2024 or 2025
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
          console.log(`Fetching team data for ID: ${teamId}`);
          const { data: teamData, error: teamError } = await supabase
            .from('teams')
            .select('name')
            .eq('id', teamId)
            .single();

          if (teamError) {
            console.error('Error fetching team data:', teamError);
            throw teamError;
          }
          if (teamData && teamData.name) {
            teamName = teamData.name.toLowerCase(); // team enum values are lowercase
            console.log(`Team name retrieved: ${teamData.name} (normalized to: ${teamName})`);
          } else {
            console.log('Team data not found or has no name');
          }
        } else {
          console.log('No teamId provided, using null for teamName');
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

          // Missions revenue query - simplified to use the year column directly
          (async () => {
            console.log(`Fetching missions for year ${year} using year column filter`);
            
            // Build the query with all filters at the database level
            const query = supabase
              .from('mission_consultants')
              .select(`
                monthly_days,
                daily_rate,
                year,
                status,
                mission:missions (
                  id,
                  label,
                  type,
                  status,
                  start_date,
                  end_date
                ),
                profiles!mission_consultants_consultant_id_fkey (
                  team
                )
              `)
              // Revenir à la requête originale pour éviter les erreurs
              .eq('year', year)
              
            // Add team filter if needed
            if (teamName) {
              query.eq('profiles.team', teamName);
            }
            
            // Execute the query
            const { data, error } = await query;
            
            if (error) {
              console.error('Error fetching missions by year:', error);
              throw error;
            }
            
            // Récupérer les données de base
            let initialMissionsData = data || [];
            
            console.log(`Successfully fetched ${initialMissionsData.length} missions for year ${year}${teamName ? ` and team ${teamName}` : ''}`);
            
            // Pour l'année 2026, nous devons faire une requête supplémentaire pour récupérer les missions manquantes
            if (year === 2026) {
              try {
                // Récupérer TOUTES les missions sans filtre d'année
                const { data: allMissionsData, error: allMissionsError } = await supabase
                  .from('mission_consultants')
                  .select(`
                    id,
                    monthly_days,
                    daily_rate,
                    year,
                    status,
                    mission:missions (
                      id,
                      label,
                      type,
                      status,
                      start_date,
                      end_date
                    ),
                    profiles!mission_consultants_consultant_id_fkey (
                      team
                    )
                  `);
                
                if (allMissionsError) {
                  console.error('Error fetching all missions:', allMissionsError);
                } else if (allMissionsData) {
                  console.log(`Fetched ${allMissionsData.length} total missions from database`);
                  
                  // Créer un ensemble des IDs des missions déjà récupérées
                  // Utiliser une combinaison de l'ID de mission et de consultant pour éviter les doublons
                  const existingMissionIds = new Set();
                  initialMissionsData.forEach(m => {
                    const missionData = m.mission as any;
                    const missionId = Array.isArray(missionData) ? missionData[0]?.id : missionData?.id;
                    if (missionId) {
                      existingMissionIds.add(missionId);
                    }
                  });
                  
                  // Filtrer pour ne garder que les missions avec des données pour 2026 et qui ne sont pas déjà dans initialMissionsData
                  const missionsFor2026 = allMissionsData.filter(mission => {
                    // Éviter les doublons
                    const missionData = mission.mission as any;
                    const missionId = Array.isArray(missionData) ? missionData[0]?.id : missionData?.id;
                    if (missionId && existingMissionIds.has(missionId)) {
                      return false;
                    }
                    
                    // Vérifier si la mission a des données pour 2026
                    const monthlyDays = typeof mission.monthly_days === 'string'
                      ? JSON.parse(mission.monthly_days)
                      : mission.monthly_days;
                    
                    return monthlyDays?.some((md: any) => {
                      const month = md.month;
                      return month && month.startsWith('2026-');
                    });
                  });
                  
                  console.log(`Found ${missionsFor2026.length} additional missions with data for 2026`);
                  
                  // Log les missions manquantes spécifiques que nous recherchons
                  const missingMissionIds = [
                    'b3a63cb0-d5b5-49b6-b36f-7c757501f7b5',
                    'cd5e0eb0-8896-404f-a7b6-94f0ecd0e4b1',
                    'e5b40361-d742-4f9b-8c03-942c5062dbd1',
                    'a64ff398-ece4-4c31-8a09-82f4df61d113'
                  ];
                  
                  missingMissionIds.forEach(id => {
                    const found = allMissionsData.find(m => {
                      // Vérifier si mission est un tableau ou un objet
                      const missionData = m.mission as any;
                      if (Array.isArray(missionData)) {
                        return missionData.length > 0 && missionData[0]?.id === id;
                      } else {
                        return missionData?.id === id;
                      }
                    });
                    
                    if (found) {
                      const missionData = (found.mission as any);
                      const missionInfo = Array.isArray(missionData) ? missionData[0] : missionData;
                      const profileData = (found.profiles as any);
                      const profileInfo = Array.isArray(profileData) ? profileData[0] : profileData;
                      
                      console.log(`Found missing mission ${id} in all missions data:`, {
                        missionId: missionInfo?.id,
                        label: missionInfo?.label,
                        team: profileInfo?.team,
                        status: found.status,
                        hasMonthlyDays: !!found.monthly_days
                      });
                    } else {
                      console.log(`Missing mission ${id} not found in database`);
                    }
                  });
                  
                  // Combiner les données
                  initialMissionsData = [...initialMissionsData, ...missionsFor2026];
                  console.log(`Combined data now has ${initialMissionsData.length} missions`);
                }
              } catch (additionalError) {
                console.error('Error processing additional missions:', additionalError);
              }
            }
            
            // Assigner les données combinées
            missionsData = initialMissionsData;
            
            // Debug log for 2026
            if (year === 2026) {
              console.log(`=== DEBUG: MISSIONS DATA FOR 2026 ===`);
              console.log(`Total missions count: ${missionsData.length}`);
              
              // Check for missions with January 2026 data
              const jan2026Missions = missionsData.filter(mission => {
                const monthlyDays = typeof mission.monthly_days === 'string'
                  ? JSON.parse(mission.monthly_days)
                  : mission.monthly_days;
                
                return monthlyDays?.some((md: any) => md.month === '2026-01');
              });
              
              console.log(`Missions with January 2026 data: ${jan2026Missions.length}`);
              
              // Calculate total expected revenue for SQL comparison
              let sqlTotalRevenue = 0;
              let sqlTotalRevenueExcludingAF = 0;
              let sqlTotalRevenueExcludingInternal = 0;
              let sqlTotalRevenueExcludingPipeline = 0;
              
              // Count missions by type
              let afMissionsCount = 0;
              let internalMissionsCount = 0;
              let pipelineMissionsCount = 0;
              
              jan2026Missions.forEach(mission => {
                const monthlyDays = typeof mission.monthly_days === 'string'
                  ? JSON.parse(mission.monthly_days)
                  : mission.monthly_days;
                
                const jan2026Data = monthlyDays?.find((md: any) => md.month === '2026-01');
                if (jan2026Data) {
                  const days = parseFloat(String(jan2026Data.days).replace(',', '.'));
                  const tjm = jan2026Data.tjm ?? mission.daily_rate;
                  const revenue = Math.round(days * tjm);
                  
                  // Add to total revenue (all missions)
                  sqlTotalRevenue += revenue;
                  
                  // Track by mission type
                  if (mission.profiles?.team === 'af') {
                    afMissionsCount++;
                  } else {
                    sqlTotalRevenueExcludingAF += revenue;
                  }
                  
                  if (mission.mission?.type === 'internal') {
                    internalMissionsCount++;
                  } else {
                    sqlTotalRevenueExcludingInternal += revenue;
                  }
                  
                  if (mission.status === 'pipeline') {
                    pipelineMissionsCount++;
                  } else {
                    sqlTotalRevenueExcludingPipeline += revenue;
                  }
                  
                  // Log individual mission revenue
                  console.log(`SQL COMPARISON - Mission ${mission.mission?.id}: team=${mission.profiles?.team}, type=${mission.mission?.type}, status=${mission.status}, days=${days}, tjm=${tjm}, revenue=${revenue}`);
                }
              });
              
              console.log(`SQL COMPARISON - Total expected January 2026 revenue (all missions): ${sqlTotalRevenue}`);
              console.log(`SQL COMPARISON - Difference from SQL query result (252975): ${sqlTotalRevenue - 252975}`);
              
              // Log breakdown by mission type
              console.log(`SQL COMPARISON - Missions breakdown: AF=${afMissionsCount}, Internal=${internalMissionsCount}, Pipeline=${pipelineMissionsCount}`);
              console.log(`SQL COMPARISON - Revenue excluding AF: ${sqlTotalRevenueExcludingAF}`);
              console.log(`SQL COMPARISON - Revenue excluding Internal: ${sqlTotalRevenueExcludingInternal}`);
              console.log(`SQL COMPARISON - Revenue excluding Pipeline: ${sqlTotalRevenueExcludingPipeline}`);
              
              // Calculate revenue with different combinations of filters
              const revenueExcludingAFAndInternal = jan2026Missions
                .filter(m => m.profiles?.team !== 'af' && m.mission?.type !== 'internal')
                .reduce((total, mission) => {
                  const monthlyDays = typeof mission.monthly_days === 'string'
                    ? JSON.parse(mission.monthly_days)
                    : mission.monthly_days;
                  
                  const jan2026Data = monthlyDays?.find((md: any) => md.month === '2026-01');
                  if (jan2026Data) {
                    const days = parseFloat(String(jan2026Data.days).replace(',', '.'));
                    const tjm = jan2026Data.tjm ?? mission.daily_rate;
                    return total + Math.round(days * tjm);
                  }
                  return total;
                }, 0);
                
              console.log(`SQL COMPARISON - Revenue excluding AF and Internal: ${revenueExcludingAFAndInternal}`);
              
              // Log first few missions with January data
              jan2026Missions.slice(0, 3).forEach((mission, idx) => {
                const monthlyDays = typeof mission.monthly_days === 'string'
                  ? JSON.parse(mission.monthly_days)
                  : mission.monthly_days;
                
                const jan2026Data = monthlyDays?.find((md: any) => md.month === '2026-01');
                
                console.log(`Mission ${idx+1}:`, {
                  id: mission.mission?.id,
                  type: mission.mission?.type,
                  status: mission.status,
                  team: mission.profiles?.team,
                  daily_rate: mission.daily_rate,
                  jan_days: jan2026Data?.days,
                  jan_tjm: jan2026Data?.tjm
                });
              });
            }
            
            if (missionsData.length > 0) {
              // Log a sample mission for verification
              const sampleMission = missionsData[0];
              console.log(`Sample mission for year ${year}:`, {
                missionId: sampleMission.mission?.id,
                year: sampleMission.year,
                status: sampleMission.status,
                monthlyDaysCount: typeof sampleMission.monthly_days === 'string' 
                  ? JSON.parse(sampleMission.monthly_days).length 
                  : Array.isArray(sampleMission.monthly_days) 
                    ? sampleMission.monthly_days.length 
                    : 'Not an array'
              });
              
              // Vérifier si les missions manquantes sont présentes dans les données brutes
              if (year === 2026) {
                const missingMissionIds = [
                  '35094258-1009-476d-8cd4-f8fd7f954988',  // LFM Régie SEO
                  'b3a63cb0-d5b5-49b6-b36f-7c757501f7b5',  // LFM Régie Paid ads
                  'cd5e0eb0-8896-404f-a7b6-94f0ecd0e4b1',  // Celltrion Sensibilisation Pharmaciens
                  'e5b40361-d742-4f9b-8c03-942c5062dbd1',  // PF Dermaweb & webinaires
                  'a64ff398-ece4-4c31-8a09-82f4df61d113'   // LFM SEO Netlinking
                ];
                
                console.log('=== CHECKING FOR MISSING MISSIONS IN RAW DATA ===');
                missingMissionIds.forEach(id => {
                  const missionsWithId = missionsData.filter(m => m.mission?.id === id);
                  if (missionsWithId.length > 0) {
                    missionsWithId.forEach((mission, index) => {
                      console.log(`Found missing mission ${id} (${index + 1}/${missionsWithId.length}):`, {
                        missionId: mission.mission?.id,
                        missionLabel: mission.mission?.label,
                        team: mission.profiles?.team,
                        type: mission.mission?.type,
                        status: mission.status,
                        dailyRate: mission.daily_rate,
                        monthlyDays: mission.monthly_days
                      });
                    });
                  } else {
                    console.log(`Mission ${id} not found in raw data`);
                  }
                });
              }
            }
            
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
        
        // Initialize monthly CAVA array that includes AF team
        const monthlyCAVAWithAF = Array(12).fill(0);

        // Simple calculation: sum of (days * daily_rate) for each month
        console.log(`=== DEBUG: CAVA CALCULATION (WITHOUT AF) FOR YEAR ${year} ===`);
        const filteredMissionsForCAVA = missionsData
          .filter(mission => {
            // IMPORTANT: For January 2026 debugging, log mission details before filtering
            if (year === 2026) {
              const monthlyDays = typeof mission.monthly_days === 'string'
                ? JSON.parse(mission.monthly_days)
                : mission.monthly_days;
              
              const jan2026Data = monthlyDays?.find((md: any) => md.month === '2026-01');
              if (jan2026Data) {
                const days = parseFloat(String(jan2026Data.days).replace(',', '.'));
                const tjm = jan2026Data.tjm ?? mission.daily_rate;
                const revenue = Math.round(days * tjm);
                
                console.log(`FILTERING CHECK - Mission ${mission.mission?.id}: team=${mission.profiles?.team}, type=${mission.mission?.type}, status=${mission.status}, days=${days}, tjm=${tjm}, revenue=${revenue}`);
              }
            }
            
            // Skip if not the right team
            if (teamName && mission.profiles?.team !== teamName) {
              if (year === 2026) console.log(`Excluding mission ${mission.mission?.id} due to team mismatch: ${mission.profiles?.team} vs ${teamName}`);
              return false;
            }
            // Skip internal missions always
            if (mission.mission?.type === 'internal') {
              if (year === 2026) console.log(`Excluding mission ${mission.mission?.id} because it's internal`);
              return false;
            }
            // Skip pipeline mission_consultants
            if (mission.status === 'pipeline') {
              if (year === 2026) console.log(`Excluding pipeline mission_consultant from CAVA calculation: ${mission.mission?.id}`);
              return false;
            }
            // Commenté pour inclure les missions AF dans le calcul du CAVA
            // if (mission.profiles?.team === 'af' && teamName !== 'af') {
            //   if (year === 2026) console.log(`Excluding AF team mission ${mission.mission?.id}`);
            //   return false;
            // }
            
            // Log si c'est une mission AF pour débogage
            if (year === 2026 && mission.profiles?.team === 'af') {
              console.log(`Including AF team mission ${mission.mission?.id} in CAVA calculation`);
            }
            if (year === 2026) console.log(`Including mission ${mission.mission?.id} in CAVA calculation`);
            return true;
          });
          
        if (year === 2026) {
          console.log(`Total missions for CAVA: ${filteredMissionsForCAVA.length}`);
          
          // Créer une liste de tous les mission_id inclus dans le calcul
          const includedMissionIds = filteredMissionsForCAVA
            .filter(mission => {
              const monthlyDays = typeof mission.monthly_days === 'string'
                ? JSON.parse(mission.monthly_days)
                : mission.monthly_days;
              
              return monthlyDays?.some((md: any) => md.month === '2026-01');
            })
            .map(mission => mission.mission?.id);
          
          console.log(`=== INCLUDED MISSION IDS FOR JANUARY 2026 ===`);
          console.log(JSON.stringify(includedMissionIds));
          
          // Calculer le total du CAVA pour janvier 2026 pour vérification
          let januaryCavaTotal = 0;
          
          // Créer une map pour suivre les revenus par mission_id
          const missionRevenues = new Map();
          
          filteredMissionsForCAVA.forEach(mission => {
            const missionId = mission.mission?.id;
            const missionLabel = mission.mission?.label;
            const teamName = mission.profiles?.team;
            const missionType = mission.mission?.type;
            const missionStatus = mission.status;
            
            const monthlyDays = typeof mission.monthly_days === 'string'
              ? JSON.parse(mission.monthly_days)
              : mission.monthly_days;
            
            const jan2026Data = monthlyDays?.find((md: any) => md.month === '2026-01');
            if (jan2026Data) {
              const days = Math.round(parseFloat(String(jan2026Data.days).replace(',', '.')) * 100) / 100;
              const tjm = jan2026Data.tjm ?? mission.daily_rate;
              const revenue = Math.round(days * tjm);
              januaryCavaTotal += revenue;
              
              // Stocker les informations dans la map
              if (missionRevenues.has(missionId)) {
                const existing = missionRevenues.get(missionId);
                missionRevenues.set(missionId, {
                  ...existing,
                  count: existing.count + 1,
                  totalRevenue: existing.totalRevenue + revenue,
                  details: [...existing.details, { days, tjm, revenue }]
                });
              } else {
                missionRevenues.set(missionId, {
                  label: missionLabel,
                  team: teamName,
                  type: missionType,
                  status: missionStatus,
                  count: 1,
                  totalRevenue: revenue,
                  details: [{ days, tjm, revenue }]
                });
              }
              
              console.log(`Mission ${missionId} (${missionLabel}) revenue: ${revenue} (days=${days}, tjm=${tjm}, team=${teamName}, type=${missionType}, status=${missionStatus})`);
            }
          });
          
          console.log(`=== MISSION REVENUE SUMMARY ===`);
          let totalRevenueCheck = 0;
          missionRevenues.forEach((data, missionId) => {
            console.log(`Mission ${missionId} (${data.label}): ${data.totalRevenue}€ (${data.count} occurrences, team=${data.team}, type=${data.type}, status=${data.status})`);
            if (data.count > 1) {
              console.log(`  Details: ${JSON.stringify(data.details)}`);
            }
            totalRevenueCheck += data.totalRevenue;
          });
          
          console.log(`Total CAVA for January 2026: ${januaryCavaTotal}`);
          console.log(`Total CAVA (check): ${totalRevenueCheck}`);
          console.log(`Total unique missions: ${missionRevenues.size}`);
        }
        
        filteredMissionsForCAVA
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
                
                // Debug log for 2026
                if (year === 2026 && monthIndex === 0) {
                  console.log(`CAVA Debug (Without AF) - Mission: ${mission.mission?.id}, Month: ${monthData.month}, Days: ${days}, TJM: ${tjm}, Revenue: ${revenue}, Team: ${mission.profiles?.team}`);
                  
                  // Detailed SQL comparison for January 2026
                  console.log(`SQL COMPARISON - Mission ${mission.mission?.id}: This would be included in SQL query with days=${days}, TJM=${tjm}, Revenue=${revenue}`);
                }
              }
            });
          });

        // Calculate CAVA including AF team (maintenant identique au calcul sans AF puisque nous incluons déjà les missions AF)
        console.log(`=== DEBUG: CAVA CALCULATION (WITH AF) FOR YEAR ${year} ===`);
        const filteredMissionsForCAVAWithAF = missionsData
          .filter(mission => {
            // Skip if not the right team (but ALWAYS include AF team)
            if (teamName && mission.profiles?.team !== teamName && mission.profiles?.team !== 'af') {
              if (year === 2026) console.log(`Excluding mission ${mission.mission?.id} due to team mismatch (with AF): ${mission.profiles?.team} vs ${teamName}`);
              return false;
            }
            // Skip internal missions always
            if (mission.mission?.type === 'internal') {
              if (year === 2026) console.log(`Excluding mission ${mission.mission?.id} because it's internal (with AF)`);
              return false;
            }
            // Skip pipeline mission_consultants
            if (mission.status === 'pipeline') {
              if (year === 2026) console.log(`Excluding pipeline mission_consultant from CAVA calculation (with AF): ${mission.mission?.id}`);
              return false;
            }
            if (year === 2026) console.log(`Including mission ${mission.mission?.id} in CAVA calculation (with AF)`);
            return true;
          });
          
        if (year === 2026) {
          console.log(`Total missions for CAVA with AF: ${filteredMissionsForCAVAWithAF.length}`);
          
          // Créer une liste de tous les mission_id inclus dans le calcul avec AF
          const includedMissionIdsWithAF = filteredMissionsForCAVAWithAF
            .filter(mission => {
              const monthlyDays = typeof mission.monthly_days === 'string'
                ? JSON.parse(mission.monthly_days)
                : mission.monthly_days;
              
              return monthlyDays?.some((md: any) => md.month === '2026-01');
            })
            .map(mission => mission.mission?.id);
          
          console.log(`=== INCLUDED MISSION IDS FOR JANUARY 2026 (WITH AF) ===`);
          console.log(JSON.stringify(includedMissionIdsWithAF));
          
          // Calculer le total du CAVA pour janvier 2026 pour vérification (avec AF)
          let januaryCavaTotalWithAF = 0;
          filteredMissionsForCAVAWithAF.forEach(mission => {
            const monthlyDays = typeof mission.monthly_days === 'string'
              ? JSON.parse(mission.monthly_days)
              : mission.monthly_days;
            
            const jan2026Data = monthlyDays?.find((md: any) => md.month === '2026-01');
            if (jan2026Data) {
              const days = Math.round(parseFloat(String(jan2026Data.days).replace(',', '.')) * 100) / 100;
              const tjm = jan2026Data.tjm ?? mission.daily_rate;
              const revenue = Math.round(days * tjm);
              januaryCavaTotalWithAF += revenue;
              
              console.log(`Mission ${mission.mission?.id} revenue (with AF): ${revenue} (days=${days}, tjm=${tjm})`);
            }
          });
          
          console.log(`Total CAVA for January 2026 (with AF): ${januaryCavaTotalWithAF}`);
        }
        
        filteredMissionsForCAVAWithAF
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
                monthlyCAVAWithAF[monthIndex] += revenue;
                
                // Debug log for 2026
                if (year === 2026 && monthIndex === 0) {
                  console.log(`CAVA Debug (With AF) - Mission: ${mission.mission?.id}, Month: ${monthData.month}, Days: ${days}, TJM: ${tjm}, Revenue: ${revenue}, Team: ${mission.profiles?.team}`);
                }
              }
            });
          });

        const CAVAYearTotal = monthlyCAVA.reduce((sum, revenue) => sum + revenue, 0);
        const CAVAWithAFYearTotal = monthlyCAVAWithAF.reduce((sum, revenue) => sum + revenue, 0);

        // Replace the current monthlyWorkingDays calculation with:
        const monthlyWorkingDays = Array.from({ length: 12 }, (_, monthIndex) => 
          getWorkingDaysInMonth(year, monthIndex)
        );

        // Then in the monthlyRates calculation, update the rates calculation:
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
              if (teamName && mission.profiles?.team !== teamName) return false;
              if (mission.mission?.type === 'internal') return false;
              if (mission.status === 'pipeline') return false;
              // Exclude AF team members only if we're not specifically looking at the AF team
              if (mission.profiles?.team === 'af' && teamName !== 'af') return false;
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

          // Calculate billable days (including pipeline)
          const billableDaysWithPipe = missionsData
            .filter(mission => {
              if (teamName && mission.profiles?.team !== teamName) return false;
              if (mission.mission?.type === 'internal') return false;
              // Exclude AF team members only if we're not specifically looking at the AF team
              if (mission.profiles?.team === 'af' && teamName !== 'af') return false;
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
              if (teamName && mission.profiles?.team !== teamName) return false;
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

          // Use NB CR HA for full view and NB Collab Réel for team view
          const useCollabCount = teamId !== null ? monthlyConsultants[index] : nbCRHA;
          const totalPossibleDays = (workingDays * useCollabCount) - absenceDays;

          return {
            withoutPipe: +(((billableDaysWithoutPipe / totalPossibleDays) * 100).toFixed(1)),
            withPipe: +(((billableDaysWithPipe / totalPossibleDays) * 100).toFixed(1)),
            prod: +(((allDays / totalPossibleDays) * 100).toFixed(1))
          };
        });

        // Calculate varCum /cibleCA (cumulative variance from target)
        let cumulativeVariance = 0;
        const varCum = monthlyRates.map((rate, index) => {
          const cava = monthlyCAVA[index];
          // Calculate difference in thousands of euros (k€)
          // Negative value means we're below target
          const monthlyDiff = -Math.round((rate.withoutPipe - cava) / 1000);
          // Add to running total
          cumulativeVariance += monthlyDiff;
          return cumulativeVariance;
        });

        // Calculate Pipe Pondéré (Weighted Pipeline)
        console.log('==== PIPELINE CALCULATION DEBUG ====');
        console.log('Total missions data length:', missionsData.length);
        
        const monthlyPipelineRevenue = Array(12).fill(0);
        
        // First, calculate the raw pipeline revenue per month
        missionsData
          .filter(mission => {
            // Only include pipeline missions
            if (mission.status !== 'pipeline') {
              return false;
            }
            // Skip if not the right team
            if (teamName && mission.profiles?.team !== teamName) {
              return false;
            }
            // Exclude AF team members only if we're not specifically looking at the AF team
            if (mission.profiles?.team === 'af' && teamName !== 'af') {
              return false;
            }
            return true;
          })
          .forEach(mission => {
            const monthlyDays = typeof mission.monthly_days === 'string' 
              ? JSON.parse(mission.monthly_days) 
              : mission.monthly_days;
            
            if (!monthlyDays || !Array.isArray(monthlyDays)) {
              console.log(`Skipping mission with invalid monthly_days:`, mission.mission?.id);
              return;
            }
            
            // Process each month entry in the monthlyDays array
            monthlyDays.forEach(monthData => {
              if (!monthData.month || !monthData.days) return;
              
              // Extract the month index (0-11) from the month string (format: "YYYY-MM")
              const dateMatch = monthData.month.match(/^(\d{4})-(\d{1,2})$/);
              if (!dateMatch) return;
              
              const entryYear = parseInt(dateMatch[1]);
              const entryMonth = parseInt(dateMatch[2]) - 1; // 0-based month index
              
              // Skip if not the requested year
              if (entryYear !== year) return;
              
              // Get the days and tjm
              const days = parseFloat(String(monthData.days).replace(',', '.'));
              const tjm = monthData.tjm ?? mission.daily_rate; // Use month-specific TJM if available
              
              // Calculate raw pipeline revenue
              const revenue = days * tjm;
              monthlyPipelineRevenue[entryMonth] += revenue;
              
              console.log(`Pipeline mission ${mission.mission?.id}: Month=${monthData.month}, Days=${days}, TJM=${tjm}, Revenue=${revenue}`);
            });
          });
        
        console.log('Monthly raw pipeline revenue:', monthlyPipelineRevenue);
        
        // Then calculate TJM using billable days (excluding internal missions)
        const monthlyTJM = monthlyCAVA.map((revenue, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          
          // Get full pipeline revenue for this month (before weighting)
          const pipelineRevenue = monthlyPipelineRevenue[index] || 0;
          
          // Sum billable days (excluding internal missions and pipeline)
          const billableDays = missionsData
            .filter(mission => {
              // Skip if not the right team
              if (teamName && mission.profiles?.team !== teamName) {
                return false;
              }
              // Skip internal missions and pipeline
              if (mission.mission?.type === 'internal' || mission.status === 'pipeline') {
                return false;
              }
              // Exclude AF team members only if we're not specifically looking at the AF team
              if (mission.profiles?.team === 'af' && teamName !== 'af') {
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
          
          // Sum pipeline days
          const pipelineDays = missionsData
            .filter(mission => {
              // Skip if not the right team
              if (teamName && mission.profiles?.team !== teamName) {
                return false;
              }
              // Only include pipeline missions
              if (mission.status !== 'pipeline') {
                return false;
              }
              // Exclude AF team members only if we're not specifically looking at the AF team
              if (mission.profiles?.team === 'af' && teamName !== 'af') {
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
          
          // Calculate total billable days including pipeline
          const totalBillableDays = billableDays + pipelineDays;
          
          // Calculate TJM based on total revenue (CA + full pipeline) and total billable days
          const totalRevenue = revenue + pipelineRevenue;
          
          return totalBillableDays > 0 ? Math.round(totalRevenue / totalBillableDays) : 0;
        });

        // Calculate TJM sur CRA - using CRA data for past months, same as regular TJM for current/future
        const currentDate = new Date();
        const currentYear = currentDate.getFullYear();
        const currentMonth = currentDate.getMonth(); // 0-based

        // Fetch CRA data for past months
        const monthlyCRADays = await Promise.all(
          Array(12).fill(0).map(async (_, index) => {
            const monthDate = new Date(year, index, 1);
            
            // Only query CRA data for past months
            if (year < currentYear || (year === currentYear && index < currentMonth)) {
              try {
                // Query to get CRA entries with date in this month
                const { data: craData, error } = await supabase
                  .from('cra')
                  .select('days_values, mission_id')
                  .gte('date', `${year}-${String(index + 1).padStart(2, '0')}-01`)
                  .lt('date', index === 11 
                    ? `${year + 1}-01-01` 
                    : `${year}-${String(index + 2).padStart(2, '0')}-01`);
                
                if (error) {
                  console.error('Error fetching CRA data for TJM sur CRA:', error);
                  return null;
                }
                
                // Filter CRA data by team if needed
                const filteredCRAData = teamName 
                  ? await filterCRADataByTeam(craData, teamName) 
                  : craData;
                
                // Calculate days from CRA data
                let totalCRADays = 0;
                for (const cra of filteredCRAData || []) {
                  if (cra.days_values) {
                    const daysValues = typeof cra.days_values === 'string'
                      ? JSON.parse(cra.days_values)
                      : cra.days_values;
                    
                    // Sum days for this month only
                    for (const [dateStr, days] of Object.entries(daysValues)) {
                      const date = new Date(dateStr);
                      if (date.getMonth() === index) {
                        totalCRADays += parseFloat(String(days));
                      }
                    }
                  }
                }
                return totalCRADays;
              } catch (error) {
                console.error('Error processing CRA data for TJM sur CRA:', error);
                return null;
              }
            }
            return null; // Return null for current/future months
          })
        );

        // Filter the CRA data to only include billable missions for TJM sur CRA calculation
        const billableMonthlyCRADays = await Promise.all(
          monthlyCRADays.map(async (totalDays, index) => {
            // Only process past months with CRA data
            if (totalDays === null || !(year < currentYear || (year === currentYear && index < currentMonth))) {
              return totalDays;
            }

            try {
              // Query to get CRA entries with date in this month
              const { data: craData, error } = await supabase
                .from('cra')
                .select(`                  days_values, 
                  mission_id,
                  missions!inner (
                    type
                  )
                `)
                .eq('missions.type', 'billable') // Only include billable missions
                .gte('date', `${year}-${String(index + 1).padStart(2, '0')}-01`)
                .lt('date', index === 11 
                  ? `${year + 1}-01-01` 
                  : `${year}-${String(index + 2).padStart(2, '0')}-01`);
              
              if (error) {
                console.error('Error fetching billable CRA data:', error);
                return totalDays; // Fallback to original calculation
              }
              
              // Filter CRA data by team if needed
              const filteredCRAData = teamName 
                ? await filterCRADataByTeam(craData, teamName) 
                : craData;
              
              // Calculate days from CRA data
              let totalBillableCRADays = 0;
              for (const cra of filteredCRAData || []) {
                if (cra.days_values) {
                  const daysValues = typeof cra.days_values === 'string'
                    ? JSON.parse(cra.days_values)
                    : cra.days_values;
                  
                  // Sum days for this month only
                  for (const [dateStr, days] of Object.entries(daysValues)) {
                    const date = new Date(dateStr);
                    if (date.getMonth() === index) {
                      totalBillableCRADays += parseFloat(String(days));
                    }
                  }
                }
              }
              return totalBillableCRADays;
            } catch (error) {
              console.error('Error processing billable CRA data:', error);
              return totalDays; // Fallback to original calculation
            }
          })
        );

        // Helper function to filter CRA data by team
        async function filterCRADataByTeam(craData: any[], teamName: string) {
          if (!craData?.length) return [];
          
          // Get unique mission IDs from CRA data
          const missionIds = [...new Set(craData.map(cra => cra.mission_id))];
          
          // Get missions with their team info
          const { data: missionsWithTeam } = await supabase
            .from('missions')
            .select(`
              id,
              profiles!missions_team_id_fkey (
                team
              )
            `)
            .in('id', missionIds);
          
          // Filter missions by team
          const teamMissionIds = missionsWithTeam
            ?.filter(mission => {
              // Handle the nested profiles structure
              const profile = mission.profiles as { team?: string } | null;
              return profile?.team === teamName;
            })
            ?.map(mission => mission.id) || [];
          
          // Filter CRA data to only include missions from the specified team
          return craData.filter(cra => teamMissionIds.includes(cra.mission_id));
        }

        // Calculate TJM sur CRA using CRA days for past months, regular TJM for current/future
        const monthlyTJMCRA = monthlyCAVA.map((revenue, index) => {
          const monthDate = new Date(year, index, 1);
          
          // For past months, use CRA data if available
          if (year < currentYear || (year === currentYear && index < currentMonth)) {
            const craDays = billableMonthlyCRADays[index];
            
            // If we have CRA data and days > 0, calculate TJM based on CRA days
            if (craDays && craDays > 0) {
              return Math.round(revenue / craDays);
            }
          }
          
          // For current/future months or if no CRA data, use regular TJM
          return monthlyTJM[index];
        });

        // Log comparison between TJM and TJM sur CRA
        console.log('=== TJM vs TJM sur CRA Comparison ===');
        for (let i = 0; i < 12; i++) {
          const monthName = new Date(year, i, 1).toLocaleString('default', { month: 'long' });
          console.log(`${monthName}: TJM=${monthlyTJM[i]}€, TJM sur CRA=${monthlyTJMCRA[i]}€, Diff=${monthlyTJMCRA[i] - monthlyTJM[i]}€`);
        }
        console.log('Annual: TJM=' + monthlyTJM.reduce((sum, rate) => sum + rate, 0) + '€');
        console.log('=== End Comparison ===');

        // Similarly for yearly TJM
        const yearlyBillableDays = missionsData
          .filter(mission => {
            // Skip if not the right team
            if (teamName && mission.profiles?.team !== teamName) {
              return false;
            }
            // Skip internal missions and pipeline
            if (mission.mission?.type === 'internal' || mission.status === 'pipeline') {
              return false;
            }
            // Exclude AF team members only if we're not specifically looking at the AF team
            if (mission.profiles?.team === 'af' && teamName !== 'af') {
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
          
        // Sum yearly pipeline days
        const yearlyPipelineDays = missionsData
          .filter(mission => {
            // Skip if not the right team
            if (teamName && mission.profiles?.team !== teamName) {
              return false;
            }
            // Only include pipeline missions
            if (mission.status !== 'pipeline') {
              return false;
            }
            // Exclude AF team members only if we're not specifically looking at the AF team
            if (mission.profiles?.team === 'af' && teamName !== 'af') {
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
          
        // Calculate yearly pipeline revenue (before weighting)
        const yearlyPipelineRevenue = monthlyPipelineRevenue.reduce((sum, revenue) => sum + revenue, 0);
        
        // Calculate total billable days including pipeline
        const totalYearlyBillableDays = yearlyBillableDays + yearlyPipelineDays;
        
        // Calculate TJM based on total revenue (CA + full pipeline) and total billable days
        const totalYearlyRevenue = CAVAWithAFYearTotal + yearlyPipelineRevenue;

        const yearlyTJM = totalYearlyBillableDays > 0 
          ? Math.round(totalYearlyRevenue / totalYearlyBillableDays)
          : 0;
          
        // Apply weighting factor and convert to thousands (k€)
        const weight = 0.8; // Pipeline weighting factor
        const pipePondere = monthlyPipelineRevenue.map((revenue, index) => {
          const weightedValue = Math.round((revenue * weight) / 1000); // Convert to thousands and apply weight
          console.log(`Month ${index + 1}: Raw=${revenue}€, Weighted=${revenue * weight}€, Final=${weightedValue}k€`);
          return weightedValue;
        });

        // Calculate CA + PipeP
        console.log('==== CA + PIPE CALCULATION DEBUG ====');
        const caPlusPipeP = monthlyCAVA.map((cava, index) => {
          // Convert CAVA to thousands (k€) for consistency with pipePondere
          const cavaInK = Math.round(cava / 1000);
          const pipeValue = pipePondere[index];
          const total = cavaInK + pipeValue;
          
          console.log(`Month ${index+1}: CAVA=${cavaInK}k€, Pipe=${pipeValue}k€, Total=${total}k€`);
          return total;
        });
        
        // Calculate yearly totals
        const CAVAInK = Math.round(CAVAYearTotal / 1000); // CAVA in thousands
        const caPlusPipePYearly = caPlusPipeP.reduce((sum, val) => sum + val, 0);
        const yearlyTotalInK = CAVAInK + pipePondere.reduce((sum, val) => sum + val, 0); // Total in thousands
        const yearlyTotalInEuros = yearlyTotalInK * 1000; // Convert back to euros
        
        // For yearly variance, it's typically 0
        const varCumYearly = 0;

        // Get CA Cible data
        const monthlyCACible = await getRevenueTargets(year, teamName);
        const CACibleYearTotal = monthlyCACible.reduce((sum, revenue) => sum + revenue, 0);
        
        // Now calculate CA + PipeP % with the correct denominator
        const caPlusPipePPercent = monthlyCACible.map((target, index) => {
          // Convert caPlusPipeP back to euros for percentage calculation
          const combinedValue = caPlusPipeP[index] * 1000;
          const percentage = target > 0 ? Math.round((combinedValue / target) * 100) : 0;
          
          console.log(`Month ${index+1}: Combined=${combinedValue}€, Target=${target}€, Percentage=${percentage}%`);
          return percentage;
        });
        
        // Calculate yearly CA + PipeP %
        const caPlusPipePPercentYearly = CACibleYearTotal > 0 ? 
          Math.round((yearlyTotalInEuros / CACibleYearTotal) * 100) : 0;
          
        console.log('==== END CA + PIPE CALCULATION DEBUG ====');

        // Log yearly totals
        console.log('==== YEARLY TOTALS ====');
        console.log('Yearly CAVA:', CAVAWithAFYearTotal, '€ =', CAVAInK, 'k€');
        console.log('Yearly Pipe Pondéré:', pipePondere.reduce((sum, val) => sum + val, 0), 'k€');
        console.log('Yearly CA + PipeP:', yearlyTotalInK, 'k€ =', yearlyTotalInEuros, '€');
        console.log('Yearly CA Cible:', CACibleYearTotal, '€');
        console.log('Yearly CA + PipeP %:', caPlusPipePPercentYearly, '%');
        console.log('==== END YEARLY TOTALS ====');

        // Calculate revenue per consultant (Revenue par CLT)
        const monthlyRevenuePerConsultant = monthlyCAVA.map((revenue, index) => {
          // Use NB CR HA when no team is selected, otherwise use NB Collab Réel
          const nbCRHA = Math.max(0, monthlyConsultants[index] - 3);
          const baseConsultantCount = teamId === null ? nbCRHA : monthlyConsultants[index];
          const result = baseConsultantCount > 0 ? Math.round(revenue / baseConsultantCount) : 0;
          
          // Debug log for January 2025
          if (year === 2025 && index === 0) {
            console.log('===== January 2025 Revenue par CLT (Standard) Calculation =====');
            console.log('CAVA:', revenue);
            console.log('Base Consultant Count:', baseConsultantCount);
            console.log('Calculation:', `${revenue} / ${baseConsultantCount} = ${result}`);
          }
          
          return result;
        });

        // Calculate new Revenue par CLT with absence adjustment
        const monthlyRevenuePerConsultantNew = await Promise.all(
          Array(12).fill(0).map(async (_, index) => {
            // First check if this is a past month (before current month)
            const isPastMonth = year < currentYear || (year === currentYear && index < currentMonth);
            
            // For future months, use the same calculation as standard Revenue par CLT
            if (!isPastMonth) {
              // Use NB CR HA when no team is selected, otherwise use NB Collab Réel
              const nbCRHA = Math.max(0, monthlyConsultants[index] - 3);
              const baseConsultantCount = teamId === null ? nbCRHA : monthlyConsultants[index];
              const result = baseConsultantCount > 0 ? Math.round(monthlyCAVA[index] / baseConsultantCount) : 0;
              
              // Debug log
              if (year === 2025 && index === 0) {
                console.log('===== January 2025 Revenue par CLT (new) using standard calculation (future month) =====');
                console.log('CAVA:', monthlyCAVA[index]);
                console.log('Base Consultant Count:', baseConsultantCount);
                console.log('Calculation:', `${monthlyCAVA[index]} / ${baseConsultantCount} = ${result}`);
              }
              
              return result;
            }
            
            // For past months, use the CRA-based calculation
            try {
              // Get the month in format YYYY-MM
              const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
              
              // Fetch CRA data for this month
              const { data: craData, error } = await supabase
                .from('cra')
                .select(`
                  days_values, 
                  mission_id,
                  missions!inner (
                    type
                  )
                `)
                .eq('missions.type', 'billable') // Only include billable missions
                .gte('date', `${year}-${String(index + 1).padStart(2, '0')}-01`)
                .lt('date', index === 11 
                  ? `${year + 1}-01-01` 
                  : `${year}-${String(index + 2).padStart(2, '0')}-01`);
              
              if (error) {
                console.error('Error fetching billable CRA data:', error);
                return monthlyRevenuePerConsultant[index]; // Fallback to standard calculation
              }
              
              // Filter CRA data by team if needed
              const filteredCRAData = teamName 
                ? await filterCRADataByTeam(craData, teamName) 
                : craData;
              
              // Calculate total days from CRA data
              let totalBillableCRADays = 0;
              for (const cra of filteredCRAData || []) {
                if (cra.days_values) {
                  const daysValues = typeof cra.days_values === 'string'
                    ? JSON.parse(cra.days_values)
                    : cra.days_values;
                  
                  // Sum days for this month only
                  for (const [dateStr, days] of Object.entries(daysValues)) {
                    const date = new Date(dateStr);
                    if (date.getMonth() === index) {
                      totalBillableCRADays += parseFloat(String(days));
                    }
                  }
                }
              }
              
              // Calculate total revenue for this month (same as CAVA)
              const totalRevenue = monthlyCAVA[index];
              
              // Use NB CR HA when no team is selected, otherwise use NB Collab Réel
              const nbCRHA = Math.max(0, monthlyConsultants[index] - 3);
              const baseConsultantCount = teamId === null ? nbCRHA : monthlyConsultants[index];
              
              // Calculate the effective consultant count by subtracting absence FTE
              const workingDays = monthlyWorkingDays[index];
              const absenceDays = absences
                ?.reduce((total, absence) => total + getAbsenceDaysForMonth(absence, index), 0) || 0;
              const absenceFTE = absenceDays / workingDays;
              const effectiveConsultantCount = Math.max(0, baseConsultantCount - absenceFTE);
              
              // Calculate average TJM based on CRA days
              const averageTJM = totalBillableCRADays > 0 ? Math.round(totalRevenue / totalBillableCRADays) : 0;
              
              // Calculate revenue per consultant using CRA data and average TJM
              const result = effectiveConsultantCount > 0 
                ? Math.round((totalBillableCRADays * averageTJM) / effectiveConsultantCount)
                : 0;
              
              // Debug log for past months
              if (year === 2023 && index === 0) {
                console.log('===== January 2023 Revenue par CLT (new) Calculation (CRA-based) =====');
                console.log('Total CRA Days:', totalBillableCRADays);
                console.log('Total Revenue:', totalRevenue);
                console.log('Average TJM:', averageTJM);
                console.log('Base Consultant Count:', baseConsultantCount);
                console.log('Working Days:', workingDays);
                console.log('Absence Days:', absenceDays);
                console.log('Absence FTE:', absenceFTE);
                console.log('Effective Consultant Count:', effectiveConsultantCount);
                console.log('Calculation:', `(${totalBillableCRADays} * ${averageTJM}) / ${effectiveConsultantCount} = ${result}`);
              }
              
              return result;
            } catch (error) {
              console.error(`Error calculating Revenue par CLT (new) for month ${index + 1}:`, error);
              // Fallback to the standard calculation for this month
              return monthlyRevenuePerConsultant[index];
            }
          })
        );

        // Yearly calculation for Revenue par CLT (new)
        const yearlyCRARevenue = monthlyRevenuePerConsultantNew.map((revenue, index) => {
          // Use NB CR HA when no team is selected, otherwise use NB Collab Réel
          const nbCRHA = Math.max(0, monthlyConsultants[index] - 3);
          const baseConsultantCount = teamId === null ? nbCRHA : monthlyConsultants[index];
          
          // Calculate total revenue for this month
          return revenue * baseConsultantCount;
        });

        const yearlyCRARevenueTotal = yearlyCRARevenue.reduce((sum, revenue) => sum + revenue, 0);

        // Yearly average calculation for Revenue par CLT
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

        // Yearly calculation for Revenue par CLT (new)
        const yearlyAbsenceFTE = yearlyAbsenceDays / monthlyWorkingDays.reduce((sum, days) => sum + days, 0);
        const yearlyEffectiveConsultantCount = Math.max(0, (teamId === null ? Math.max(0, consultantYearTotal - 3) : consultantYearTotal) - yearlyAbsenceFTE);
        const yearlyRevenuePerConsultantNew = yearlyEffectiveConsultantCount > 0 
          ? Math.round(yearlyCRARevenueTotal / yearlyEffectiveConsultantCount)
          : 0;

        // Debug log for yearly calculation
        console.log('===== Yearly Revenue par CLT (new) Calculation =====');
        console.log('Yearly CRA Revenue:', yearlyCRARevenueTotal);
        console.log('Yearly Base Consultant Count:', (teamId === null ? Math.max(0, consultantYearTotal - 3) : consultantYearTotal));
        console.log('Yearly Working Days:', monthlyWorkingDays.reduce((sum, days) => sum + days, 0));
        console.log('Yearly Absence Days:', yearlyAbsenceDays);
        console.log('Yearly Absence FTE:', yearlyAbsenceFTE);
        console.log('Yearly Effective Consultant Count:', yearlyEffectiveConsultantCount);
        console.log('Calculation:', `${yearlyCRARevenueTotal} / ${yearlyEffectiveConsultantCount} = ${yearlyRevenuePerConsultantNew}`);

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
          tjmCRA: [...monthlyTJMCRA, yearlyTJM],
          workingDays: [...monthlyWorkingDays, monthlyWorkingDays.reduce((sum, days) => sum + days, 0)],
          absenceDays: [...monthlyAbsenceDays, yearlyAbsenceDays],
          cava: [...monthlyCAVA, CAVAYearTotal],
          cavaWithAF: [...monthlyCAVAWithAF, CAVAWithAFYearTotal],
          caCible: [...monthlyCACible, CACibleYearTotal],
          tauxFacturationHorsPipe: [...monthlyRates.map(r => r.withoutPipe), yearlyRates.withoutPipe],
          tauxFacturationAvecPipe: [...monthlyRates.map(r => r.withPipe), yearlyRates.withPipe],
          tauxProd: [...monthlyRates.map(r => r.prod), yearlyRates.prod],
          varCum: [...varCum, varCumYearly],
          pipePondere: [...pipePondere, pipePondere.reduce((sum, val) => sum + val, 0)],
          caPlusPipeP: [...caPlusPipeP, caPlusPipePYearly],
          caPlusPipePPercent: [...caPlusPipePPercent, caPlusPipePPercentYearly],
          monthlyCRADays: [...monthlyCRADays, monthlyCRADays.reduce((sum, days) => sum + (days || 0), 0)]
        };
      } catch (error) {
        console.error("Error in useKPIData:", error);
        throw error;
      }
    },
    gcTime: 30 * 60 * 1000,
    // Remove suspense mode
    // suspense: true,
    // Keep reduced network requests
    refetchOnWindowFocus: false,
    refetchOnMount: true,
    refetchOnReconnect: false,
    staleTime: 30 * 1000, // Reduce from 5 minutes to 30 seconds for more frequent refreshing
  });
}
