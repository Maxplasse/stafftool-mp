import { useState } from "react";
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
  consultants: {
    id: string;
    full_name: string;
  }[];
}

interface Expertise {
    id: string;
    subcategory: string;
}

interface MissionsListProps {
  searchQuery: string;
  onMissionSelect: (mission: Mission) => void;
  missions: Mission[];
  loading: boolean;
  error: string | null;
}

export function MissionsList({ 
  searchQuery, 
  onMissionSelect,
  missions,
  loading,
  error 
}: MissionsListProps) {
  if (loading) return <div>Chargement des missions...</div>;
  if (error) return <div>Error: {error}</div>;
  if (missions.length === 0) return <div>Aucune mission trouvée</div>;

  const filteredMissions = missions.filter(mission =>
    mission.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
    mission.client.toLowerCase().includes(searchQuery.toLowerCase()) ||
    mission.expertises.some(exp => 
      exp.subcategory.toLowerCase().includes(searchQuery.toLowerCase())
    ) ||
    mission.consultants.some(consultant =>
      consultant.full_name.toLowerCase().includes(searchQuery.toLowerCase())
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