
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
      console.log("🔍 Starting managers fetch...");
      
      // First, check user_roles table
      const { data: rolesData, error: rolesError } = await supabase
        .from("user_roles")
        .select("*")
        .eq("role", "manager");
      
      console.log("📊 User roles data:", rolesData);
      if (rolesError) console.error("❌ Error fetching roles:", rolesError);

      // Then, get the full query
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

      console.log("📊 Full query data:", data);
      
      if (error) {
        console.error("❌ Error in main query:", error);
        throw error;
      }
      return data;
    },
  });

  return { clients, managers };
};
