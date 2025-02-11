
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const useActivitiesData = (year: number, month: number) => {
  const {
    data: userMissions = [],
    refetch: refetchMissions
  } = useQuery({
    queryKey: ["user-missions", year, month],
    queryFn: async () => {
      console.log("Fetching user missions...");
      
      // First, get the user's session
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("No session");

      // Fetch missions through mission_consultants
      const { data, error } = await supabase
        .from("mission_consultants")
        .select(`
          mission:missions(
            id,
            label,
            type,
            clients (
              name
            )
          )
        `)
        .eq('consultant_id', session.user.id);

      console.log("User missions:", data);
      if (error) throw error;
      
      // Transform the data to match the expected format
      return data?.map(item => item.mission) || [];
    },
  });

  const {
    data: activities = [],
    refetch: refetchActivities
  } = useQuery({
    queryKey: ["activities", year, month],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("No session");
      
      // Create date range for the month
      const startDate = new Date(year, month - 1, 1).toISOString().split('T')[0];
      const endDate = new Date(year, month, 0).toISOString().split('T')[0];
      
      const { data, error } = await supabase
        .from("cra")
        .select(`
          id,
          mission_id,
          date,
          duration
        `)
        .eq('user_id', session.user.id)
        .gte('date', startDate)
        .lte('date', endDate);
      
      if (error) throw error;
      return data;
    },
  });

  const refetch = () => {
    refetchMissions();
    refetchActivities();
  };

  return { userMissions, activities, refetch };
};
