import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface MissionConsultant {
  id: string;  // mission_consultant id
  mission: {   // mission data
    id: string;
    label: string;
    type: string;
    client: { name: string }; // Updated to match the actual structure
  };
  monthly_days?: number;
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
        .eq('consultant_id', session.user.id)
        .neq('status', 'pipeline');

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

      // Transform the data
      return missionsData
        ?.map(item => {
          const monthlyDaysEntry = item.monthly_days?.find(
            (m: { month: string; days: number }) => m.month === monthStr
          );
          
          // Skip if no monthly days entry or days is 0
          if (!monthlyDaysEntry || monthlyDaysEntry.days === 0) return null;

          // Find CRAs for this mission_consultant_id in the selected month
          const craForMission = crasData?.filter(cra => 
            cra.mission_consultant_id === item.id
          );

          // Sum up all days_count for this mission_consultant in the month
          const totalDays = craForMission?.reduce((sum, cra) => sum + (cra.days_count || 0), 0) || 0;

          console.log('Mission mapping:', {
            missionId: (item.mission as any).id,
            missionConsultantId: item.id,
            missionLabel: (item.mission as any).label,
            monthlyDays: monthlyDaysEntry.days,
            clientName: (item.mission as any).client?.name,
            craFound: craForMission,
            totalDaysReported: totalDays
          });

          return {
            id: item.id,  // mission_consultant id
            mission: {
              id: (item.mission as any).id,
              label: (item.mission as any).label,
              type: (item.mission as any).type,
              client: (item.mission as any).client
            },
            monthly_days: monthlyDaysEntry.days,
            reported_days: totalDays,
            status: item.status
          } as MissionConsultant;
        })
        .filter((mission): mission is MissionConsultant => mission !== null);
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
