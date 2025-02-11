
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
      
      const { data: roles, error: rolesError } = await supabase
        .from("user_roles")
        .select("*")
        .eq("role", "manager");
      
      console.log("User roles with manager role:", roles);
      
      if (rolesError) {
        console.error("Error fetching user roles:", rolesError);
        throw rolesError;
      }

      const { data, error } = await supabase
        .from("user_roles")
        .select(`
          user_id,
          profiles!inner (
            full_name,
            email
          )
        `)
        .eq("role", "manager");

      console.log("Final managers query result:", data);
      
      if (error) {
        console.error("Error fetching managers:", error);
        throw error;
      }
      return data;
    },
  });

  return { clients, managers };
};
