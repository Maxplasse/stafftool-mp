import { Briefcase, Building2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";

interface MissionsListProps {
  missions: Array<{
    id: string;  // mission_consultant id
    mission: {   // mission data
      id: string;
      label: string;
      type: string;
      client: { 
        name: string;
        logo_url?: string;
      };
    };
    monthly_days?: number;
    reported_days: number;
    status?: 'pipeline' | 'signed' | 'completed';
  }>;
  onMissionClick: (mission: { id: string; label: string; mission_consultant_id: string }) => void;
  selectedMonth?: number;
  selectedYear?: number;
}

export function MissionsList({ missions, onMissionClick }: MissionsListProps) {
  // Store enhanced mission data with client logos
  const [enhancedMissions, setEnhancedMissions] = useState(missions);
  
  // Fetch clients data to get logos
  const { data: clientsData } = useQuery({
    queryKey: ['clients-for-logos'],
    queryFn: async () => {
      const { data } = await supabase
        .from("clients")
        .select("name, logo_url");
      return data || [];
    },
  });

  // When clients data or missions change, enhance the missions with client logos
  useEffect(() => {
    if (clientsData && missions) {
      const clientsMap = new Map(
        clientsData.map((client: any) => [client.name, client])
      );
      
      const updatedMissions = missions.map(mission => {
        const clientName = mission.mission.client?.name;
        if (clientName) {
          const clientWithLogo = clientsMap.get(clientName);
          if (clientWithLogo && clientWithLogo.logo_url) {
            return {
              ...mission,
              mission: {
                ...mission.mission,
                client: {
                  ...mission.mission.client,
                  logo_url: clientWithLogo.logo_url
                }
              }
            };
          }
        }
        return mission;
      });
      
      setEnhancedMissions(updatedMissions);
    }
  }, [clientsData, missions]);

  const getTypeColor = (type: string) => {
    const colors: Record<string, string> = {
      "internal": "bg-blue-100 text-blue-800",
      "billable": "bg-green-100 text-green-800",
    };
    return colors[type] || "bg-gray-100 text-gray-800";
  };

  const getReportedDays = (cra?: Array<{ days_count: number; date: string }>) => {
    if (!cra) return 0;
    
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();
    
    return cra
      .filter(entry => {
        const entryDate = new Date(entry.date);
        return entryDate.getMonth() === currentMonth && 
               entryDate.getFullYear() === currentYear;
      })
      .reduce((sum, entry) => sum + entry.days_count, 0);
  };

  // Helper function to get client name from mission data
  const getClientName = (mission: any) => {
    if (mission.client && mission.client.name) {
      return mission.client.name;
    } else {
      return "-";
    }
  };

  // Calculate totals for the CRA column
  const totalReportedDays = enhancedMissions.reduce((sum, mission) => sum + mission.reported_days, 0);
  const totalMonthlyDays = enhancedMissions.reduce((sum, mission) => sum + (mission.monthly_days || 0), 0);

  return (
    <div className="rounded-lg border bg-card mt-4">
      {!enhancedMissions || enhancedMissions.length === 0 ? (
        <div className="p-4 text-muted-foreground">Aucune mission pour le moment.</div>
      ) : (
        <div className="divide-y">
          <div className="grid grid-cols-4 p-2 bg-accent/50 font-medium">
            <div key="header-mission">Mission</div>
            <div key="header-client" className="ml-8">Client</div>
            <div key="header-type">Type</div>
            <div key="header-cra">CRA (reportés / prévus)</div>
          </div>
          
          {enhancedMissions.map((missionConsultant, index) => (
            <div
              key={`mission-${missionConsultant?.id ?? index}`}
              onClick={() => onMissionClick({ 
                id: missionConsultant.mission.id, 
                label: missionConsultant.mission.label,
                mission_consultant_id: missionConsultant.id
              })}
              className="grid grid-cols-4 py-2 px-4 items-center hover:bg-accent/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center space-x-3">
                <Avatar className="h-8 w-8">
                  {missionConsultant.mission.client?.logo_url ? (
                    <AvatarImage 
                      src={missionConsultant.mission.client.logo_url} 
                      alt={missionConsultant.mission.client.name || "Client"} 
                    />
                  ) : (
                    <AvatarFallback className="bg-primary/10">
                      <Building2 className="h-4 w-4 text-primary" />
                    </AvatarFallback>
                  )}
                </Avatar>
                <div className="font-medium">{missionConsultant.mission.label}</div>
              </div>
              <div className="text-muted-foreground ml-8">
                {getClientName(missionConsultant.mission)}
              </div>
              <div>
                <Badge className={getTypeColor(missionConsultant.mission.type)}>
                  {missionConsultant.mission.type === 'internal' ? 'Interne' : 'Facturable'}
                </Badge>
              </div>
              <div>
                {missionConsultant.reported_days} / {missionConsultant.monthly_days || 0}
              </div>
            </div>
          ))}
          
          {/* Total row */}
          <div className="grid grid-cols-4 py-2 px-4 items-center bg-accent/30 font-medium">
            <div>Total</div>
            <div className="ml-8"></div>
            <div></div>
            <div>
              {totalReportedDays} / {totalMonthlyDays}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
