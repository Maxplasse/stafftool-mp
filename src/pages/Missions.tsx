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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { Layout } from "@/components/layout/Layout";

interface Mission {
  id: string;
  label: string;
  type: string;
  status: string;
  clients: { name: string }[];  // Changed from single object to array
  mission_consultants: {
    profiles: {
      full_name: string;
    }[];
  }[];
}

export default function Missions() {
  useAuthCheck();
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
  const [createFormOpen, setCreateFormOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [selectedMission, setSelectedMission] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const { toast } = useToast();

  const { data, isLoading } = useQuery({
    queryKey: ["missions", currentPage],
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("missions")
        .select(`
          id,
          label,
          type,
          status,
          clients (
            name
          ),
          mission_consultants (
            profiles (
              full_name
            )
          )
        `, { count: "exact" });
      
      if (error) throw error;
      return { missions: data || [], total: count || 0 };
    },
  });

  // Filter missions based on search query
  const filteredMissions = (data?.missions || []).filter((mission) => {
    const searchTerm = searchQuery.toLowerCase();
    return (
      mission.label?.toLowerCase().includes(searchTerm) ||
      mission.clients?.[0]?.name?.toLowerCase().includes(searchTerm) ||
      mission.type?.toLowerCase().includes(searchTerm) ||
      mission.status?.toLowerCase().includes(searchTerm)
    );
  });

  const paginatedMissions = filteredMissions.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const totalPages = Math.ceil(filteredMissions.length / itemsPerPage);

  // Helper function to get page numbers to display
  const getPageNumbers = () => {
    const pages = [];
    if (totalPages <= 3) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    pages.push(1);
    if (currentPage > 2) pages.push('...');
    if (currentPage !== 1 && currentPage !== totalPages) pages.push(currentPage);
    if (currentPage < totalPages - 1) pages.push('...');
    if (totalPages > 1) pages.push(totalPages);
    
    return pages;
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

  return (
    <Layout>
      <div className="animate-fade-in space-y-8 p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h1 className="text-2xl font-bold">Nos missions</h1>
            <Select defaultValue="2025">
              <SelectTrigger className="w-[100px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="2025">2025</SelectItem>
                <SelectItem value="2024">2024</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex-1 max-w-3xl mx-12 px-4">
            <div className="relative">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Rechercher une mission, un client, un type..."
                className="pl-8"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <Button onClick={() => setCreateFormOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Nouvelle mission
          </Button>
        </div>

        <div className="rounded-lg border bg-card">
          <MissionsList
            missions={paginatedMissions}
            isLoading={isLoading}
            onMissionSelect={(mission) => {
              setSelectedMission(mission);
              setDetailsOpen(true);
            }}
          />
        </div>

        <div className="flex items-center justify-center mt-6 gap-2">
          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10 rounded-lg"
            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
            disabled={currentPage === 1}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          
          {getPageNumbers().map((pageNum, index) => (
            <Button
              key={index}
              variant={pageNum === currentPage ? "default" : "outline"}
              className={`h-10 w-10 rounded-lg ${
                pageNum === currentPage ? "bg-orange-400 hover:bg-orange-400" : ""
              }`}
              onClick={() => typeof pageNum === 'number' ? setCurrentPage(pageNum) : null}
              disabled={typeof pageNum !== 'number'}
            >
              {pageNum}
            </Button>
          ))}

          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10 rounded-lg"
            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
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
    </Layout>
  );
}