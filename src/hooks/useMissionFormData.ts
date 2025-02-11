
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const useMissionFormData = () => {
  const { data: clients = [] } = useQuery({
    queryKey: ["clients"],
    queryFn: async () => {
      const { data, error } = await supabase.from("clients").select("*");
      if (error) throw error;
      return data;
    },
  });

  const { data: managers = [] } = useQuery({
    queryKey: ["managers"],
    queryFn: async () => {
      console.log("Fetching managers...");
      
      const { data, error } = await supabase
        .from("user_roles")
        .select(`
          id,
          user_id,
          profiles!user_roles_user_id_fkey (
            id,
            email,
            full_name
          )
        `)
        .eq("role", "manager");

      console.log("Raw managers data:", data);
      
      if (error) {
        console.error("Error fetching managers:", error);
        throw error;
      }
      return data;
    },
  });

  return { clients, managers };
};
