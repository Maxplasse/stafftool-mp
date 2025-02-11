
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const useActivitiesData = (year: number, month: number) => {
  const { data: userMissions = [] } = useQuery({
    queryKey: ["user-missions"],
    queryFn: async () => {
      const { data, error } = await supabase.from("missions").select(`
        id,
        label,
        client_id,
        type,
        clients (
          name
        )
      `);
      if (error) throw error;
      return data;
    },
  });

  const { data: activities = [] } = useQuery({
    queryKey: ["activities", year, month],
    queryFn: async () => {
      // Create date range for the month
      const startDate = new Date(year, month - 1, 1).toISOString().split('T')[0];
      const endDate = new Date(year, month, 0).toISOString().split('T')[0];
      
      const { data, error } = await supabase
        .from("activities")
        .select(`
          id,
          mission_id,
          date,
          duration
        `)
        .gte('date', startDate)
        .lte('date', endDate);
      
      if (error) throw error;
      return data;
    },
  });

  return { userMissions, activities };
};
