import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";

interface Consultant {
  id: string;
  full_name: string;
  avatar_url?: string;
  team?: string;
  role?: string;
  expertises: string[];
}

const EXPERTISES = [
  "Product Management",
  "Product Build",
  "Discovery",
  "UX Design"
];

export function ConsultantsList({ searchQuery }: { searchQuery: string }) {
  const [consultants, setConsultants] = useState<Consultant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchConsultants = async () => {
      try {
        // First get all expertises with explicit logging
        const { data: expertises, error: expertisesError } = await supabase
          .from('expertises')
          .select('*');

        // Add detailed error logging
        if (expertisesError) {
          console.error('Expertises error:', expertisesError);
          return;
        }

        if (!expertises || expertises.length === 0) {
          console.error('No expertises found in database. This might be a permissions issue.');
          // Try a simpler query to debug
          const { data: testData, error: testError } = await supabase
            .from('expertises')
            .select('count');
          console.log('Test query result:', { data: testData, error: testError });
          return;
        }

        console.log("Expertises loaded successfully:", expertises);

        // Then get profiles with their expertise_ids
        const { data: profiles, error: profilesError } = await supabase
          .from('profiles')
          .select(`
            id,
            full_name,
            team,
            avatar_url,
            expertise_ids,
            user_roles!inner (
              role
            )
          `);

        // Debug log to see exact profile data structure
        console.log("Raw profile with expertise_ids:", profiles?.[0]);

        if (profilesError) {
          console.error('Profiles error:', profilesError);
          setError(profilesError.message);
          return;
        }

        // Map profiles to consultants with their expertises
        const consultantsWithExpertises = profiles.map(profile => {
          const profileExpertises = (profile.expertise_ids || [])
            .map(expertiseId => {
              // Debug log for each expertise lookup
              console.log("Comparing:", {
                lookingFor: expertiseId,
                availableIds: expertises?.map(e => e.id),
                exactMatch: expertises?.find(e => e.id === expertiseId)
              });
              
              const foundExpertise = expertises?.find(e => e.id === expertiseId);
              return foundExpertise?.name;
            })
            .filter(Boolean);

          return {
            id: profile.id,
            full_name: profile.full_name || 'No name',
            avatar_url: profile.avatar_url,
            team: profile.team,
            role: profile.user_roles?.[0]?.role || 'consultant',
            expertises: profileExpertises
          };
        });

        setConsultants(consultantsWithExpertises);
      } catch (err) {
        console.error('Error:', err);
        setError('Failed to fetch consultants');
      } finally {
        setLoading(false);
      }
    };

    fetchConsultants();
  }, []);

  if (error) return <div>Error: {error}</div>;

  const filteredConsultants = consultants.filter(consultant =>
    consultant.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (consultant.role?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
    consultant.expertises.some(exp => 
      exp.toLowerCase().includes(searchQuery.toLowerCase())
    )
  );

  console.log("Rendering consultants with expertises:", filteredConsultants.map(c => ({
    name: c.full_name,
    expertises: c.expertises
  })));

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
      {filteredConsultants.map(consultant => (
        <Card key={consultant.id}>
          <CardContent className="pt-6">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <Avatar className="h-16 w-16">
                  <AvatarImage src={consultant.avatar_url} />
                  <AvatarFallback className="text-lg">
                    {consultant.full_name.split(' ').map(n => n[0]).join('')}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <h3 className="font-semibold">{consultant.full_name}</h3>
                  <p className="text-sm text-muted-foreground capitalize">
                    {consultant.role || 'consultant'}
                  </p>
                </div>
              </div>
              
              {consultant.team && (
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Team</p>
                  <p className="capitalize">{consultant.team}</p>
                </div>
              )}

              <div>
                <p className="text-sm font-medium text-muted-foreground mb-2">Expertises</p>
                <div className="flex flex-wrap gap-2">
                  {consultant.expertises && consultant.expertises.length > 0 ? (
                    consultant.expertises.map(expertise => (
                      <Badge 
                        key={expertise} 
                        variant="default"
                        className="bg-primary/10 text-primary hover:bg-primary/20"
                      >
                        {expertise}
                      </Badge>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">Pas encore d'expertises</p>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
} 