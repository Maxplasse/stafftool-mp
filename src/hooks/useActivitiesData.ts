import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface Mission {
  id: string;
  label: string;
  type: string;
  clients: { name: string }[];
  monthly_days?: number;
  reported_days?: number;
}

interface UseActivitiesDataReturn {
  userMissions: Mission[];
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

      // Get missions
      const { data: missionsData, error: missionsError } = await supabase
        .from("mission_consultants")
        .select(`
          mission:missions(
            id,
            label,
            type,
            clients (
              name
            )
          ),
          monthly_days
        `)
        .eq('consultant_id', session.user.id);

      if (missionsError) throw missionsError;

      // Get CRAs for this month
      const { data: crasData, error: crasError } = await supabase
        .from("cra")
        .select(`
          mission_id,
          days_count
        `)
        .eq('user_id', session.user.id)
        .eq('month', monthDate)
        .eq('status', 'en_cours');

      console.log('CRA data:', crasData);

      if (crasError) throw crasError;

      // Transform the data
      return missionsData
        ?.map(item => {
          const monthlyDaysEntry = item.monthly_days?.find(
            (m: { month: string; days: number }) => m.month === monthStr
          );
          
          if (!monthlyDaysEntry) return null;
          const craForMission = crasData?.find(cra => cra.mission_id === (item.mission as any).id);

          console.log('Mission mapping:', {
            missionId: (item.mission as any).id,
            missionLabel: (item.mission as any).label,
            monthlyDays: monthlyDaysEntry.days,
            craFound: craForMission
          });

          return {
            ...item.mission,
            monthly_days: monthlyDaysEntry.days,
            reported_days: craForMission?.days_count || 0
          };
        })
        .filter((mission): mission is NonNullable<typeof mission> => mission !== null);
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
    userMissions: userMissions as unknown as Mission[], 
    activities: activityData, 
    refetch 
  };
}
