import { supabase } from "@/integrations/supabase/client";

// Fonction pour calculer le TJM pondéré en fonction des jours alloués par mois
function calculateWeightedTJM(mc: MissionConsultantRow): number {
  // Si pas de données mensuelles, retourner le TJM par défaut
  if (!mc.monthly_days || mc.monthly_days.length === 0) {
    return mc.daily_rate;
  }
  
  // Filtrer les mois avec TJM > 0
  const validMonths = mc.monthly_days.filter(m => {
    // Si TJM spécifique est défini, l'utiliser, sinon utiliser le TJM global
    const tjm = m.tjm !== undefined ? m.tjm : mc.daily_rate;
    return tjm > 0 && m.days > 0;
  });
  
  // Calculer le total des jours valides (avec TJM > 0)
  const totalValidDays = validMonths.reduce((sum, m) => sum + (m.days || 0), 0);
  
  // Si aucun jour valide, retourner le TJM global
  if (totalValidDays === 0) {
    return mc.daily_rate;
  }
  
  // Vérifier si des TJM spécifiques par mois existent
  if (mc.monthly_days.some(m => m.tjm)) {
    // Calculer la somme pondérée des TJM avec seulement les mois valides
    const weightedSum = validMonths.reduce((sum, m) => {
      // Si TJM spécifique est défini, l'utiliser, sinon utiliser le TJM global
      const tjm = m.tjm !== undefined ? m.tjm : mc.daily_rate;
      return sum + (tjm * m.days);
    }, 0);
    
    // Calculer la moyenne pondérée et l'arrondir
    return Math.round(weightedSum / totalValidDays);
  }
  
  // Si aucun TJM spécifique n'est défini, retourner le TJM global
  return mc.daily_rate;
}

// Types for Supabase responses
export interface MissionConsultantRow {
  id: string;
  mission_id: string;
  consultant_id: string;
  monthly_days: Array<{
    month: string;
    days: number;
    tjm?: number;
  }>;
  daily_rate: number;
  status?: string;
  // These can either be nested objects or arrays from the database
  missions: any; // Handles both single object and array
  profiles: any; // Handles both single object and array
  // Optional fields that we may set manually
  mission?: {
    id: string;
    label: string;
    client_id?: string;
    type?: string;
  };
  profile?: {
    id: string;
    full_name: string;
    team?: string;
    arrival_date?: string | null;
    departure_date?: string | null; 
  };
}

export interface MissionConsultant {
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
    tjm?: number;
  }>;
  status?: string;
}

export interface ConsultantWithMissions {
  id: string;
  full_name: string;
  team?: string;
  missions: MissionConsultant[];
  metrics: {
    productionRate: number;
    billingRateExclPipe: number;
    billingRateInclPipe: number;
    workingDays: number;
  };
}

export interface ForecastData {
  consultants: ConsultantWithMissions[];
  metrics: {
    occupancyRate: number;
    staffedDays: number;
    totalDays: number;
    activeMissions: number;
    forecastedRevenue: number;
    monthlyAllocations: any[];
  };
}

function formatMissionConsultant(mc: MissionConsultantRow, year: number, includeAllYears: boolean = false): MissionConsultant | null {
  // Check if mission has any days in the selected year - only if not including all years
  const hasDataForYear = includeAllYears || (mc.monthly_days || []).some(md => 
    md.month.startsWith(`${year}-`)
  );

  if (!hasDataForYear) {
    return null; // Skip missions that don't have data for the selected year
  }

  // Get mission from the proper structure - either mc.mission or from mc.missions
  const mission = mc.mission || (Array.isArray(mc.missions) ? mc.missions[0] : mc.missions);
  
  if (!mission) {
    console.warn('Missing mission data for:', mc);
    return null;
  }
  
  // Ensure mission type is one of the expected values
  let missionType: 'billable' | 'internal' | 'other' = 'other';
  
  if (mission.type === 'billable' || mission.type === 'internal') {
    missionType = mission.type;
  }
  
  return {
    id: mc.id,
    mission: {
      id: mission.id,
      label: mission.label,
      tjm: mission.tjm || mc.daily_rate,
      type: missionType,
      client: {
        name: ''
      }
    },
    monthly_days: mc.monthly_days || [],
    status: mc.status
  };
}

function calculateWorkingDaysForYear(year: number): number {
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth(); // 0-11

  if (year < currentYear) {
    return 252; // Full year
  }

  // For current year, calculate up to current month
  return Math.min(252 * ((currentMonth + 1) / 12), 252);
}

function calculateMetrics(consultant: ConsultantWithMissions, year: number) {
  const workingDays = calculateWorkingDaysForYear(year);
  
  // Calculate days for each mission type
  const missionDays = consultant.missions.reduce((acc, mission) => {
    const days = mission.monthly_days.reduce((sum, md) => sum + (md.days || 0), 0);
    
    switch (mission.mission.type) {
      case 'billable':
        acc.billable += days;
        break;
      case 'internal':
        acc.internal += days;
        break;
      default:
        acc.other += days;
    }
    return acc;
  }, { billable: 0, internal: 0, other: 0 });

  const totalDays = missionDays.billable + missionDays.internal + missionDays.other;

  return {
    productionRate: (totalDays / workingDays) * 100,
    billingRateExclPipe: (missionDays.billable / workingDays) * 100,
    billingRateInclPipe: ((missionDays.billable + missionDays.internal) / workingDays) * 100,
    workingDays
  };
}

function calculateOccupancyRate(missions: MissionConsultant[], year: number): number {
  // Implementation here
  return 0;
}

function calculateStaffedDays(missions: MissionConsultant[], year: number): number {
  // Implementation here
  return 0;
}

function calculateRevenue(missions: MissionConsultant[], year: number): number {
  // Implementation here
  return 0;
}

export async function fetchPersonalForecast(userId: string, year: number): Promise<ForecastData> {
  const { data, error } = await supabase
    .from('mission_consultants')
    .select(`
      id,
      mission_id,
      consultant_id,
      monthly_days,
      daily_rate,
      status,
      missions!inner (
        id,
        label,
        client_id,
        type
      ),
      profiles!inner (
        id,
        full_name
      )
    `)
    .eq('consultant_id', userId);

  if (error) throw error;
  if (!data) return { consultants: [], metrics: defaultMetrics };

  // Debug raw mission data
  console.log('Raw mission data from DB:', JSON.stringify(
    data.slice(0, 2).map(item => ({
      id: item.id,
      mission_info: {
        missions: item.missions,
        type: Array.isArray(item.missions) 
          ? (item.missions[0] as any)?.type 
          : (item.missions as any)?.type
      }
    })), 
    null, 2)
  );

  const formattedMissions = data
    .map(mc => {
      // Extract mission and profile from the response
      const mission = Array.isArray(mc.missions) ? mc.missions[0] : mc.missions;
      
      // Skip if missing essential data
      if (!mission) return null;
      
      // Call formatMissionConsultant with the extracted mission
      return formatMissionConsultant({
        ...mc,
        mission
      }, year);
    })
    .filter((m): m is MissionConsultant => m !== null);

  if (!formattedMissions.length) {
    return { consultants: [], metrics: defaultMetrics };
  }

  // Get profile from the first item in data
  const profileData = data[0]?.profiles;
  const profile = Array.isArray(profileData) ? profileData[0] : profileData;

  const consultant: ConsultantWithMissions = {
    id: userId,
    full_name: profile?.full_name || 'Unknown',
    missions: formattedMissions,
    metrics: {
      productionRate: 0,
      billingRateExclPipe: 0,
      billingRateInclPipe: 0,
      workingDays: 0
    }
  };

  return {
    consultants: [consultant],
    metrics: defaultMetrics
  };
}

const defaultMetrics = {
  occupancyRate: 0,
  staffedDays: 0,
  totalDays: 252,
  activeMissions: 0,
  forecastedRevenue: 0,
  monthlyAllocations: []
};

export async function fetchAllForecast(year: number, selectedTeam: string = 'all'): Promise<ForecastData> {
  console.log(`[fetchAllForecast] Fetching forecast for year ${year} and team ${selectedTeam || 'all'}`);
  
  try {
    // Direct query for mission consultants without pre-filtering by profile
    let query = supabase
      .from('mission_consultants')
      .select(`
        id,
        mission_id,
        consultant_id,
        monthly_days,
        daily_rate,
        status,
        missions!inner (
          id,
          label,
          client_id,
          type
        ),
        profiles!inner (
          id,
          full_name,
          team
        )
      `);
    
    // Add team filter if applicable (not "all" and not undefined)
    if (selectedTeam && selectedTeam !== 'all') {
      // Use eq instead of ilike to be compatible with both text and enum types
      query = query.eq('profiles.team', selectedTeam);
    }
    
    const { data, error } = await query;
    
    if (error) {
      console.error('[fetchAllForecast] Error fetching data:', error);
      return { consultants: [], metrics: defaultMetrics };
    }
    
    console.log(`[fetchAllForecast] Found ${data?.length || 0} mission_consultant records`);
    
    if (!data || data.length === 0) {
      return { consultants: [], metrics: defaultMetrics };
    }
    
    const consultantMap = new Map<string, ConsultantWithMissions>();
    
    data.forEach(mc => {
      // Extract profile and mission from the API response
      const profileData = Array.isArray(mc.profiles) ? mc.profiles[0] : mc.profiles;
      const missionData = Array.isArray(mc.missions) ? mc.missions[0] : mc.missions;
      
      // Skip if missing essential data
      if (!profileData || !missionData) return;
      
      const formattedMission = formatMissionConsultant({
        ...mc,
        mission: missionData
      }, year);
      
      if (!formattedMission) return;
      
      if (!consultantMap.has(mc.consultant_id)) {
        consultantMap.set(mc.consultant_id, {
          id: mc.consultant_id,
          full_name: profileData.full_name,
          team: profileData.team,
          missions: [],
          metrics: {
            productionRate: 0,
            billingRateExclPipe: 0,
            billingRateInclPipe: 0,
            workingDays: calculateWorkingDaysForYear(year)
          }
        });
      }
      
      consultantMap.get(mc.consultant_id)!.missions.push(formattedMission);
    });
    
    // Calculate metrics for each consultant
    consultantMap.forEach(consultant => {
      consultant.metrics = calculateMetrics(consultant, year);
    });
    
    const consultants = Array.from(consultantMap.values())
      .filter(c => c.missions.length > 0)
      .sort((a, b) => a.full_name.localeCompare(b.full_name)); // Sort alphabetically by name
    
    return {
      consultants,
      metrics: {
        occupancyRate: calculateOccupancyRate(consultants.flatMap(c => c.missions), year),
        staffedDays: calculateStaffedDays(consultants.flatMap(c => c.missions), year),
        totalDays: 252,
        activeMissions: consultants.reduce((sum, c) => sum + c.missions.length, 0),
        forecastedRevenue: calculateRevenue(consultants.flatMap(c => c.missions), year),
        monthlyAllocations: []
      }
    };
  } catch (err) {
    console.error('[fetchAllForecast] Unexpected error:', err);
    return { consultants: [], metrics: defaultMetrics };
  }
}

export async function fetchTeamForecast(managerId: string, year: number): Promise<ForecastData> {
  const { data: profile } = await supabase
    .from('profiles')
    .select('managed')
    .eq('id', managerId)
    .single();

  const managedIds = profile?.managed || [];
  
  // If no managed IDs and not an admin, return empty result
  if (!managedIds.length) {
    console.log('No managed consultants found for', managerId);
    // For admin users, we'll fetch all consultants instead
    const { data: isAdmin } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', managerId)
      .single();
      
    if (isAdmin?.role !== 'admin') {
      return { consultants: [], metrics: defaultMetrics };
    }
    
    // Admin users can see all consultants (handled below)
  }

  // Fetch all related mission consultant data
  const { data, error } = await supabase
    .from('mission_consultants')
    .select(`
      id,
      mission_id,
      consultant_id,
      monthly_days,
      daily_rate,
      status,
      missions!inner (
        id,
        label,
        client_id,
        type
      ),
      profiles!inner (
        id,
        full_name,
        team
      )
    `)
    .in('consultant_id', managedIds);

  if (error) throw error;
  if (!data) return { consultants: [], metrics: defaultMetrics };

  const consultantMap = new Map<string, ConsultantWithMissions>();
  
  data.forEach(mc => {
    // Extract profile and mission from the API response
    const profileData = Array.isArray(mc.profiles) ? mc.profiles[0] : mc.profiles;
    const missionData = Array.isArray(mc.missions) ? mc.missions[0] : mc.missions;
    
    // Skip if missing essential data
    if (!profileData || !missionData) return;
    
    const formattedMission = formatMissionConsultant({
      ...mc,
      mission: missionData
    }, year);
    
    if (!formattedMission) return;

    if (!consultantMap.has(mc.consultant_id)) {
      consultantMap.set(mc.consultant_id, {
        id: mc.consultant_id,
        full_name: profileData.full_name,
        team: profileData.team,
        missions: [],
        metrics: {
          productionRate: 0,
          billingRateExclPipe: 0,
          billingRateInclPipe: 0,
          workingDays: calculateWorkingDaysForYear(year)
        }
      });
    }
    
    consultantMap.get(mc.consultant_id)!.missions.push(formattedMission);
  });

  // Calculate metrics for each consultant
  consultantMap.forEach(consultant => {
    consultant.metrics = calculateMetrics(consultant, year);
  });

  const consultants = Array.from(consultantMap.values())
    .filter(c => c.missions.length > 0)
    .sort((a, b) => a.full_name.localeCompare(b.full_name)); // Sort alphabetically by name

  return {
    consultants,
    metrics: {
      occupancyRate: calculateOccupancyRate(consultants.flatMap(c => c.missions), year),
      staffedDays: calculateStaffedDays(consultants.flatMap(c => c.missions), year),
      totalDays: 252,
      activeMissions: consultants.reduce((sum, c) => sum + c.missions.length, 0),
      forecastedRevenue: calculateRevenue(consultants.flatMap(c => c.missions), year),
      monthlyAllocations: []
    }
  };
}

function processForcastData(missions: any[]) {
  // Process the data to calculate KPIs
  // This is a placeholder - implement the actual calculations
  return {
    occupancyRate: 0,
    staffedDays: 0,
    totalDays: 252,
    activeMissions: missions?.length || 0,
    forecastedRevenue: 0,
    monthlyAllocations: []
  };
}

function processTeamForecastData(teamMissions: any[]) {
  // Process the team data
  return teamMissions.map(member => ({
    ...member,
    kpis: processForcastData(member.missions)
  }));
} 
