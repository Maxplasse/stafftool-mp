import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface MonthlyDayEntry {
  tjm: number;
  days: number;
  month: string;
}

interface MissionConsultant {
  id: string;  // mission_consultant id
  mission: {   // mission data
    id: string;
    label: string;
    type: string;
    client: { name: string }; // Updated to match the actual structure
  };
  monthly_days: MonthlyDayEntry[];
  current_month_days: number;
  reported_days: number;
  status?: 'pipeline' | 'signed' | 'completed';
}

interface UseActivitiesDataReturn {
  userMissions: MissionConsultant[];
  activities: any[];
  refetch: () => void;
}

export function useActivitiesData(year: number, month: number): UseActivitiesDataReturn {
  const {
    data: userMissions = [],
    refetch: refetchMissions,
  } = useQuery({
    queryKey: ["user-missions", year, month],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("No session");

      const monthStr = `${year}-${String(month).padStart(2, '0')}`;
      const monthDate = `${monthStr}-01`;

      // Get missions with proper client relationship
      console.log('Fetching mission consultants data for user:', session.user.id);
      const { data: missionsData, error: missionsError } = await supabase
        .from("mission_consultants")
        .select(`
          id,
          mission_id,
          monthly_days,
          status,
          mission:missions (
            id,
            label,
            type,
            client_id,
            client:clients (
              id, 
              name
            )
          )
        `)
        .eq('consultant_id', session.user.id);

      if (missionsError) {
        console.error('Error fetching missions:', missionsError);
        throw missionsError;
      }
      
      console.log('Fetched mission data:', missionsData);

      // Get CRAs for this month
      const { data: crasData, error: crasError } = await supabase
        .from("cra")
        .select(`
          mission_id,
          mission_consultant_id,
          days_count,
          date
        `)
        .eq('user_id', session.user.id)
        .gte('date', `${year}-${String(month).padStart(2, '0')}-01`)
        .lt('date', month === 12 
          ? `${year + 1}-01-01`  // If December, use next year January
          : `${year}-${String(month + 1).padStart(2, '0')}-01`  // Otherwise use next month
        );

      console.log('CRA data:', crasData);

      if (crasError) throw crasError;

      // Process each mission_consultant individually instead of grouping
      const processedMissions = missionsData?.map(missionConsultant => {
        // Find CRAs for this specific mission_consultant
        const craForMission = crasData?.filter(cra => 
          cra.mission_consultant_id === missionConsultant.id
        );

        // Calculate total reported days for this specific mission_consultant
        const totalDays = craForMission?.reduce((sum, cra) => 
          sum + (cra.days_count || 0), 0) || 0;

        // Find the monthly days entry for the current month
        const monthlyDaysEntry = missionConsultant.monthly_days?.find(
          (m: MonthlyDayEntry) => m.month === monthStr
        );

        // Log for debugging
        console.log('Mission mapping:', {
          missionId: (missionConsultant.mission as any).id,
          missionConsultantId: missionConsultant.id,
          missionLabel: (missionConsultant.mission as any).label,
          monthlyDaysForCurrentMonth: monthlyDaysEntry?.days || 0,
          clientName: (missionConsultant.mission as any).client?.name,
          craFound: craForMission,
          totalDaysReported: totalDays,
          status: missionConsultant.status
        });

        return {
          id: missionConsultant.id,
          mission: {
            id: (missionConsultant.mission as any).id,
            label: (missionConsultant.mission as any).label,
            type: (missionConsultant.mission as any).type,
            client: (missionConsultant.mission as any).client
          },
          monthly_days: missionConsultant.monthly_days || [],
          current_month_days: monthlyDaysEntry?.days || 0,
          reported_days: totalDays,
          status: missionConsultant.status
        } as MissionConsultant;
      }).filter(mission => {
        // Only keep missions that have days allocated for the current month
        const hasCurrentMonthDays = mission.monthly_days?.some(
          (entry: MonthlyDayEntry) => entry.month === monthStr && entry.days > 0
        );
        
        return hasCurrentMonthDays;
      });

      return processedMissions;
    }
  });

  // Update activities query too
  const {
    data: activityData = [],
    refetch: refetchActivities
  } = useQuery({
    queryKey: ["activities", year, month],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("No session");
      
      const { data, error } = await supabase
        .from("cra")
        .select(`
          id,
          mission_id,
          date,
          revenue,
          cost,
          days_count,
          days_list,
          status
        `)
        .eq('user_id', session.user.id)
        .eq('month', `${year}-${String(month).padStart(2, '0')}-01`);
      
      if (error) throw error;
      return data;
    },
  });

  const refetch = () => {
    refetchMissions();
    refetchActivities();
  };
  return { 
    userMissions: userMissions as unknown as MissionConsultant[], 
    activities: activityData, 
    refetch 
  };
}
