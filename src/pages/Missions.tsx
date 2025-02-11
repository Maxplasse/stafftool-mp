
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Briefcase, Plus, Search } from "lucide-react";
import { CreateMissionForm } from "@/components/missions/CreateMissionForm";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAuthCheck } from "@/hooks/useAuthCheck";
import { Input } from "@/components/ui/input";
import { MissionDetailsDialog } from "@/components/missions/MissionDetailsDialog";

const currentYear = new Date().getFullYear();
const years = Array.from({ length: 5 }, (_, i) => currentYear + i);

export default function Missions() {
  useAuthCheck();
  const [selectedYear, setSelectedYear] = useState(currentYear.toString());
  const [createFormOpen, setCreateFormOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [selectedMission, setSelectedMission] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const { toast } = useToast();

  const { data: missions = [], isLoading } = useQuery({
    queryKey: ["missions"],
    queryFn: async () => {
      console.log("Fetching missions...");
      
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("No session");
      
      const { data: userRoles, error: rolesError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", session.user.id);
      
      console.log("User roles:", userRoles);
      if (rolesError) throw rolesError;

      const isAdminOrManager = userRoles?.some(ur => ["admin", "manager"].includes(ur.role));
      console.log("Is admin or manager:", isAdminOrManager);

      if (isAdminOrManager) {
        const { data, error } = await supabase
          .from("missions")
          .select(`
            *,
            clients(name),
            mission_consultants(
              consultant_id,
              profiles(full_name)
            )
          `);
        
        console.log("Admin/manager missions:", data);
        if (error) throw error;
        return data || [];
      }
      
      const { data, error } = await supabase
        .from("mission_consultants")
        .select(`
          mission:missions(
            *,
            clients(name),
            mission_consultants(
              consultant_id,
              profiles(full_name)
            )
          )
        `)
        .eq('consultant_id', session.user.id);
      
      console.log("Consultant missions:", data);
      if (error) throw error;
      
      return data?.map(item => item.mission) || [];
    },
  });

  const filteredMissions = missions.filter((mission) => {
    const searchTerm = searchQuery.toLowerCase();
    return (
      mission.label.toLowerCase().includes(searchTerm) ||
      mission.clients?.name.toLowerCase().includes(searchTerm)
    );
  });

  const getTypeColor = (type: string) => {
    const colors: Record<string, string> = {
      "internal": "bg-blue-100 text-blue-800",
      "billable": "bg-green-100 text-green-800",
    };
    return colors[type] || "bg-gray-100 text-gray-800";
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      "pipeline": "bg-yellow-100 text-yellow-800",
      "signed": "bg-green-100 text-green-800",
      "completed": "bg-purple-100 text-purple-800",
    };
    return colors[status] || "bg-gray-100 text-gray-800";
  };

  const handleSuccess = () => {
    setCreateFormOpen(false);
    setSelectedMission(null);
    toast({
      title: selectedMission ? "Mission mise à jour" : "Mission créée",
      description: selectedMission 
        ? "La mission a été mise à jour avec succès"
        : "La mission a été créée avec succès",
    });
  };

  const handleMissionSelect = (mission: any) => {
    setSelectedMission(mission);
    setDetailsOpen(true);
  };

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold">Nos missions</h1>
          <Select value={selectedYear} onValueChange={setSelectedYear}>
            <SelectTrigger className="w-32 border-dashed">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {years.map((year) => (
                <SelectItem key={year} value={year.toString()}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-4 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Rechercher une mission, un client"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>

        <Sheet open={createFormOpen} onOpenChange={setCreateFormOpen}>
          <SheetTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Nouvelle mission
            </Button>
          </SheetTrigger>
          <SheetContent className="w-[600px] overflow-hidden flex flex-col">
            <SheetHeader>
              <SheetTitle>
                Créer une nouvelle mission
              </SheetTitle>
            </SheetHeader>
            <ScrollArea className="flex-1">
              <div className="pr-4">
                <CreateMissionForm 
                  onSuccess={handleSuccess} 
                  onClose={() => setCreateFormOpen(false)}
                />
              </div>
            </ScrollArea>
          </SheetContent>
        </Sheet>
      </div>

      <div className="rounded-lg border bg-card">
        {isLoading ? (
          <div className="p-4">Chargement des missions...</div>
        ) : filteredMissions.length === 0 ? (
          <div className="p-4 text-muted-foreground">Aucune mission pour le moment.</div>
        ) : (
          <div className="divide-y">
            <div className="grid grid-cols-4 p-2 bg-accent/50 font-medium">
              <div>Mission</div>
              <div>Client</div>
              <div>Type</div>
              <div>Statut</div>
            </div>
            
            {filteredMissions.map((mission) => (
              <div
                key={mission.id}
                onClick={() => handleMissionSelect(mission)}
                className="grid grid-cols-4 py-2 px-4 items-center hover:bg-accent/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center space-x-3">
                  <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                    <Briefcase className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <div className="font-medium">{mission.label}</div>
                    {mission.mission_consultants && mission.mission_consultants.length > 0 && (
                      <div className="text-sm text-muted-foreground">
                        {mission.mission_consultants
                          .filter((mc: any) => mc.profiles && mc.profiles.full_name)
                          .map((mc: any) => mc.profiles.full_name)
                          .join(', ')}
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-muted-foreground">{mission.clients?.name}</div>
                <div>
                  <Badge className={getTypeColor(mission.type)}>
                    {mission.type === 'internal' ? 'Interne' : 'Refacturable'}
                  </Badge>
                </div>
                <div>
                  <Badge className={getStatusColor(mission.status)}>
                    {mission.status === 'pipeline' ? 'Pipe' : 
                     mission.status === 'signed' ? 'Signée' : 'Terminée'}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedMission && (
        <MissionDetailsDialog
          mission={selectedMission}
          isOpen={detailsOpen}
          onClose={() => {
            setDetailsOpen(false);
            setSelectedMission(null);
          }}
        />
      )}
    </div>
  );
}
