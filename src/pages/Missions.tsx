import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuthCheck } from "@/hooks/useAuthCheck";
import { CreateMissionForm } from "@/components/missions/CreateMissionForm";
import { MissionDetailsDialog } from "@/components/missions/MissionDetailsDialog";
import { MissionsHeader } from "@/components/missions/MissionsHeader";
import { MissionsSearch } from "@/components/missions/MissionsSearch";
import { MissionsList } from "@/components/missions/MissionsList";

export default function Missions() {
  useAuthCheck();
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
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

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex items-center justify-between gap-4">
        <MissionsHeader
          selectedYear={selectedYear}
          onYearChange={setSelectedYear}
        />
        <MissionsSearch
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onCreateMission={() => setCreateFormOpen(true)}
        />
      </div>

      <div className="rounded-lg border bg-card">
        <MissionsList
          missions={filteredMissions}
          isLoading={isLoading}
          onMissionSelect={(mission) => {
            setSelectedMission(mission);
            setDetailsOpen(true);
          }}
        />
      </div>

      <Sheet open={createFormOpen} onOpenChange={setCreateFormOpen}>
        <SheetTrigger className="hidden" />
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

      {selectedMission && (
        <MissionDetailsDialog
          mission={selectedMission}
          open={detailsOpen}
          onOpenChange={(open) => {
            setDetailsOpen(open);
            if (!open) setSelectedMission(null);
          }}
        />
      )}
    </div>
  );
}
