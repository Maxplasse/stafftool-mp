import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useConsultants() {
  return useQuery({
    queryKey: ['consultants'],
    queryFn: async () => {
      console.log('Fetching consultants...');

      const { data, error } = await supabase
        .from('profiles')
        .select(`
          id,
          full_name,
          tjm,
          cjm,
          user_roles (
            role
          )
        `)
        .eq('user_roles.role', 'consultant');

      console.log('Consultants data:', data);
      console.log('Consultants error:', error);

      if (error) throw error;
      return data;
    }
  });
} 