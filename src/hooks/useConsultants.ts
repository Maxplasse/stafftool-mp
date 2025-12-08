import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { YearlyRates } from "@/lib/rates";

export interface Consultant {
  id: string;
  full_name: string | null;
  tjm: YearlyRates | null;
  cjm: YearlyRates | null;
  user_roles: { role: string }[] | null;
}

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
      return data as Consultant[];
    }
  });
}
