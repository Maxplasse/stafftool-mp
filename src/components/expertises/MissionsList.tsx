import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Mission {
  id: string;
  label: string;
  client: string;
  expertises: string[];
}

const EXPERTISES = [
  "Product Management",
  "Product Build",
  "Discovery",
  "UX Design"
];

export function MissionsList({ searchQuery }: { searchQuery: string }) {
  const [missions, setMissions] = useState<Mission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchMissions = async () => {
      try {
        const { data: missionsData, error: missionsError } = await supabase
          .from('missions')
          .select(`
            id,
            label,
            clients (
              name
            )
          `);

        if (missionsError) {
          console.error('Missions error:', missionsError);
          setError(missionsError.message);
          return;
        }

        const missionsWithExpertises = missionsData.map(mission => ({
          id: mission.id,
          label: mission.label,
          client: mission.clients?.[0]?.name || '',
          // Randomly assign 1-3 expertises
          expertises: EXPERTISES
            .sort(() => 0.5 - Math.random())
            .slice(0, Math.floor(Math.random() * 3) + 1)
        }));

        setMissions(missionsWithExpertises);
      } catch (err) {
        console.error('Error:', err);
        setError('Failed to fetch missions');
      } finally {
        setLoading(false);
      }
    };

    fetchMissions();
  }, []);

  if (error) return <div>Error: {error}</div>;
  if (missions.length === 0) return <div>No missions found</div>;

  const filteredMissions = missions.filter(mission =>
    mission.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
    mission.client.toLowerCase().includes(searchQuery.toLowerCase()) ||
    mission.expertises.some(exp => 
      exp.toLowerCase().includes(searchQuery.toLowerCase())
    )
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
      {filteredMissions.map(mission => (
        <Card key={mission.id}>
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
                      key={expertise}
                      variant="default"
                      className="bg-primary/10 text-primary hover:bg-primary/20"
                    >
                      {expertise}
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