import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Absence, AbsenceBalance } from '@/lib/types/absence';

export function useAbsences(year?: number, month?: number) {
  const absencesQuery = useQuery<Absence[]>({
    queryKey: ['absences', year, month],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('No session');

      let query = supabase
        .from('absences')
        .select('*')
        .eq('user_id', session.user.id)
        .order('start_date', { ascending: false });

      // Only add date filters if year and month are provided
      if (year !== undefined && month !== undefined) {
        const startOfMonth = `${year}-${String(month).padStart(2, '0')}-01`;
        const startOfNextMonth = month === 12 
          ? `${year + 1}-01-01`
          : `${year}-${String(month + 1).padStart(2, '0')}-01`;

        query = query
          .or(`and(start_date.gte.${startOfMonth},start_date.lt.${startOfNextMonth}),and(end_date.gte.${startOfMonth},end_date.lt.${startOfNextMonth}),and(start_date.lte.${startOfMonth},end_date.gte.${startOfNextMonth})`);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    }
  });

  const balancesQuery = useQuery<AbsenceBalance[]>({
    queryKey: ['absence-balances'],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('No session');

      const { data, error } = await supabase
        .from('profiles')
        .select('rtt, holidays_current_year, holidays_previous_year')
        .eq('id', session.user.id)
        .single();

      if (error) throw error;

      return [
        {
          type: 'rtt',
          label: 'RTT',
          balance: data.rtt,
          expiry_date: '2026-01-31'
        },
        {
          type: 'holidays_current_year',
          label: 'CP 2024',
          balance: data.holidays_current_year,
          expiry_date: '2026-02-28'
        },
        {
          type: 'holidays_previous_year',
          label: 'CP 2023',
          balance: data.holidays_previous_year,
          expiry_date: '2025-02-28'
        }
      ];
    }
  });

  return {
    data: absencesQuery.data,
    balances: balancesQuery.data,
    isLoading: absencesQuery.isLoading || balancesQuery.isLoading,
    error: absencesQuery.error || balancesQuery.error
  };
} 