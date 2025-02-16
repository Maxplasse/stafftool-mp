import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface ForecastData {
  occupancyRate: number;
  staffedDays: number;
  totalDays: number;
  activeMissions: number;
  forecastedRevenue: number;
  monthlyAllocations: {
    mission: {
      id: string;
      label: string;
      tjm: number;
    };
    allocations: {
      [month: string]: number;
    };
  }[];
}

export function useForecastData(year: number) {
  return useQuery({
    queryKey: ['forecast', year],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('mission_consultants')
        .select(`
          id,
          monthly_days,
          daily_rate,
          missions!inner (
            id,
            label,
            type
          ),
          consultant:profiles!inner (
            id,
            full_name
          )
        `);

      if (error) throw error;
      
      // Process data with year parameter
      return processData(data, year);
    }
  });
}

function processMonthlyDays(monthlyDays: any[], year: number) {
  const allMonths = {} as Record<string, number>;
  
  for (let month = 1; month <= 12; month++) {
    const monthKey = `${year}-${String(month).padStart(2, '0')}`;
    allMonths[monthKey] = 0;
  }

  monthlyDays.forEach(md => {
    if (md.month.startsWith(year.toString())) {
      allMonths[md.month] = md.days;
    }
  });

  return allMonths;
}

function processData(data: any[], year: number): ForecastData {
  const monthlyAllocations = data.map(mc => ({
    mission: {
      id: mc.missions.id,
      label: mc.missions.label,
      tjm: mc.daily_rate
    },
    allocations: processMonthlyDays(mc.monthly_days || [], year)
  }));

  const staffedDays = monthlyAllocations.reduce((total, mission) => 
    total + Object.values(mission.allocations).reduce((sum, days) => sum + days, 0), 0);

  return {
    occupancyRate: (staffedDays / 252) * 100,
    staffedDays,
    totalDays: 252,
    activeMissions: monthlyAllocations.length,
    forecastedRevenue: monthlyAllocations.reduce((total, mission) => 
      total + Object.values(mission.allocations).reduce((sum, days) => 
        sum + (days * mission.mission.tjm), 0), 0),
    monthlyAllocations
  };
} 