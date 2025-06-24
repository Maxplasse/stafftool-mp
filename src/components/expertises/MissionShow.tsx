import { Button } from "@/components/ui/button";
import { ArrowLeft, Plus } from "lucide-react";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { MissionExpertiseEditor } from "./MissionExpertiseEditor";
import { useQuery, useQueryClient } from "@tanstack/react-query";

interface Mission {
    id: string;
    label: string;
    client: string;
    client_sector?: string;
    expertises: {
        id: string;
        subcategory: string;
    }[];
    consultants: Consultant[];
}

interface Consultant {
    id: string;
    full_name: string;
    avatar_url: string;
}

interface ExpertiseWithConsultants {
    id: string;
    subcategory: string;
    consultants: Consultant[];
}

interface MissionShowProps {
  mission: Mission;
  onBack: () => void;
  onConsultantSelect: (consultant: Consultant) => void;
}

interface Resource {
    id: string;
    name: string;
    url: string;
    description?: string;
}

export function MissionShow({ mission, onBack, onConsultantSelect }: MissionShowProps) {
    const [expertisesWithConsultants, setExpertisesWithConsultants] = useState<ExpertiseWithConsultants[]>([]);
    const [resources, setResources] = useState<Resource[]>([]);
    const [loading, setLoading] = useState(true);
    const [expertiseDetails, setExpertiseDetails] = useState<Record<string, { category: string }>>({});
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const queryClient = useQueryClient();

    const fetchMissionDetails = useCallback(async () => {
        setLoading(true);
        try {
            // Fetch all mission_expertises for this mission to get the full, fresh list of expertises and consultants
            const { data: missionExpertiseLinks, error: linksError } = await supabase
                .from('mission_expertises')
                .select('expertise_id, consultant_id')
                .eq('mission_id', mission.id);

            if (linksError) throw linksError;

            if (!missionExpertiseLinks || missionExpertiseLinks.length === 0) {
                setExpertisesWithConsultants([]);
                setExpertiseDetails({});
            } else {
                const expertiseIds = [...new Set(missionExpertiseLinks.map((l: any) => l.expertise_id))];
                const consultantIds = [...new Set(missionExpertiseLinks.map((l: any) => l.consultant_id).filter(Boolean))];

                // Fetch details for all expertises and consultants in parallel
                const [
                    { data: expertiseDetailsData, error: expertiseDetailsError },
                    { data: profilesData, error: profilesError }
                ] = await Promise.all([
                    supabase.from('expertises').select('id, subcategory, category').in('id', expertiseIds),
                    consultantIds.length > 0 ? supabase.from('profiles').select('id, full_name, avatar_url').in('id', consultantIds) : Promise.resolve({ data: [] as Consultant[], error: null })
                ]);

                if (expertiseDetailsError) throw expertiseDetailsError;
                if (profilesError) throw profilesError;

                // Map profiles for easy lookup
                const profilesMap = new Map((profilesData || []).map((p: any) => [p.id, p]));

                // Group expertises and consultants
                const expertisesMap = new Map<string, ExpertiseWithConsultants>();

                if (expertiseDetailsData) {
                    // Initialize the map with all expertises for the mission
                    expertiseDetailsData.forEach((exp: any) => {
                        expertisesMap.set(exp.id, {
                            id: exp.id,
                            subcategory: exp.subcategory,
                            consultants: []
                        });
                    });

                    // Populate consultants for each expertise
                    missionExpertiseLinks.forEach((link: any) => {
                        const expertise = expertisesMap.get(link.expertise_id);
                        const consultant = profilesMap.get(link.consultant_id);
                        if (expertise && consultant) {
                            if (!expertise.consultants.some(c => c.id === consultant.id)) {
                                expertise.consultants.push(consultant as Consultant);
                            }
                        }
                    });

                    // Set details for category grouping
                    const detailsMap = expertiseDetailsData.reduce((acc: Record<string, { category: string }>, d: any) => {
                        acc[d.id] = { category: d.category };
                        return acc;
                    }, {});
                    setExpertiseDetails(detailsMap);
                }
                
                setExpertisesWithConsultants(Array.from(expertisesMap.values()));
            }
            
            // Fetch resources
            const { data: resourcesData, error: resourcesError } = await supabase
                .from('ressources')
                .select('id, title, url, description')
                .eq('mission_id', mission.id);

            if (resourcesError) {
                console.error("Error fetching resources:", resourcesError);
                setResources([]);
            } else if (resourcesData) {
                const formattedResources = resourcesData.map((r: any) => ({
                    id: r.id,
                    name: r.title,
                    url: r.url,
                    description: r.description
                }));
                setResources(formattedResources);
            } else {
                setResources([]);
            }

        } catch (error) {
            console.error("Error fetching mission details:", error);
        } finally {
            setLoading(false);
        }
    }, [mission.id]);

    useEffect(() => {
        fetchMissionDetails();
    }, [fetchMissionDetails]);

    const handleSaved = () => {
        setIsEditorOpen(false);
        queryClient.invalidateQueries({ queryKey: ['missionDetails', mission.id] });
        fetchMissionDetails();
    }
    
    const groupedExpertises = expertisesWithConsultants.reduce((acc, exp) => {
        const category = expertiseDetails[exp.id]?.category || 'Autre';
        if (!acc[category]) {
            acc[category] = [];
        }
        acc[category].push(exp);
        return acc;
    }, {} as Record<string, ExpertiseWithConsultants[]>);

    const sortedCategories = Object.keys(groupedExpertises).sort();

  return (
    <div>
      <Button onClick={onBack} variant="ghost" className="mb-4">
        <ArrowLeft className="mr-2 h-4 w-4" />
        Retour à la liste
      </Button>

      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold">{mission.label}</h1>
          <p className="text-lg text-muted-foreground">{mission.client}</p>
          {mission.client_sector && (
            <div className="mt-2">
              <Badge variant="outline">Secteur : {mission.client_sector}</Badge>
            </div>
          )}
        </div>

        <div>
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-semibold">Expertises</h2>
                <Dialog open={isEditorOpen} onOpenChange={setIsEditorOpen}>
                    <DialogTrigger asChild>
                        <Button>
                            <Plus className="mr-2 h-4 w-4" /> Ajouter / Modifier
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-4xl">
                        <DialogHeader>
                            <DialogTitle>Éditer les expertises de la mission</DialogTitle>
                            <DialogDescription>
                                Ajoutez ou supprimez des expertises pour chaque consultant de la mission.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="max-h-[70vh] overflow-y-auto p-1">
                          <MissionExpertiseEditor mission={mission} onSaved={handleSaved} />
                        </div>
                    </DialogContent>
                </Dialog>
            </div>
            {loading ? (
                <p>Chargement...</p>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-[200px]">Catégorie</TableHead>
                            <TableHead>Expertise</TableHead>
                            <TableHead>Consultants</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {sortedCategories.map(category => (
                            groupedExpertises[category].map((exp, index) => (
                                <TableRow key={exp.id}>
                                    {index === 0 && (
                                        <TableCell rowSpan={groupedExpertises[category].length} className="font-medium align-top">
                                            {category}
                                        </TableCell>
                                    )}
                                    <TableCell className="align-top">{exp.subcategory}</TableCell>
                                    <TableCell>
                                        <div className="flex flex-wrap gap-2">
                                            {exp.consultants.map(consultant => (
                                                <div key={consultant.id} className="flex items-center gap-2 p-1 rounded-md hover:bg-muted cursor-pointer transition-colors" onClick={() => onConsultantSelect(consultant)}>
                                                    <Avatar className="h-6 w-6">
                                                        <AvatarImage src={consultant.avatar_url} />
                                                        <AvatarFallback>{consultant.full_name.charAt(0)}</AvatarFallback>
                                                    </Avatar>
                                                    <span className="text-sm">{consultant.full_name}</span>
                                                </div>
                                            ))}
                                            {exp.consultants.length === 0 && <span className="text-sm text-muted-foreground">Aucun consultant assigné</span>}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))
                        ))}
                    </TableBody>
                </Table>
            )}
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-6">Ressources</h2>
          {loading ? (
            <p>Chargement des ressources...</p>
          ) : resources.length > 0 ? (
            <ul className="list-disc pl-5">
              {resources.map(resource => (
                <li key={resource.id}>
                  <a href={resource.url} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline">
                    {resource.name}
                  </a>
                  {resource.description && <span className="text-muted-foreground ml-2">({resource.description})</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p>Aucune ressource pour cette mission.</p>
          )}
        </div>
      </div>
    </div>
  );
} 