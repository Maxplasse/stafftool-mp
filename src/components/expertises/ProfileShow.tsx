import { ArrowLeft, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { Input } from "@/components/ui/input";

interface Resource {
  id: string;
  name: string;
  url: string;
  description?: string;
  missionName?: string;
}

interface Expertise {
  id: string;
  pole: string;
  category: string;
  subcategory: string;
}

interface ProfileExpertise {
  id: string;
  name: string;
  grade: number;
}

interface ProfileExpertises {
  expertises: ProfileExpertise[];
}

interface ProfileShowProps {
  profile: {
    id: string;
    full_name: string;
    avatar_url?: string;
    team?: string;
    departure_date?: string;
    expertises: ProfileExpertises;
  };
  onBack: () => void;
  onMissionSelect: (mission: { id: string }) => void;
}

interface DialogExpertise {
  id: string;
  name: string;
  pole: string;
  category: string;
}

function Star({ filled, onClick }) {
  return (
    <svg 
      xmlns="http://www.w3.org/2000/svg" 
      viewBox="0 0 24 24" 
      fill={filled ? "currentColor" : "none"} 
      stroke="currentColor"
      className="w-5 h-5 cursor-pointer text-yellow-400"
      onClick={onClick}
    >
      <path 
        strokeLinecap="round" 
        strokeLinejoin="round" 
        strokeWidth={1.5} 
        d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.613.049.868.85.437 1.286l-4.223 3.86a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.223-3.86c-.431-.436-.176-1.237.437-1.286l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" 
      />
    </svg>
  );
}

function StarRating({ rating, onRatingChange }) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map(star => (
        <Star 
          key={star}
          filled={star <= rating}
          onClick={() => onRatingChange(star)}
        />
      ))}
    </div>
  );
}

function EditExpertiseGradeDialog({ open, onOpenChange, profile, expertise, onSaveSuccess }) {
  if (!expertise) return null;

  const [grade, setGrade] = useState(expertise.grade);
  const { toast } = useToast();

  useEffect(() => {
    if (expertise) {
      setGrade(expertise.grade);
    }
  }, [expertise]);

  const handleSave = async () => {
    const updatedExpertisesData = {
      ...profile.expertises,
      expertises: profile.expertises.expertises.map(e => 
        e.id === expertise.id ? { ...e, grade } : e
      )
    };

    const { error } = await supabase
      .from('profiles')
      .update({ expertises: updatedExpertisesData })
      .eq('id', profile.id);

    if (error) {
      toast({ title: "Erreur", description: "La mise à jour de la note a échoué.", variant: "destructive" });
      console.error("Grade update error:", error);
      return;
    }

    toast({ title: "Succès", description: "La note de l'expertise a été mise à jour." });
    onSaveSuccess(updatedExpertisesData);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Modifier la note de "{expertise.displayName}"</DialogTitle>
          <DialogDescription>
            Ajustez la note de cette compétence pour {profile.full_name}.
          </DialogDescription>
        </DialogHeader>
        <div className="py-6 flex justify-center">
          <StarRating rating={grade} onRatingChange={setGrade} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button onClick={handleSave}>Enregistrer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddExpertiseForManagedDialog({ open, onOpenChange, profile, onSaveSuccess }) {
  const [expertises, setExpertises] = useState<DialogExpertise[]>([]);
  const [sectors, setSectors] = useState<DialogExpertise[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [searchTerm, setSearchTerm] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      fetchAvailableExpertises();
    } else {
      // Reset state on close
      setSelected({});
      setSearchTerm("");
    }
  }, [open, profile]);

  const fetchAvailableExpertises = async () => {
    setLoading(true);
    const { data, error } = await supabase.from('expertises').select('id, category, pole, subcategory');
    
    if (error) {
      console.error("Error fetching expertises", error);
      setLoading(false);
      return;
    }

    const profileExpertiseIds = profile.expertises?.expertises?.map(e => e.id) || [];
    const addable = data
      .filter(exp => !profileExpertiseIds.includes(exp.id))
      .map(e => ({ id: e.id, name: e.subcategory, category: e.category, pole: e.pole }));

    const allSectors = addable.filter(e => e.category === 'SECTEURS');
    const uniqueSectors = Array.from(new Map(allSectors.map(item => [item.name, item])).values());

    setExpertises(addable.filter(e => e.category !== 'SECTEURS'));
    setSectors(uniqueSectors);
    setLoading(false);
  };

  const handleToggle = (id: string) => {
    setSelected(prev => {
      const newSelected = { ...prev };
      if (newSelected[id]) {
        delete newSelected[id];
      } else {
        newSelected[id] = 3; // Default grade
      }
      return newSelected;
    });
  };

  const handleGradeChange = (id: string, grade: number) => {
    setSelected(prev => ({ ...prev, [id]: grade }));
  };

  const handleSave = async () => {
    const selectedIds = Object.keys(selected);
    if (selectedIds.length === 0) {
      toast({ title: "Aucune sélection", description: "Veuillez sélectionner au moins une expertise ou un secteur.", variant: "destructive" });
      return;
    }

    const { data: latestProfile, error: fetchError } = await supabase
      .from('profiles')
      .select('expertises')
      .eq('id', profile.id)
      .single();

    if (fetchError) {
      toast({ title: "Erreur", description: "Impossible de récupérer le profil à jour.", variant: "destructive" });
      return;
    }

    const allAvailable = [...expertises, ...sectors];
    const newExpertiseObjects = selectedIds.map(id => {
      const details = allAvailable.find(exp => exp.id === id);
      return { id, name: details?.name || 'N/A', grade: selected[id] };
    });

    const currentExpertises = latestProfile.expertises?.expertises || [];
    const updatedExpertises = {
      expertises: [...currentExpertises, ...newExpertiseObjects]
    };

    const { error: updateError } = await supabase
      .from('profiles')
      .update({ expertises: updatedExpertises })
      .eq('id', profile.id);

    if (updateError) {
      console.error("Profile update error:", updateError);
      toast({ title: "Erreur", description: "La mise à jour du profil a échoué.", variant: "destructive" });
      return;
    }
    
    toast({ title: "Succès", description: "Les expertises ont été ajoutées au profil." });
    onSaveSuccess({ expertises: updatedExpertises });
    onOpenChange(false);
  };
  
  const filteredExpertises = useMemo(() =>
    expertises.filter(item =>
      item.name.toLowerCase().includes(searchTerm.toLowerCase())
    ), [expertises, searchTerm]);

  const filteredSectors = useMemo(() =>
    sectors.filter(item =>
      item.name.toLowerCase().includes(searchTerm.toLowerCase())
    ), [sectors, searchTerm]);

  const groupedExpertises = useMemo(() =>
    filteredExpertises.reduce((acc, exp) => {
      const group = exp.pole || 'Inconnu';
      if (!acc[group]) acc[group] = [];
      acc[group].push(exp);
      return acc;
    }, {} as Record<string, DialogExpertise[]>)
  , [filteredExpertises]);

  const renderList = (items: DialogExpertise[], isSector = false) => (
    <div className={cn("grid grid-cols-1 gap-3", !isSector && "md:grid-cols-2")}>
      {items.map(exp => (
        <div key={exp.id} className="p-3 rounded-lg border flex flex-col gap-3 bg-card">
          <div 
            className="flex items-center gap-3 cursor-pointer"
            onClick={() => handleToggle(exp.id)}
          >
            <input
              type="checkbox"
              checked={!!selected[exp.id]}
              readOnly
              className="h-4 w-4 accent-primary"
            />
            <div>
              <p className="font-semibold text-sm">{exp.name}</p>
              {!isSector && <p className="text-xs text-muted-foreground">{exp.category}</p>}
            </div>
          </div>
          {selected[exp.id] && (
            <div className="pl-7 pt-2 border-t border-dashed">
              <StarRating 
                rating={selected[exp.id]} 
                onRatingChange={(grade) => handleGradeChange(exp.id, grade)}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>Ajouter des compétences pour {profile.full_name}</DialogTitle>
          <DialogDescription>
            Sélectionnez les expertises et secteurs, puis attribuez une note de 1 à 5.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Rechercher une compétence..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>

        {loading ? (
          <p className="text-center py-8">Chargement...</p>
        ) : (
          <Tabs defaultValue="expertises" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="expertises">Expertises ({filteredExpertises.length})</TabsTrigger>
              <TabsTrigger value="sectors">Secteurs d'activité ({filteredSectors.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="expertises" className="mt-4 max-h-[50vh] overflow-y-auto pr-4 -mr-4">
              <div className="space-y-4">
                {Object.keys(groupedExpertises).length > 0 ? (
                  Object.entries(groupedExpertises).sort(([poleA], [poleB]) => poleA.localeCompare(poleB)).map(([pole, exps]) => (
                    <div key={pole}>
                      <h3 className="font-bold text-md mb-2 sticky top-0 bg-muted/95 backdrop-blur-sm py-1.5 rounded-md px-2 -mx-2">{pole}</h3>
                      {renderList(exps)}
                    </div>
                  ))
                ) : (
                  <p className="text-center text-muted-foreground py-6">Aucun résultat</p>
                )}
              </div>
            </TabsContent>
            <TabsContent value="sectors" className="mt-4 max-h-[50vh] overflow-y-auto pr-4 -mr-4">
              {filteredSectors.length > 0 ? (
                renderList(filteredSectors, true)
              ) : (
                <p className="text-center text-muted-foreground py-6">Aucun résultat</p>
              )}
            </TabsContent>
          </Tabs>
        )}
        
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button onClick={handleSave}>
            Ajouter {Object.keys(selected).length > 0 ? `(${Object.keys(selected).length})` : ''}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ProfileShow({ profile: initialProfile, onBack, onMissionSelect }: ProfileShowProps) {
  const [profile, setProfile] = useState(initialProfile);
  const [expertiseDetails, setExpertiseDetails] = useState<Record<string, Expertise>>({});
  const [referencedResources, setReferencedResources] = useState<Resource[]>([]);
  const [loadingReferencedResources, setLoadingReferencedResources] = useState(true);
  const [missions, setMissions] = useState<any[]>([]);
  const [loadingMissions, setLoadingMissions] = useState(true);
  const [ongoingPage, setOngoingPage] = useState(1);
  const [pastPage, setPastPage] = useState(1);
  const [isManager, setIsManager] = useState(false);
  const [isAddExpertiseDialogOpen, setIsAddExpertiseDialogOpen] = useState(false);
  const [editingExpertise, setEditingExpertise] = useState<any>(null);
  const MISSIONS_PER_PAGE = 3;

  useEffect(() => {
    setProfile(initialProfile);
  }, [initialProfile]);

  useEffect(() => {
    const fetchExpertiseDetails = async () => {
      // Access the expertises array correctly
      const expertisesArray = profile.expertises?.expertises;
      if (!Array.isArray(expertisesArray) || expertisesArray.length === 0) return;
      
      // Get unique expertise IDs
      const expertiseIds = expertisesArray.map(e => e.id);
      
      // Fetch only for categorization purposes
      const { data: expertises } = await supabase
        .from('expertises')
        .select('id, category, pole, subcategory')
        .in('id', expertiseIds);

      if (expertises) {
        // Create a map of expertise IDs to their category details
        const detailsMap = {};
        
        // Just create a simple lookup for categorization
        expertises.forEach(exp => {
          // If we haven't stored this ID yet, add it
          if (!detailsMap[exp.id]) {
            detailsMap[exp.id] = exp;
          }
        });
        
        console.log('Profile expertises:', expertisesArray);
        console.log('Expertise details map:', detailsMap);
        
        setExpertiseDetails(detailsMap);
      }
    };

    const fetchReferencedResources = async () => {
      setLoadingReferencedResources(true);
      const { data, error } = await supabase
        .from('ressources')
        .select('id, title, url, description, missions ( label )')
        .contains('referents', [profile.id]);

      if (error) {
        console.error("Error fetching referenced resources:", error);
        setReferencedResources([]);
      } else if (data) {
        const formattedResources = data.map((r: any) => ({
          id: r.id,
          name: r.title,
          url: r.url,
          description: r.description,
          missionName: r.missions?.label,
        }));
        setReferencedResources(formattedResources);
      }
      setLoadingReferencedResources(false);
    };

    const fetchMissions = async () => {
      setLoadingMissions(true);

      const { data: missionConsultants, error: mcError } = await supabase
        .from('mission_consultants')
        .select('mission_id')
        .eq('consultant_id', profile.id);

      if (mcError) {
        console.error("Error fetching mission consultants:", mcError);
        setMissions([]);
        setLoadingMissions(false);
        return;
      }

      const missionIds = missionConsultants.map(mc => mc.mission_id);

      if (missionIds.length === 0) {
        setMissions([]);
        setLoadingMissions(false);
        return;
      }

      const { data, error } = await supabase
        .from('missions')
        .select(`
          id,
          label,
          status,
          end_date,
          clients ( name, sector )
        `)
        .in('id', missionIds);

      if (error) {
        console.error("Error fetching missions:", error);
        setMissions([]);
        return;
      }
      
      const { data: missionExpertiseLinks, error: linksError } = await supabase
        .from('mission_expertises')
        .select('mission_id, expertise_id')
        .in('mission_id', missionIds);

      if (linksError) {
        console.error("Error fetching mission expertise links:", linksError);
        setMissions(data as any); // Set missions even if expertises fail
        return;
      }

      const missionsWithExpertises = data.map(mission => {
        const expertises = (missionExpertiseLinks || []).filter(link => link.mission_id === mission.id);
        return {
          ...mission,
          mission_expertises: expertises,
        };
      });

      setMissions(missionsWithExpertises as any);

      setLoadingMissions(false);
    };

    if (profile.expertises?.expertises?.length) {
      fetchExpertiseDetails();
    } else {
      setExpertiseDetails({});
    }
    fetchReferencedResources();
    fetchMissions();
    
    const checkManagerStatus = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: managerProfile } = await supabase
          .from('profiles')
          .select('managed')
          .eq('id', user.id)
          .single();
        if (managerProfile?.managed?.includes(profile.id)) {
          setIsManager(true);
        } else {
          setIsManager(false);
        }
      }
    };
    checkManagerStatus();

  }, [profile.id, profile.expertises]);

  const ongoingMissions = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return missions.filter(m => {
      if (!m.end_date) return true; // consider missions without an end date as ongoing
      const endDate = new Date(m.end_date);
      return !isNaN(endDate.getTime()) && endDate >= today;
    });
  }, [missions]);

  const pastMissions = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return missions.filter(m => {
      if (!m.end_date) return false;
      const endDate = new Date(m.end_date);
      return !isNaN(endDate.getTime()) && endDate < today;
    });
  }, [missions]);

  const paginatedOngoingMissions = useMemo(() => {
    return ongoingMissions.slice((ongoingPage - 1) * MISSIONS_PER_PAGE, ongoingPage * MISSIONS_PER_PAGE);
  }, [ongoingMissions, ongoingPage]);

  const paginatedPastMissions = useMemo(() => {
    return pastMissions.slice((pastPage - 1) * MISSIONS_PER_PAGE, pastPage * MISSIONS_PER_PAGE);
  }, [pastMissions, pastPage]);

  const sectorExpertises: Array<any> = [];
  const groupedByCategory = profile.expertises?.expertises
    ?.reduce((acc, exp) => {
      const details = expertiseDetails[exp.id];
      // Only include expertises with a grade of 3 or higher
      if (!details || exp.grade < 3) {
        return acc;
      }

      const expertiseData = {
        id: exp.id,
        grade: exp.grade,
        name: exp.name,
        details,
        displayName: details.subcategory || exp.name,
      };

      // Separate "Secteurs" category from other expertises
      if (details.category === 'SECTEURS') {
        sectorExpertises.push(expertiseData);
      } else {
        const category = details.category || 'Uncategorized';
        if (!acc[category]) {
          acc[category] = [];
        }
        acc[category].push(expertiseData);
      }
      
      return acc;
    }, {} as Record<string, Array<any>>) || {};

  // Sort each category's expertises by grade (highest to lowest)
  Object.keys(groupedByCategory).forEach(category => {
    groupedByCategory[category].sort((a, b) => b.grade - a.grade);
  });

  // Sort categories alphabetically
  const sortedCategories = Object.keys(groupedByCategory).sort();

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <span className="text-sm text-muted-foreground">Retour</span>
      </div>

      <div className="flex items-start gap-6">
        <Avatar className="h-24 w-24">
          <AvatarImage src={profile.avatar_url} />
          <AvatarFallback className="text-lg">
            {profile.full_name.split(' ').map(n => n[0]).join('')}
          </AvatarFallback>
        </Avatar>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold">{profile.full_name}</h1>
          {profile.team && (
            <p className="text-sm">Team: <span className="font-medium capitalize">{profile.team}</span></p>
          )}
          {profile.departure_date && (
            <p className="text-sm">
              Départ prévu: <span className="font-medium">{new Date(profile.departure_date).toLocaleDateString('fr-FR')}</span>
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            Toutes les expertises
          </p>
        </div>
      </div>

      {sortedCategories.length > 0 ? (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-bold">Expertises</h2>
            {isManager && (
              <Button onClick={() => setIsAddExpertiseDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Ajouter une expertise
              </Button>
            )}
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[200px]">Catégorie</TableHead>
                <TableHead>Expertises</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedCategories.map(category => (
                <TableRow key={category}>
                  <TableCell className="font-medium">{category}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      {groupedByCategory[category].map(exp => {
                        if (exp.grade < 3) return null;
                        const badgeContent = (
                          <Badge 
                            key={exp.id} 
                            variant={exp.grade === 5 ? "outline" : "secondary"}
                            className={cn(
                              "inline-flex items-center gap-2 px-2.5 py-1 whitespace-nowrap text-xs",
                              isManager && "cursor-pointer hover:ring-2 hover:ring-primary/50",
                              exp.grade === 5 && "bg-primary/10 border-primary/20 text-primary"
                            )}
                          >
                            {exp.grade === 5 && (
                              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3 h-3 text-primary">
                                <path fillRule="evenodd" d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.007 5.404.433c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.433 2.082-5.006z" clipRule="evenodd" />
                              </svg>
                            )}
                            <span className="font-medium max-w-[150px] truncate" title={exp.displayName}>
                              {exp.displayName}
                            </span>
                          </Badge>
                        );
                        if (isManager) {
                          return (
                            <button key={exp.id} onClick={() => setEditingExpertise(exp)}>
                              {badgeContent}
                            </button>
                          );
                        }
                        return badgeContent;
                      })}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="py-8 text-center text-muted-foreground">
          Aucune expertise trouvée
        </div>
      )}

      {/* Sectors Section */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold">Secteurs d'activité</h2>
        {sectorExpertises.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {sectorExpertises.map((exp: any) => {
              const badgeContent = (
                <Badge 
                  key={exp.id} 
                  variant={exp.grade === 5 ? "outline" : "secondary"}
                  className={cn(
                    "inline-flex items-center gap-2 px-2.5 py-1 whitespace-nowrap text-xs",
                    isManager && "cursor-pointer hover:ring-2 hover:ring-primary/50",
                    exp.grade === 5 && "bg-primary/10 border-primary/20 text-primary"
                  )}
                >
                  {exp.grade === 5 && (
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3 h-3 text-primary">
                      <path fillRule="evenodd" d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.007 5.404.433c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.433 2.082-5.006z" clipRule="evenodd" />
                    </svg>
                  )}
                  <span className="font-medium max-w-[120px] truncate" title={exp.displayName}>
                    {exp.displayName}
                  </span>
                </Badge>
              );
              if (isManager) {
                return (
                  <button key={exp.id} onClick={() => setEditingExpertise(exp)}>
                    {badgeContent}
                  </button>
                );
              }
              return badgeContent;
            })}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Aucun secteur d'activité pour ce consultant.</p>
        )}
      </div>

      {/* Missions Section */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold">Missions</h2>
        <Tabs defaultValue="ongoing" className="w-full">
          <TabsList>
            <TabsTrigger value="ongoing">Missions en cours</TabsTrigger>
            <TabsTrigger value="past">Missions passées</TabsTrigger>
          </TabsList>
          <TabsContent value="ongoing">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-4">
              {loadingMissions ? (
                <p>Chargement...</p>
              ) : paginatedOngoingMissions.length > 0 ? (
                paginatedOngoingMissions.map(mission => (
                  <Card key={mission.id} onClick={() => onMissionSelect(mission)} className="cursor-pointer hover:shadow-lg transition-shadow">
                    <CardHeader>
                      <CardTitle className="text-base">{mission.label}</CardTitle>
                      <CardDescription>{mission.clients?.name || 'Client non spécifié'}</CardDescription>
                    </CardHeader>
                  </Card>
                ))
              ) : (
                <p className="col-span-3 text-sm text-muted-foreground">Aucune mission en cours.</p>
              )}
            </div>
            {ongoingMissions.length > MISSIONS_PER_PAGE && (
              <div className="flex justify-center items-center gap-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setOngoingPage(p => Math.max(1, p - 1))}
                  disabled={ongoingPage === 1}
                >
                  Précédent
                </Button>
                <span className="text-sm text-muted-foreground">
                  Page {ongoingPage} sur {Math.ceil(ongoingMissions.length / MISSIONS_PER_PAGE)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setOngoingPage(p => Math.min(Math.ceil(ongoingMissions.length / MISSIONS_PER_PAGE), p + 1))}
                  disabled={ongoingPage === Math.ceil(ongoingMissions.length / MISSIONS_PER_PAGE)}
                >
                  Suivant
                </Button>
              </div>
            )}
          </TabsContent>
          <TabsContent value="past">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-4">
              {loadingMissions ? (
                <p>Chargement...</p>
              ) : paginatedPastMissions.length > 0 ? (
                paginatedPastMissions.map(mission => (
                  <Card key={mission.id} onClick={() => onMissionSelect(mission)} className="cursor-pointer hover:shadow-lg transition-shadow">
                    <CardHeader>
                      <CardTitle className="text-base">{mission.label}</CardTitle>
                      <CardDescription>{mission.clients?.name || 'Client non spécifié'}</CardDescription>
                    </CardHeader>
                  </Card>
                ))
              ) : (
                <p className="col-span-3 text-sm text-muted-foreground">Aucune mission passée.</p>
              )}
            </div>
            {pastMissions.length > MISSIONS_PER_PAGE && (
              <div className="flex justify-center items-center gap-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPastPage(p => Math.max(1, p - 1))}
                  disabled={pastPage === 1}
                >
                  Précédent
                </Button>
                <span className="text-sm text-muted-foreground">
                  Page {pastPage} sur {Math.ceil(pastMissions.length / MISSIONS_PER_PAGE)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPastPage(p => Math.min(Math.ceil(pastMissions.length / MISSIONS_PER_PAGE), p + 1))}
                  disabled={pastPage === Math.ceil(pastMissions.length / MISSIONS_PER_PAGE)}
                >
                  Suivant
                </Button>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Referenced Resources Section */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold">Ressources</h2>
        {loadingReferencedResources ? (
          <p>Chargement des ressources...</p>
        ) : referencedResources.length > 0 ? (
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nom</TableHead>
                  <TableHead>Mission</TableHead>
                  <TableHead>Description</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {referencedResources.map(resource => (
                  <TableRow key={resource.id}>
                    <TableCell>
                      <a href={resource.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                        {resource.name}
                      </a>
                    </TableCell>
                    <TableCell>{resource.missionName || 'N/A'}</TableCell>
                    <TableCell>{resource.description || 'N/A'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Aucune ressource où ce consultant est référent.</p>
        )}
      </div>

      <AddExpertiseForManagedDialog 
        open={isAddExpertiseDialogOpen}
        onOpenChange={setIsAddExpertiseDialogOpen}
        profile={profile}
        onSaveSuccess={(updatedFields) => {
          setProfile(prev => ({ ...prev, ...updatedFields }));
        }}
      />
      <EditExpertiseGradeDialog
        open={!!editingExpertise}
        onOpenChange={() => setEditingExpertise(null)}
        profile={profile}
        expertise={editingExpertise}
        onSaveSuccess={(updatedExpertises) => {
          setProfile(prev => ({ ...prev, expertises: updatedExpertises }));
        }}
      />
    </div>
  );
} 