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
    queryFn: async (): Promise<ForecastData> => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("No session");

      console.log('Current user ID:', session.user.id);

      // Copy exact working query from Activities
      const { data: consultantData, error } = await supabase
        .from('mission_consultants')
        .select(`
          consultant_id,
          monthly_days,
          mission:missions (
            id,
            label,
            status,
            client:clients (
              name
            )
          )
        `)
        .eq('consultant_id', session.user.id);

      console.log('Supabase query error:', error);
      console.log('Raw consultant data:', consultantData);

      if (!consultantData) {
        console.log('No consultant data found');
        return {
          occupancyRate: 0,
          staffedDays: 0,
          totalDays: 252,
          activeMissions: 0,
          forecastedRevenue: 0,
          monthlyAllocations: []
        };
      }

      const monthlyAllocations = consultantData.map(mc => {
        console.log('Processing mission:', mc.mission);
        console.log('Monthly days:', mc.monthly_days);

        return {
          mission: {
            id: mc.mission[0]?.id,
            label: mc.mission[0]?.label,
            tjm: 800 // Default TJM since it's not in the table
          },
          allocations: processMonthlyDays(mc.monthly_days || [], year)
        };
      });

      console.log('Processed monthly allocations:', monthlyAllocations);

      const staffedDays = monthlyAllocations.reduce((total, mission) => 
        total + Object.values(mission.allocations).reduce((sum, days) => sum + days, 0), 0);

      const totalDays = 252;
      const occupancyRate = (staffedDays / totalDays) * 100;
      const forecastedRevenue = monthlyAllocations.reduce((total, mission) => 
        total + Object.values(mission.allocations).reduce((sum, days) => 
          sum + (days * mission.mission.tjm), 0), 0);
      const activeMissions = monthlyAllocations.length;

      return {
        occupancyRate,
        staffedDays,
        totalDays,
        activeMissions,
        forecastedRevenue,
        monthlyAllocations
      };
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