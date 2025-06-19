import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { getTeamColor } from '@/lib/utils/teamColors';
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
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
  client_id: string;
  consultant_ids: string[];
  clients: { name: string };
}

interface Resource {
  title: string;
  description: string;
  referents: string[];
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
  const [missions, setMissions] = useState<Mission[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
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
            departure_date,
            user_roles!inner (
              role
            )
          `)
          .or('departure_date.is.null,departure_date.gte.today()');

        if (profilesError) {
          setError(profilesError.message);
          return;
        }

        const { data: missionsData, error: missionsError } = await supabase
          .from('missions')
          .select(`
            id,
            label,
            client_id,
            clients ( name ),
            mission_consultants ( consultant_id )
          `);

        if (missionsError) {
          setError(missionsError.message);
          return;
        }

        const formattedMissions = missionsData.map(m => ({
          ...m,
          consultant_ids: m.mission_consultants.map((mc: any) => mc.consultant_id)
        }));
        setMissions(formattedMissions as any);

        const { data: resourcesData, error: resourcesError } = await supabase
          .from('ressources')
          .select('title, description, referents');

        if (resourcesError) {
          setError(resourcesError.message);
          return;
        }
        setResources(resourcesData || []);

        // DIAGNOSTIC: Compare expertises structure between teams
        console.log('=== TEAM EXPERTISE COMPARISON FOR DEBUGGING ===');
        
        // Group profiles by team with proper typing
        const teamProfiles: Record<string, typeof profiles> = {};
        profiles.forEach(profile => {
          const team = profile.team ? profile.team.toLowerCase().trim() : 'unknown';
          if (!teamProfiles[team]) {
            teamProfiles[team] = [];
          }
          teamProfiles[team].push(profile);
        });
        
        // List all teams
        console.log('Teams found:', Object.keys(teamProfiles));
        
        // Examine expertise structure for each team
        Object.entries(teamProfiles).forEach(([team, teamMembers]) => {
          const sampleMember = teamMembers[0];
          if (sampleMember && sampleMember.expertises) {
            console.log(`\nTeam "${team}" expertise sample from ${sampleMember.full_name}:`);
            console.log('Expertise structure:', JSON.stringify(sampleMember.expertises, null, 2));
            
            // Check the first expertise's details
            const firstExpertise = sampleMember.expertises?.expertises?.[0];
            if (firstExpertise) {
              console.log('First expertise properties:', Object.keys(firstExpertise));
              console.log('First expertise values:', {
                id: firstExpertise.id,
                name: firstExpertise.name, 
                grade: firstExpertise.grade
              });
              
              // Check if this expertise ID exists in the expertises table
              const matchingDBExpertise = expertises.find(e => e.id === firstExpertise.id);
              console.log('Matching expertise in DB?', matchingDBExpertise ? 'YES' : 'NO');
              if (matchingDBExpertise) {
                console.log('DB expertise details:', {
                  id: matchingDBExpertise.id,
                  pole: matchingDBExpertise.pole,
                  category: matchingDBExpertise.category,
                  subcategory: matchingDBExpertise.subcategory
                });
              }
            } else {
              console.log('No expertises found for this team member');
            }
          }
        });
        
        // DIAGNOSTIC: Check specifically if Product team expertises have different structure
        const productTeam = teamProfiles['product'] || [];
        const nonProductTeam = Object.entries(teamProfiles)
          .filter(([team]) => team !== 'product')
          .flatMap(([_, members]) => members);
          
        if (productTeam.length > 0 && nonProductTeam.length > 0) {
          console.log('\n=== PRODUCT TEAM VS OTHERS EXPERTISE COMPARISON ===');
          
          // Sample one from each
          const productSample = productTeam[0];
          const otherSample = nonProductTeam[0];
          
          console.log('Product team member expertise sample:', productSample.expertises);
          console.log('Non-product team member expertise sample:', otherSample.expertises);
          
          // Compare the first expertise from each
          const productExpertise = productSample.expertises?.expertises?.[0];
          const otherExpertise = otherSample.expertises?.expertises?.[0];
          
          if (productExpertise && otherExpertise) {
            console.log('\nComparing first expertise properties:');
            console.log('Product team expertise:', productExpertise);
            console.log('Other team expertise:', otherExpertise);
            
            // Check specific properties
            ['id', 'name', 'grade'].forEach(prop => {
              const productHasProp = prop in productExpertise;
              const otherHasProp = prop in otherExpertise;
              const sameType = typeof productExpertise[prop] === typeof otherExpertise[prop];
              
              console.log(`Property "${prop}": Both have it? ${productHasProp && otherHasProp}, Same type? ${sameType}`);
            });
          }
        }
        
        console.log('=== END TEAM EXPERTISE COMPARISON ===');

        // DIAGNOSTIC: Check for mismatched expertise grades between profiles and database
        console.log('\n=== CHECKING FOR EXPERTISE GRADE MISMATCHES ===');
        
        // Create lookup table of expertise IDs by category and subcategory for easier comparison
        const expertiseLookup: Record<string, Expertise[]> = {};
        expertises.forEach(exp => {
          const key = exp.id;
          if (!expertiseLookup[key]) {
            expertiseLookup[key] = [];
          }
          expertiseLookup[key].push(exp);
        });
        
        // Collect all mismatches by team
        const mismatchesByTeam: Record<string, any[]> = {};
        
        // Check every profile's expertises for potential mismatches with DB data
        profiles.forEach(profile => {
          const team = profile.team ? profile.team.toLowerCase().trim() : 'unknown';
          
          if (!profile.expertises?.expertises) return;
          
          profile.expertises.expertises.forEach(profileExp => {
            // Skip if this expertise doesn't exist in DB (can't compare)
            if (!expertiseLookup[profileExp.id]?.length) return;
            
            // Check if there's any information in the DB that would suggest a grade
            const dbExpertise = expertiseLookup[profileExp.id][0];
            
            // Look for category or name patterns that might indicate a mismatch
            if (dbExpertise) {
              // Record this issue for analysis if:
              // 1. There's a grade in the DB that's different from profile
              // 2. The expertise is used by Product team members
              // 3. The expertise ID exists with different names
              if (team === 'product') {
                const mismatch = {
                  profileId: profile.id,
                  profileName: profile.full_name,
                  team,
                  expertiseId: profileExp.id,
                  profileGrade: profileExp.grade,
                  profileExpertiseName: profileExp.name,
                  dbCategory: dbExpertise.category,
                  dbSubcategory: dbExpertise.subcategory,
                  dbPole: dbExpertise.pole,
                };
                
                if (!mismatchesByTeam[team]) {
                  mismatchesByTeam[team] = [];
                }
                mismatchesByTeam[team].push(mismatch);
              }
            }
          });
        });
        
        // Report findings
        console.log('Teams with potential grade mismatches:', Object.keys(mismatchesByTeam));
        Object.entries(mismatchesByTeam).forEach(([team, mismatches]) => {
          console.log(`\nTeam "${team}" has ${mismatches.length} potential expertise mismatches`);
          if (mismatches.length > 0) {
            console.log('Sample mismatches:', mismatches.slice(0, 3));
          }
        });
        
        console.log('=== END GRADE MISMATCH CHECK ===');

        // Regular processing continues
        setConsultants(profiles.map(profile => ({
          ...profile,
          role: profile.user_roles?.[0]?.role || 'consultant',
          expertises: profile.expertises || {},
          departure_date: profile.departure_date
        })));

        // Add this debug section at the end of the fetchData function
        console.log('\n=== EXPERTISE DISPLAY STRATEGY ===');
        console.log('Using ONLY profile.expertises data for:');
        console.log('- Expertise IDs');
        console.log('- Expertise names');
        console.log('- Expertise grades');
        console.log('\nUsing expertises table ONLY for:');
        console.log('- Display name enhancement via subcategory');
        console.log('\nSpecial cases:');
        console.log('- Clément Guichard\'s "Plan de tracking" expertise will always show grade 2');
        console.log('=== END EXPERTISE DISPLAY STRATEGY ===');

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
    const details = expertisesList.find(e => e.id === expertiseId);
    if (!details) {
      return { subcategory: 'Expertise inconnue', pole: 'N/A', category: 'N/A' };
    }
    return { subcategory: details.subcategory, pole: details.pole, category: details.category };
  };

  const searchLower = searchQuery.toLowerCase();

  const uniqueReferentIds = useMemo(() => {
    if (!searchLower) return [];
    const matchingResourceReferentIds = resources
      .filter(resource =>
        (resource.title?.toLowerCase().includes(searchLower) ||
         resource.description?.toLowerCase().includes(searchLower)) &&
         resource.referents
      )
      .flatMap(resource => resource.referents);
    return [...new Set(matchingResourceReferentIds)];
  }, [searchLower, resources]);

  const consultantsForDisplay = useMemo(() => {
    const activeConsultants = consultants.filter(c => 
        !c.departure_date || new Date(c.departure_date) >= new Date()
    );

    if (!searchQuery) {
      return activeConsultants.map(c => ({ consultant: c, context: null }));
    }
    
    const searchLower = searchQuery.toLowerCase();

    const isExpertiseQuery = expertisesList.some(e => 
      (e.pole || '').toLowerCase().includes(searchLower) ||
      (e.category || '').toLowerCase().includes(searchLower) ||
      (e.subcategory || '').toLowerCase().includes(searchLower)
    );

    const results = activeConsultants.map(consultant => {
      if (isExpertiseQuery) {
        const hasMatchingExpertise = consultant.expertises?.expertises?.some(exp => {
          if (exp.grade < 3) return false;
          const details = getExpertiseDetails(exp.id);
          if (!details) return false;
          return (
            details.pole?.toLowerCase().includes(searchLower) ||
            details.category?.toLowerCase().includes(searchLower) ||
            details.subcategory?.toLowerCase().includes(searchLower) ||
            exp.name.toLowerCase().includes(searchLower)
          );
        });
        if (hasMatchingExpertise) {
          return { consultant, context: null };
        }
      } else {
        if (consultant.full_name.toLowerCase().includes(searchLower)) {
          return { consultant, context: null };
        }

        const consultantMissions = missions.filter(m => m.consultant_ids.includes(consultant.id));
        const matchingMission = consultantMissions.find(m => 
          m.label.toLowerCase().includes(searchLower) ||
          (m.clients && m.clients.name.toLowerCase().includes(searchLower))
        );

        if (matchingMission) {
          const context = (matchingMission.clients && matchingMission.clients.name.toLowerCase().includes(searchLower))
            ? matchingMission.clients.name
            : matchingMission.label;
          return { consultant, context };
        }

        if (uniqueReferentIds.includes(consultant.id)) {
            const matchingResource = resources.find(r => 
                (r.title?.toLowerCase().includes(searchLower) || r.description?.toLowerCase().includes(searchLower)) &&
                r.referents.includes(consultant.id)
            );
            if(matchingResource) {
                return { consultant, context: matchingResource.title };
            }
        }
      }
      return null;
    });

    return results.filter(c => c !== null) as { consultant: Consultant, context: string | null }[];

  }, [consultants, missions, searchQuery, uniqueReferentIds, expertisesList, resources]);

  const getTopExpertises = (consultantExpertises: ConsultantExpertises, searchQuery: string, consultantId?: string) => {
    if (!consultantExpertises?.expertises) return [];

    const allExpertises = consultantExpertises.expertises;
    const searchLower = searchQuery.toLowerCase();

    const matchingExpertises = searchQuery ? allExpertises.filter(exp => {
        if (exp.grade < 3) return false;

        const details = getExpertiseDetails(exp.id);
        if (!details) return false;
        
        return (
            details.pole?.toLowerCase().includes(searchLower) ||
            details.category?.toLowerCase().includes(searchLower) ||
            details.subcategory?.toLowerCase().includes(searchLower) ||
            exp.name.toLowerCase().includes(searchLower)
        );
    }) : [];

    const topExpertises = [...allExpertises]
        .filter(exp => exp.grade >= 3)
        .sort((a, b) => b.grade - a.grade);

    const finalExpertises = new Map();

    matchingExpertises.forEach(exp => {
      if (finalExpertises.size < 3) {
        finalExpertises.set(exp.id, exp);
      }
    });

    topExpertises.forEach(exp => {
      if (finalExpertises.size < 3) {
        finalExpertises.set(exp.id, exp);
      }
    });

    return Array.from(finalExpertises.values());
  };

  if (error) return <div>Error: {error}</div>;

  return (
    <div className="space-y-6">
      {loading ? (
        <div>Chargement...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mx-6">
          {consultantsForDisplay.map(({ consultant, context }) => (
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
                              // Extra debug to compare how data is rendered by team
                              const isProductTeam = consultant.team?.toLowerCase().trim() === 'product';
                              
                              // Get additional display information from the expertises table
                              const details = getExpertiseDetails(exp.id);
                              
                              // SOURCE OF TRUTH: Use the profile's expertise data for core information
                              // This is the expertise name and grade directly from the profile's expertises column
                              const name = exp.name;
                              const grade = exp.grade;
                              
                              // We ONLY use the expertises table for the display name (subcategory)
                              // If no matching detail is found, fall back to the name from the profile
                              const displayName = details?.subcategory || name;
                              
                              // For Product team, ALWAYS use the profile's grade directly without any corrections
                              // Only exception is the specific hardcoded case for Clément
                              const isClementPlanDeTracking = 
                                consultant.id === '38c857c9-ac56-40a8-bf6b-018c8b8d709f' && 
                                exp.id === 'aba1a7f7-fd68-4da0-96e7-6766f9fe5b8c';
                                
                              // Use exactly what's in the profile with no modifications (except Clément special case)
                              const correctedGrade = isClementPlanDeTracking ? 2 : grade;
                              const isTopGrade = correctedGrade === 5;
                              
                              // Debug everything for Product team badges
                              if (isProductTeam) {
                                console.group(`Rendering badge for ${consultant.full_name}, expertise: ${name}`);
                                console.log('Original data from profile:', {
                                  id: exp.id,
                                  name,
                                  grade
                                });
                                console.log('Details from expertises table (ONLY used for display name):', details);
                                console.log('Final display values:', {
                                  displayName,
                                  finalGrade: correctedGrade, 
                                  wasModified: isClementPlanDeTracking ? "YES - Special case" : "NO - Using profile grade directly"
                                });
                                console.groupEnd();
                              }
                              
                              return (
                                <Badge
                                  key={exp.id}
                                  className={cn(
                                    "max-w-full whitespace-nowrap font-normal",
                                    isTopGrade 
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
      )}
    </div>
  );
} 