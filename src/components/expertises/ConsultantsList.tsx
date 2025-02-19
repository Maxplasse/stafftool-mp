import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { getTeamColor } from '@/lib/utils/teamColors';
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { getCategoryColor } from "@/lib/utils/categoryColors";

interface Consultant {
  id: string;
  full_name: string;
  avatar_url?: string;
  team?: string;
  role?: string;
  expertises: string[];
  expertise_ids: string[];
}

interface Expertise {
  id: string;
  name: string;
  category: string;
}

interface ConsultantsListProps {
  searchQuery: string;
  onProfileSelect: (profile: any) => void;
}

export function ConsultantsList({ searchQuery, onProfileSelect }: ConsultantsListProps) {
  const [consultants, setConsultants] = useState<Consultant[]>([]);
  const [expertises, setExpertises] = useState<Expertise[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        
        // First get all expertises
        const { data: expertises, error: expertisesError } = await supabase
          .from('expertises')
          .select('*');

        if (expertisesError) {
          console.error('Expertises error:', expertisesError);
          return;
        }

        // Then get profiles with their expertise_ids and roles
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

        if (profilesError) {
          setError(profilesError.message);
          return;
        }

        // Map profiles to include expertises
        const consultantsWithExpertises = profiles.map(profile => ({
          id: profile.id,
          full_name: profile.full_name || 'No name',
          avatar_url: profile.avatar_url,
          team: profile.team,
          role: profile.user_roles?.[0]?.role || 'consultant',
          expertise_ids: profile.expertise_ids || [],
          expertises: (profile.expertise_ids || [])
            .map(expertiseId => expertises?.find(e => e.id === expertiseId)?.name)
            .filter(Boolean)
        }));

        setConsultants(consultantsWithExpertises);
        setExpertises(expertises);
      } catch (error) {
        console.error('Error:', error);
        setError('Failed to fetch consultants');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const getConsultantExpertises = (expertiseIds: string[] = []) => {
    return expertises.filter(exp => expertiseIds.includes(exp.id));
  };

  const filteredConsultants = consultants.filter(consultant => {
    const consultantExpertises = getConsultantExpertises(consultant.expertise_ids);
    
    return (
      consultant.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      consultantExpertises.some(exp => 
        exp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        exp.category.toLowerCase().includes(searchQuery.toLowerCase())
      )
    );
  });

  console.log('Filtering with query:', searchQuery);
  console.log('Filtered consultants:', filteredConsultants);

  if (error) return <div>Error: {error}</div>;

  return (
    <div className="space-y-6">
      {loading ? (
        <div>Chargement...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mx-6">
          {filteredConsultants.map((consultant) => (
            <div
              key={consultant.id}
              onClick={() => onProfileSelect(consultant)}
              className="group cursor-pointer transition-all duration-300 hover:-translate-y-1 hover:translate-x-1"
            >
              <div className="relative">
                {/* Shadow element that appears on hover */}
                <div className="absolute inset-0 rounded-lg bg-primary/5 -z-10 transition-all duration-300 
                              translate-x-1 translate-y-1 group-hover:translate-x-2 group-hover:translate-y-2" />
                
                <Card className="transition-all duration-300 hover:border-primary/20">
                  <CardContent className="pt-6">
                    <div className="space-y-4">
                      <div className="flex items-center gap-4">
                        <Avatar className="h-16 w-16">
                          <AvatarImage 
                            src={consultant.avatar_url || undefined}
                            alt={consultant.full_name} 
                          />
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
                        {consultant.expertise_ids?.length > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {getConsultantExpertises(consultant.expertise_ids).map((expertise) => (
                              <Badge
                                key={expertise.id}
                                variant="outline"
                                className={`${getCategoryColor(expertise.category)} border`}
                              >
                                {expertise.name}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-muted-foreground italic">
                            Pas encore d'expertise
                          </p>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          ))}
          
          {filteredConsultants.length === 0 && (
            <div className="col-span-full text-center text-sm text-muted-foreground py-4">
              Aucun consultant trouvé
            </div>
          )}
        </div>
      )}
    </div>
  );
} 