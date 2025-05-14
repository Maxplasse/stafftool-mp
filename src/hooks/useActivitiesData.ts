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

      // Group missions by mission_id to handle duplicates (signed & pipeline)
      const missionGroups: Record<string, any[]> = {};
      missionsData?.forEach(item => {
        const missionId = (item.mission as any).id;
        if (!missionGroups[missionId]) {
          missionGroups[missionId] = [];
        }
        missionGroups[missionId].push(item);
      });

      // Process groups to prioritize signed/completed over pipeline
      const processedMissions = Object.values(missionGroups).map(missions => {
        // Sort by status priority: completed > signed > pipeline
        const sortedMissions = [...missions].sort((a, b) => {
          const statusPriority = { 'completed': 3, 'signed': 2, 'pipeline': 1 };
          return (statusPriority[b.status as keyof typeof statusPriority] || 0) - 
                 (statusPriority[a.status as keyof typeof statusPriority] || 0);
        });

        // Take the highest priority mission (the first after sorting)
        const primaryMission = sortedMissions[0];
        
        // Find CRAs across all mission_consultants for this mission
        const allMissionConsultantIds = sortedMissions.map(m => m.id);
        const craForMission = crasData?.filter(cra => 
          allMissionConsultantIds.includes(cra.mission_consultant_id)
        );

        // Calculate total reported days
        const totalDays = craForMission?.reduce((sum, cra) => 
          sum + (cra.days_count || 0), 0) || 0;

        const monthlyDaysEntry = primaryMission.monthly_days?.find(
          (m: { month: string; days: number }) => m.month === monthStr
        );

        console.log('Mission mapping:', {
          missionId: (primaryMission.mission as any).id,
          allMissionConsultantIds,
          missionConsultantId: primaryMission.id,
          missionLabel: (primaryMission.mission as any).label,
          monthlyDays: monthlyDaysEntry?.days || 0,
          clientName: (primaryMission.mission as any).client?.name,
          craFound: craForMission,
          totalDaysReported: totalDays,
          status: primaryMission.status
        });

        return {
          id: primaryMission.id,  // mission_consultant id
          mission: {
            id: (primaryMission.mission as any).id,
            label: (primaryMission.mission as any).label,
            type: (primaryMission.mission as any).type,
            client: (primaryMission.mission as any).client
          },
          monthly_days: monthlyDaysEntry?.days || 0,
          reported_days: totalDays,
          status: primaryMission.status
        } as MissionConsultant;
      }).filter(mission => {
        // Filter out missions with no monthly days or if a pipeline with no days
        if (!mission.monthly_days) return false;
        if (mission.status === 'pipeline' && mission.monthly_days <= 0) return false;
        return true;
      });

      // Final filter to remove pipeline missions if we have signed missions for same timeframe
      return processedMissions.filter((mission) => 
        mission.status !== 'pipeline' || !processedMissions.some(m => 
          m.mission.id === mission.mission.id && m.status !== 'pipeline'
        )
      );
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
