import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Mission {
  id: string;
  label: string;
  client: string;
  expertises: {
    id: string;
    subcategory: string;
  }[];
}

interface Expertise {
    id: string;
    subcategory: string;
}

interface MissionsListProps {
  searchQuery: string;
  onMissionSelect: (mission: Mission) => void;
}

export function MissionsList({ searchQuery, onMissionSelect }: MissionsListProps) {
  const [missions, setMissions] = useState<Mission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchMissionsAndExpertises = async () => {
      setLoading(true);
      setError(null);
      try {
        const [
          { data: missionsData, error: missionsError },
          { data: missionExpertisesData, error: missionExpertisesError },
          { data: expertisesData, error: expertisesError }
        ] = await Promise.all([
          supabase.from('missions').select('id, label, clients (name)'),
          supabase.from('mission_expertises').select('mission_id, expertise_id'),
          supabase.from('expertises').select('id, subcategory')
        ]);

        if (missionsError) throw missionsError;
        if (missionExpertisesError) throw missionExpertisesError;
        if (expertisesError) throw expertisesError;

        if (!missionsData || !missionExpertisesData || !expertisesData) {
            setMissions([]);
            setLoading(false);
            return;
        }

        const expertisesMap = new Map<string, Expertise>(
          expertisesData.map(e => [e.id, e])
        );

        const missionsWithExpertisesMap = new Map<string, Mission>();

        missionsData.forEach((mission: any) => {
            missionsWithExpertisesMap.set(mission.id, {
                id: mission.id,
                label: mission.label,
                client: mission.clients?.name || 'Client non spécifié',
                expertises: []
            });
        });

        missionExpertisesData.forEach((link: any) => {
            const mission = missionsWithExpertisesMap.get(link.mission_id);
            const expertise = expertisesMap.get(link.expertise_id);

            if (mission && expertise) {
                mission.expertises.push(expertise);
            }
        });
        
        const finalMissions = Array.from(missionsWithExpertisesMap.values());
        setMissions(finalMissions);

      } catch (err: any) {
        console.error("Failed to fetch missions:", err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchMissionsAndExpertises();
  }, []);

  if (loading) return <div>Chargement des missions...</div>;
  if (error) return <div>Error: {error}</div>;
  if (missions.length === 0) return <div>Aucune mission trouvée</div>;

  const filteredMissions = missions.filter(mission =>
    mission.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
    mission.client.toLowerCase().includes(searchQuery.toLowerCase()) ||
    mission.expertises.some(exp => 
      exp.subcategory.toLowerCase().includes(searchQuery.toLowerCase())
    )
  );

  if (filteredMissions.length === 0) return <div>Aucune mission ne correspond à votre recherche.</div>;


  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
      {filteredMissions.map(mission => (
        <Card 
          key={mission.id}
          className="cursor-pointer hover:shadow-lg transition-shadow duration-200"
          onClick={() => onMissionSelect(mission)}
        >
          <CardContent className="pt-6">
            <div className="space-y-4">
              <div>
                <h3 className="font-semibold">{mission.label}</h3>
                <p className="text-sm text-muted-foreground">{mission.client}</p>
              </div>

              <div>
                <p className="text-sm font-medium text-muted-foreground mb-2">Expertises</p>
                <div className="flex flex-wrap gap-2">
                  {mission.expertises.map(expertise => (
                    <Badge 
                      key={expertise.id}
                      variant="default"
                      className="bg-primary/10 text-primary hover:bg-primary/20"
                    >
                      {expertise.subcategory}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
} 