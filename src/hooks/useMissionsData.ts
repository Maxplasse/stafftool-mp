export function useMissionsData() {
  return useQuery({
    queryKey: ['missions'],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("No session");

      console.log('Fetching missions data...');

      const { data: missions, error } = await supabase
        .from('missions')
        .select(`
          *,
          client:clients (
            name
          ),
          mission_consultants!mission_id (
            id,
            consultant_id,
            monthly_days,
            consultant:profiles!consultant_id (
              id,
              full_name,
              email
            )
          )
        `)
        .order('created_at', { ascending: false });

      console.log('Missions query error:', error);
      console.log('Fetched missions data:', missions);

      return missions;
    }
  });
} 