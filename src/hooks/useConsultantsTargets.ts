import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface ConsultantTarget {
  id?: string;
  team_id: string;
  month: string;
  target_count: number;
}

export function useConsultantsTargets(year: number) {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['consultants-targets', year],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('consultants_targets')
        .select('*')
        .gte('month', `${year}-01-01`)
        .lte('month', `${year}-12-31`)
        .order('month', { ascending: true });

      if (error) throw error;
      return data as ConsultantTarget[];
    }
  });

  const { mutateAsync: updateTarget } = useMutation({
    mutationFn: async (target: ConsultantTarget) => {
      console.log('Updating target with data:', target);
      
      if (!target.team_id) {
        throw new Error('team_id is required');
      }

      const { data: existing, error: findError } = await supabase
        .from('consultants_targets')
        .select('id')
        .eq('team_id', target.team_id)
        .eq('month', target.month)
        .maybeSingle();

      console.log('Existing target:', existing);
      console.log('Find error:', findError);

      if (findError) throw findError;

      if (existing) {
        // Update
        const { data: updated, error: updateError } = await supabase
          .from('consultants_targets')
          .update({ 
            target_count: target.target_count 
          })
          .eq('id', existing.id)
          .select()
          .single();

        console.log('Update result:', updated);
        console.log('Update error:', updateError);

        if (updateError) throw updateError;
        return updated;
      } else {
        // Insert
        const { data: inserted, error: insertError } = await supabase
          .from('consultants_targets')
          .insert({
            team_id: target.team_id,
            month: target.month,
            target_count: target.target_count
          })
          .select()
          .single();

        console.log('Insert result:', inserted);
        console.log('Insert error:', insertError);

        if (insertError) throw insertError;
        return inserted;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['consultants-targets', year] });
      // Also invalidate the KPI data query to update the dashboard
      queryClient.invalidateQueries({ queryKey: ['kpi'] });
    },
    onError: (error) => {
      console.error('Mutation error:', error);
    }
  });

  return {
    data,
    isLoading,
    updateTarget
  };
} 