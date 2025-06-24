import { Layout } from "@/components/layout/Layout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { 
  MissionsList, 
  ConsultantsList, 
  ProfileShow, 
  MissionShow 
} from "@/components/expertises";
import { useEffect, useMemo, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

// Define interfaces for the data
interface Expertise {
  id: string;
  pole: string;
  category: string;
  subcategory: string;
}

interface Consultant {
  id: string;
  full_name: string;
  avatar_url?: string;
  team?: string;
  role?: string;
  expertises: { expertises: { id: string; name: string; grade: number }[] };
  departure_date?: string;
}

interface Mission {
  id: string;
  label: string;
  client: string; // Simplified client name
  client_sector?: string;
  created_at: string;
  expertises: { id: string; subcategory: string }[];
  consultants: { id: string, full_name: string }[];
}

interface Resource {
  title: string;
  description: string;
  referents: string[];
}

interface Suggestion {
  type: string;
  value: string;
}

const SearchSuggestions = ({ suggestions, onSelect, onHover }: { suggestions: Suggestion[], onSelect: (value: string) => void, onHover: (index: number) => void }) => {
  if (suggestions.length === 0) {
    return null;
  }

  const groupedSuggestions = suggestions.reduce((acc, suggestion) => {
    (acc[suggestion.type] = acc[suggestion.type] || []).push(suggestion);
    return acc;
  }, {} as Record<string, Suggestion[]>);

  return (
    <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-200 rounded-md shadow-lg z-10">
      <div className="p-4">
        <h3 className="text-sm font-semibold text-gray-500 mb-2">Suggestions de recherche</h3>
        {Object.entries(groupedSuggestions).map(([type, values]) => (
          <div key={type} className="mb-4">
            <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">{type}</h4>
            <ul>
              {values.map((suggestion, index) => (
                <li
                  key={`${suggestion.value}-${index}`}
                  className="p-2 hover:bg-gray-100 cursor-pointer rounded-md text-sm"
                  onClick={() => onSelect(suggestion.value)}
                  onMouseEnter={() => onHover(index)}
                >
                  {suggestion.value}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
};

export default function Expertises() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProfile, setSelectedProfile] = useState<any>(null);
  const [selectedMission, setSelectedMission] = useState<any>(null);

  // Add state for all data
  const [consultants, setConsultants] = useState<Consultant[]>([]);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [expertisesList, setExpertisesList] = useState<Expertise[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [currentUserTeam, setCurrentUserTeam] = useState<string | null>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const handleMissionSelect = (mission: { id: string }) => {
    const fullMission = missions.find(m => m.id === mission.id);
    setSelectedMission(fullMission || mission);
    setSelectedProfile(null);
  };

  const handleConsultantSelect = (consultant: { id: string }) => {
    const fullProfile = consultants.find(c => c.id === consultant.id);
    setSelectedProfile(fullProfile);
    setSelectedMission(null);
  };

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        // Fetch user team, but don't block if it fails
        try {
          const { data: { user } } = await supabase.auth.getUser();
          if (user) {
            const { data: profile } = await supabase
              .from('profiles')
              .select('team')
              .eq('id', user.id)
              .single();
            if (profile) {
              setCurrentUserTeam(profile.team);
            }
          }
        } catch (e) {
          console.error("Could not fetch user team, suggestions will be global.", e);
        }

        const [
          { data: profilesData, error: profilesError },
          { data: expertisesData, error: expertisesError },
          { data: missionsData, error: missionsError },
          { data: missionExpertisesData, error: missionExpertisesError },
          { data: missionConsultantsData, error: missionConsultantsError },
          { data: resourcesData, error: resourcesError }
        ] = await Promise.all([
          supabase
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
            .or('departure_date.is.null,departure_date.gte.today()'),
          supabase.from('expertises').select('*'),
          supabase.from('missions').select('id, label, created_at, clients (name, sector)'),
          supabase.from('mission_expertises').select('mission_id, expertise_id'),
          supabase.from('mission_consultants').select('mission_id, consultant_id'),
          supabase.from('ressources').select('title, description, referents')
        ]);

        if (profilesError) throw profilesError;
        if (expertisesError) throw expertisesError;
        if (missionsError) throw missionsError;
        if (missionExpertisesError) throw missionExpertisesError;
        if (missionConsultantsError) throw missionConsultantsError;
        if (resourcesError) throw resourcesError;
        
        setConsultants(profilesData as Consultant[]);
        setExpertisesList(expertisesData as Expertise[]);
        setResources(resourcesData || []);

        const expertisesMap = new Map<string, Expertise>(
          expertisesData.map(e => [e.id, e])
        );

        const profilesMap = new Map<string, Consultant>(
          profilesData.map(p => [p.id, p as Consultant])
        );
        
        const missionsWithDetails = missionsData.map(mission => {
          const relatedExpertises = missionExpertisesData
            .filter(me => me.mission_id === mission.id)
            .map(me => expertisesMap.get(me.expertise_id))
            .filter(Boolean) as { id: string; subcategory: string }[];

          const relatedConsultants = missionConsultantsData
            .filter(mc => mc.mission_id === mission.id)
            .map(mc => profilesMap.get(mc.consultant_id))
            .filter(Boolean) as { id: string; full_name: string }[];

          return {
            id: mission.id,
            label: mission.label,
            client: (mission.clients as any)?.name || 'N/A',
            client_sector: (mission.clients as any)?.sector,
            created_at: mission.created_at,
            expertises: relatedExpertises,
            consultants: relatedConsultants
          };
        });

        setMissions(missionsWithDetails as Mission[]);

      } catch (err: any) {
        console.error("Failed to fetch data for expertises page:", err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const suggestions = useMemo(() => {
    if (loading) return [];

    // Filter data sources by team if a user's team is identified
    const teamConsultants = currentUserTeam ? consultants.filter(c => c.team === currentUserTeam) : consultants;
    
    let teamMissions = missions;
    if (currentUserTeam) {
        const teamConsultantIds = new Set(teamConsultants.map(c => c.id));
        teamMissions = missions.filter(m => m.consultants.some(c => teamConsultantIds.has(c.id)));
    }
    
    // Filter missions by the current year for suggestions
    const currentYear = new Date().getFullYear();
    const currentYearMissions = teamMissions.filter(m => m.created_at && new Date(m.created_at).getFullYear() === currentYear);

    let teamResources = resources;
    if (currentUserTeam) {
        const teamConsultantIds = new Set(teamConsultants.map(c => c.id));
        teamResources = resources.filter(r => r.referents.some(refId => teamConsultantIds.has(refId)));
    }

    const searchLower = searchQuery.toLowerCase();

    // If there's a search query, filter all available suggestions from the team-specific data
    if (searchQuery) {
      const allSuggestions: Suggestion[] = [];
      const addedValues = new Set<string>();

      const addSuggestion = (type: string, value: string) => {
        if (value && !addedValues.has(value.toLowerCase())) {
          allSuggestions.push({ type, value });
          addedValues.add(value.toLowerCase());
        }
      };

      teamConsultants.forEach(c => {
        c.expertises?.expertises?.forEach(exp => addSuggestion('Expertises', exp.name));
      });
      currentYearMissions.forEach(m => addSuggestion('Missions', m.label));
      currentYearMissions.forEach(m => addSuggestion('Clients', m.client));
      teamResources.forEach(r => addSuggestion('Ressources', r.title));
      teamConsultants.forEach(c => addSuggestion('Consultants', c.full_name));
      
      // Sectors are global and not filtered by team
      expertisesList.forEach(e => addSuggestion('Secteurs', e.pole));
      
      return allSuggestions
        .filter(s => s.value.toLowerCase().includes(searchLower))
        .slice(0, 15);
    }

    // If no search query, provide a curated list of default suggestions from the team-specific data
    const defaultSuggestions: Suggestion[] = [];
    const addedValues = new Set<string>();

    const addDefaultSuggestion = (type: string, value: string) => {
      if (value && !addedValues.has(value.toLowerCase())) {
        defaultSuggestions.push({ type, value });
        addedValues.add(value.toLowerCase());
      }
    };
    
    const expertiseNames = new Set<string>();
    for (const c of teamConsultants) {
      if (expertiseNames.size >= 3) break;
      c.expertises?.expertises?.forEach(e => {
        if (expertiseNames.size < 3 && e.name) {
          expertiseNames.add(e.name);
        }
      });
    }
    Array.from(expertiseNames).forEach(name => addDefaultSuggestion('Expertises', name));

    const missionLabels = new Set<string>();
    [...currentYearMissions].reverse().forEach(m => {
      if (missionLabels.size < 3 && m.label) {
        missionLabels.add(m.label);
      }
    });
    Array.from(missionLabels).forEach(label => addDefaultSuggestion('Missions', label));

    const clientNames = new Set<string>();
    for (const m of currentYearMissions) {
      if (clientNames.size >= 3) break;
      if (m.client && m.client !== 'N/A') {
        clientNames.add(m.client);
      }
    }
    Array.from(clientNames).forEach(name => addDefaultSuggestion('Clients', name));

    teamResources.slice(0, 3).forEach(r => addDefaultSuggestion('Ressources', r.title));

    return defaultSuggestions;
  }, [searchQuery, consultants, missions, expertisesList, resources, loading, currentUserTeam]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  if (selectedProfile) {
    return (
      <Layout>
        <div className="animate-fade-in p-6">
          <ProfileShow 
            profile={selectedProfile} 
            onBack={() => setSelectedProfile(null)}
            onMissionSelect={handleMissionSelect} 
          />
        </div>
      </Layout>
    );
  }

  if (selectedMission) {
    return (
      <Layout>
        <div className="animate-fade-in p-6">
          <MissionShow 
            mission={selectedMission} 
            onBack={() => setSelectedMission(null)} 
            onConsultantSelect={handleConsultantSelect}
          />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="animate-fade-in space-y-4 p-6">
        <div className="grid grid-cols-4 items-center gap-4">
          <h1 className="text-2xl font-bold justify-self-start col-span-1">Expertises</h1>
          <div className="relative w-full justify-self-center col-span-2" ref={searchContainerRef}>
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input
              placeholder="Rechercher par mission, client, expertise, ressources"
              className="w-full pl-10"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setShowSuggestions(true)}
            />
            {showSuggestions && (
              <SearchSuggestions 
                suggestions={suggestions}
                onSelect={(value) => {
                  setSearchQuery(value);
                  setShowSuggestions(false);
                }}
                onHover={() => {}}
              />
            )}
          </div>
          <div className="col-span-1" />
        </div>

        <Tabs defaultValue="consultants" className="w-full">
          <TabsList className="mb-2">
            <TabsTrigger value="consultants">Consultants</TabsTrigger>
            <TabsTrigger value="missions">Missions</TabsTrigger>
          </TabsList>

          <TabsContent value="consultants">
            <ConsultantsList
              searchQuery={searchQuery}
              onProfileSelect={setSelectedProfile}
              consultants={consultants}
              expertisesList={expertisesList}
              missions={missions}
              resources={resources}
              loading={loading}
              error={error}
            />
          </TabsContent>

          <TabsContent value="missions">
            <MissionsList
              searchQuery={searchQuery}
              onMissionSelect={setSelectedMission}
              missions={missions}
              loading={loading}
              error={error}
            />
          </TabsContent>
        </Tabs>
      </div>
    </Layout>
  );
} 