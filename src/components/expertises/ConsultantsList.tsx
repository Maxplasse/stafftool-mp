import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { getTeamColor } from '@/lib/utils/teamColors';
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { getCategoryColor } from "@/lib/utils/categoryColors";

interface ConsultantExpertise {
  id: string;
  name: string;
  grade: number;
}

interface ConsultantExpertises {
  expertises: ConsultantExpertise[];
}

interface Consultant {
  id: string;
  full_name: string;
  avatar_url?: string;
  team?: string;
  role?: string;
  expertises: ConsultantExpertises;
}

interface Expertise {
  id: string;
  pole: string;
  category: string;
  subcategory: string;
}

interface ConsultantsListProps {
  searchQuery: string;
  onProfileSelect: (profile: any) => void;
}

const BADGE_COLORS = [
  'bg-blue-50 text-blue-700 border-blue-200',
  'bg-green-50 text-green-700 border-green-200',
  'bg-purple-50 text-purple-700 border-purple-200',
  'bg-orange-50 text-orange-700 border-orange-200',
  'bg-pink-50 text-pink-700 border-pink-200',
  'bg-indigo-50 text-indigo-700 border-indigo-200',
  'bg-teal-50 text-teal-700 border-teal-200',
  'bg-red-50 text-red-700 border-red-200',
];

const getRandomColor = () => {
  const randomIndex = Math.floor(Math.random() * BADGE_COLORS.length);
  return BADGE_COLORS[randomIndex];
};

export function ConsultantsList({ searchQuery, onProfileSelect }: ConsultantsListProps) {
  const [consultants, setConsultants] = useState<Consultant[]>([]);
  const [expertisesList, setExpertisesList] = useState<Expertise[]>([]);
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

        setExpertisesList(expertises);

        // Then get profiles with their expertises and roles
        const { data: profiles, error: profilesError } = await supabase
          .from('profiles')
          .select(`
            id,
            full_name,
            team,
            avatar_url,
            expertises,
            user_roles!inner (
              role
            )
          `);

        if (profilesError) {
          setError(profilesError.message);
          return;
        }

        setConsultants(profiles.map(profile => ({
          ...profile,
          role: profile.user_roles?.[0]?.role || 'consultant',
          expertises: profile.expertises || {}
        })));

      } catch (error) {
        console.error('Error:', error);
        setError('Failed to fetch consultants');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const getExpertiseDetails = (expertiseId: string) => {
    return expertisesList.find(exp => exp.id === expertiseId);
  };

  const filteredConsultants = consultants.filter(consultant => {
    const searchLower = searchQuery.toLowerCase();
    
    // First check name
    if (consultant.full_name.toLowerCase().includes(searchLower)) {
      return true;
    }

    // Then check expertises, but only if they exist and have high grades
    if (consultant.expertises?.expertises) {
      return consultant.expertises.expertises.some(exp => {
        // Only consider expertises with grade 3 or higher
        if (exp.grade < 3) return false;

        const details = getExpertiseDetails(exp.id);
        return details && (
          details.pole.toLowerCase().includes(searchLower) ||
          details.category.toLowerCase().includes(searchLower) ||
          details.subcategory.toLowerCase().includes(searchLower)
        );
      });
    }

    return false;
  });

  const getTopExpertises = (consultantExpertises: ConsultantExpertises) => {
    if (!consultantExpertises?.expertises) return [];
    
    return consultantExpertises.expertises
      .sort((a, b) => b.grade - a.grade)
      .slice(0, 3);
  };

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
                <div className="absolute inset-0 rounded-lg bg-primary/5 -z-10 transition-all duration-300 
                              translate-x-1 translate-y-1 group-hover:translate-x-2 group-hover:translate-y-2" />
                
                <Card className="transition-all duration-300 hover:border-primary/20 min-h-[305px]">
                  <CardContent className="pt-6 h-full">
                    <div className="flex flex-col justify-between h-full space-y-4">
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
                      </div>

                      <div>
                        <p className="text-sm font-medium text-muted-foreground mb-2">Expertises</p>
                        {consultant.expertises?.expertises?.length > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {getTopExpertises(consultant.expertises).map((expertise) => {
                              const details = getExpertiseDetails(expertise.id);
                              return details ? (
                                <Badge
                                  key={expertise.id}
                                  variant={expertise.grade === 5 ? "default" : "outline"}
                                  className={`flex items-center gap-1 ${expertise.grade === 5 ? 'border-primary' : getRandomColor()}`}
                                >
                                  <span>{details.subcategory}</span>
                                  <span className="ml-1 px-1 bg-white/50 rounded text-xs">
                                    {expertise.grade}
                                  </span>
                                  {expertise.grade === 5 && (
                                    <span className="ml-1 px-1.5 py-0.5 bg-primary text-primary-foreground rounded text-xs font-medium">
                                      Super Expert
                                    </span>
                                  )}
                                </Badge>
                              ) : null;
                            })}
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