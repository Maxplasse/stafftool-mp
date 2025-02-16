import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useAbsencesForApproval() {
  return useQuery({
    queryKey: ['absences-for-approval'],
    queryFn: async () => {
      console.log('Fetching absences for approval...');
      
      // First, let's check the structure of the profiles table
      const { data: profilesData, error: profilesError } = await supabase
        .from('profiles')
        .select('*')
        .limit(1);
      
      console.log('Sample profile data:', profilesData);
      
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('No user found');

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('managed')
        .eq('id', user.id)
        .single();

      if (profileError) throw profileError;
      if (!profile?.managed?.length) {
        console.log('No managed profiles found');
        return [];
      }

      const managedIds = Array.isArray(profile.managed) ? profile.managed : [profile.managed];
      
      // Let's try a simpler join first
      const { data, error } = await supabase
        .from('absences')
        .select('*, profiles(*)')
        .in('user_id', managedIds)
        .order('created_at', { ascending: false });

      console.log('Absences data:', data);
      console.log('Absences error:', error);

      if (error) throw error;
      return data || [];
    }
  });
} 