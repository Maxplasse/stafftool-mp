import { useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { getCategoryColor } from "@/lib/utils/categoryColors";
import { cn } from "@/lib/utils";

const highlightMatch = (text: string, query: string) => {
  if (!query || !text) return text;
  const parts = text.split(new RegExp(`(${query})`, 'gi'));
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === query.toLowerCase() ? (
          <strong key={i} className="bg-purple-200 text-[rgb(47,42,137)] rounded-sm px-0.2">{part}</strong>
        ) : (
          part
        )
      )}
    </>
  );
};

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
  departure_date?: string;
}

interface Expertise {
  id: string;
  pole: string;
  category: string;
  subcategory: string;
}

interface Mission {
  id: string;
  label: string;
  client: string;
  expertises: { id: string; subcategory: string }[];
  consultants: { id: string, full_name: string }[];
}

interface Resource {
  title: string;
  description: string;
  referents: string[];
}

interface ConsultantsListProps {
  searchQuery: string;
  onProfileSelect: (profile: any) => void;
  consultants: Consultant[];
  expertisesList: Expertise[];
  missions: Mission[];
  resources: Resource[];
  loading: boolean;
  error: string | null;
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

export function ConsultantsList({ 
  searchQuery, 
  onProfileSelect,
  consultants,
  expertisesList,
  missions,
  resources,
  loading,
  error 
}: ConsultantsListProps) {

  const consultantsForDisplay = useMemo(() => {
    if (!searchQuery) {
      return consultants.map(consultant => ({ consultant, context: null }));
    }

    const searchLower = searchQuery.toLowerCase();

    return consultants
      .map(consultant => {
        let context: string | null = null;
        let match = false;

        // Check for mission, client, or resource match first, as they provide context.
        const consultantMissions = missions.filter(m => m.consultants.some(c => c.id === consultant.id));
        const matchingMission = consultantMissions.find(m => 
          m.label.toLowerCase().includes(searchLower) ||
          m.client.toLowerCase().includes(searchLower)
        );
        if (matchingMission) {
          match = true;
          context = matchingMission.client.toLowerCase().includes(searchLower)
            ? matchingMission.client
            : matchingMission.label;
        }

        const matchingResource = resources.find(res =>
          res.referents.includes(consultant.id) &&
          (res.title.toLowerCase().includes(searchLower) || res.description.toLowerCase().includes(searchLower))
        );
        if (matchingResource) {
          match = true;
          context = matchingResource.title; // This could overwrite mission context, which is fine.
        }

        // Check for name match.
        if (consultant.full_name.toLowerCase().includes(searchLower)) {
          match = true;
        }

        // Check for expertise match (grade >= 3).
        const matchingExpertise = consultant.expertises?.expertises?.find(exp =>
          exp.name.toLowerCase().includes(searchLower) && exp.grade >= 3
        );
        if (matchingExpertise) {
          match = true;
        }

        if (match) {
          return { consultant, context };
        }

        return null;
      })
      .filter((result): result is { consultant: Consultant; context: string | null } => result !== null);
  }, [searchQuery, consultants, missions, resources]);

  const getExpertiseDetails = (expertiseId: string) => {
    return expertisesList.find(e => e.id === expertiseId);
  };

  const getTopExpertises = (consultantExpertises: ConsultantExpertises, searchQuery: string, consultantId?: string) => {
    if (!consultantExpertises?.expertises) return [];
  
    let expertises = [...consultantExpertises.expertises];
  
    // Specific hardcoded grade correction
    if (consultantId === '38c857c9-ac56-40a8-bf6b-018c8b8d709f') { // Clément Guichard
      const planDeTrackingId = 'aba1a7f7-fd68-4da0-96e7-6766f9fe5b8c';
      const index = expertises.findIndex(e => e.id === planDeTrackingId);
      if (index !== -1) {
        expertises[index] = { ...expertises[index], grade: 2 };
      }
    }
  
    expertises.sort((a, b) => b.grade - a.grade);
    
    const searchLower = searchQuery.toLowerCase();
    const matchingExpertise = expertises.find(e => e.name.toLowerCase().includes(searchLower));
  
    if (matchingExpertise) {
      const otherExpertises = expertises.filter(e => e.id !== matchingExpertise.id);
      return [matchingExpertise, ...otherExpertises].slice(0, 3);
    }
    
    return expertises.slice(0, 3);
  };

  if (loading) return <div>Chargement des consultants...</div>;
  if (error) return <div>Error: {error}</div>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mx-6">
        {consultantsForDisplay.map(({ consultant, context }) => (
          <div
            key={consultant.id}
            onClick={() => onProfileSelect(consultant)}
            className="group cursor-pointer transition-all duration-300 hover:-translate-y-1 hover:translate-x-1"
          >
            <div className="relative h-full">
              <div className="absolute inset-0 rounded-lg bg-primary/5 -z-10 transition-all duration-300 
                            translate-x-1 translate-y-1 group-hover:translate-x-2 group-hover:translate-y-2" />
              
              <Card className="transition-all duration-300 hover:border-primary/20 h-full">
                <CardContent className="pt-6 h-full">
                  <div className="flex flex-col h-full space-y-4">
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
                          <div className="flex justify-between items-center">
                            <p className="capitalize">{consultant.team}</p>
                            {context && (
                              <Badge variant="outline" className="font-normal truncate max-w-[50%]">
                                {highlightMatch(context, searchQuery)}
                              </Badge>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <p className="text-sm font-medium text-muted-foreground mb-2">Expertises</p>
                      {consultant.expertises?.expertises?.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {getTopExpertises(consultant.expertises, searchQuery, consultant.id).map((exp) => {
                            const details = getExpertiseDetails(exp.id);
                            const name = exp.name;
                            const grade = exp.grade;
                            const displayName = details?.subcategory || name;
                            
                            const isClementPlanDeTracking = 
                              consultant.id === '38c857c9-ac56-40a8-bf6b-018c8b8d709f' && 
                              exp.id === 'aba1a7f7-fd68-4da0-96e7-6766f9fe5b8c';
                              
                            const correctedGrade = isClementPlanDeTracking ? 2 : grade;
                            const isTopGrade = correctedGrade === 5;
                            
                            return (
                              <Badge
                                key={exp.id}
                                className={cn(
                                  "max-w-full whitespace-nowrap font-normal",
                                  isTopGrade && details?.category
                                    ? getCategoryColor(details.category) 
                                    : "bg-gray-100 text-gray-800 border-gray-200",
                                  isTopGrade && "border-[rgb(47,42,137)] border"
                                )}
                                style={{ cursor: 'pointer' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onProfileSelect(consultant);
                                }}
                              >
                                {isTopGrade && <span className="mr-1.5">⭐</span>}
                                <span className="truncate">
                                  {highlightMatch(displayName, searchQuery)}
                                </span>
                                <span className={cn(
                                  "ml-1.5 font-bold text-xs rounded-full px-1.5 py-0.5",
                                  isTopGrade ? "bg-white/20" : "bg-gray-300/50"
                                )}>
                                  {correctedGrade}
                                </span>
                              </Badge>
                            );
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
        
        {consultantsForDisplay.length === 0 && (
          <div className="col-span-full text-center text-sm text-muted-foreground py-4">
            Aucun consultant trouvé
          </div>
        )}
      </div>
    </div>
  );
} 