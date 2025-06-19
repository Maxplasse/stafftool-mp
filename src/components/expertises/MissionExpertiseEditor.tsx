import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useEffect, useState } from "react";

export function MissionExpertiseEditor({ mission, onSaved }: { mission: { id: string }, onSaved?: () => void }) {
    const { toast } = useToast();
    const queryClient = useQueryClient();

    const { data: allExpertises = [], isLoading: loadingExpertises } = useQuery({
        queryKey: ['expertises-all'],
        queryFn: async () => {
            const { data, error } = await supabase.from('expertises').select('*').order('pole').order('category').order('subcategory');
            if (error) throw error;
            return data;
        }
    });

    const { data: missionConsultants = [], isLoading: loadingConsultants } = useQuery({
        queryKey: ['mission-consultants-for-expertises', mission.id],
        queryFn: async () => {
            const { data, error } = await supabase
                .from('mission_consultants')
                .select(`
                    consultant_id,
                    consultant:profiles!consultant_id (
                        id,
                        full_name,
                        team
                    )
                `)
                .eq('mission_id', mission.id);

            if (error) throw error;
            return data.map((mc: any) => {
                let consultant: any = mc.consultant;
                if (Array.isArray(consultant)) {
                    consultant = consultant.length > 0 ? consultant[0] : { id: '', full_name: '', team: '' };
                }
                return {
                    id: consultant.id,
                    full_name: consultant.full_name,
                    team: consultant.team
                };
            });
        }
    });

    const { data: existingMissionExpertises = [], refetch: refetchMissionExpertises } = useQuery({
        queryKey: ['mission-expertises', mission.id],
        queryFn: async () => {
            const { data, error } = await supabase
                .from('mission_expertises')
                .select('expertise_id, consultant_id')
                .eq('mission_id', mission.id);
            if (error) throw error;
            return data;
        }
    });

    const [consultantExpertises, setConsultantExpertises] = useState<{ [consultantId: string]: string[] }>({});

    useEffect(() => {
        if (existingMissionExpertises && existingMissionExpertises.length > 0) {
            const mapping = existingMissionExpertises.reduce((acc: any, me) => {
                acc[me.consultant_id] = [...(acc[me.consultant_id] || []), me.expertise_id];
                return acc;
            }, {});
            setConsultantExpertises(mapping);
        } else if (Object.keys(consultantExpertises).length > 0) {
            setConsultantExpertises({});
        }
    }, [existingMissionExpertises]);

    const [selectedConsultant, setSelectedConsultant] = useState<string | null>(null);

    useEffect(() => {
        if (
            missionConsultants.length > 0 &&
            (selectedConsultant === null || !missionConsultants.some((c: any) => c.id === selectedConsultant))
        ) {
            setSelectedConsultant(missionConsultants[0].id);
        }
    }, [missionConsultants]);

    const [pole, setPole] = useState("");
    const [category, setCategory] = useState("");
    const [subcategory, setSubcategory] = useState("");

    useEffect(() => {
        const consultant = missionConsultants.find((c: any) => c.id === selectedConsultant);
        if (consultant && typeof consultant.team === 'string' && consultant.team.toLowerCase() !== 'transverse') {
            const poleMatch = Array.from(new Set(allExpertises.map(e => e.pole as string))).find(
                p => typeof p === 'string' && p.toLowerCase() === consultant.team.toLowerCase()
            );
            if (poleMatch) setPole(poleMatch as string);
            else setPole("");
        } else {
            setPole("");
        }
        setCategory("");
        setSubcategory("");
    }, [selectedConsultant, missionConsultants, allExpertises]);

    const poles = Array.from(new Set(allExpertises.map(e => e.pole as string)));
    const categories = pole ? Array.from(new Set(allExpertises.filter(e => e.pole === pole).map(e => e.category as string))) : [];
    const subcategories = pole && category ? Array.from(new Set(allExpertises.filter(e => e.pole === pole && e.category === category).map(e => e.subcategory as string))) : [];

    const selectedExpertise = allExpertises.find(e => e.pole === pole && e.category === category && e.subcategory === subcategory);

    const handleAdd = () => {
        if (!selectedConsultant || !selectedExpertise) return;
        const current = consultantExpertises[selectedConsultant] || [];
        if (!current.includes(selectedExpertise.id)) {
            setConsultantExpertises({
                ...consultantExpertises,
                [selectedConsultant]: [...current, selectedExpertise.id]
            });
        }
        setSubcategory("");
    };

    const handleRemove = (expertiseId: string) => {
        if (!selectedConsultant) return;
        setConsultantExpertises({
            ...consultantExpertises,
            [selectedConsultant]: (consultantExpertises[selectedConsultant] || []).filter(id => id !== expertiseId)
        });
    };

    const handleSaveChanges = async () => {
        const initialMapping = existingMissionExpertises.reduce((acc: any, me) => {
            acc[me.consultant_id] = [...(acc[me.consultant_id] || []), me.expertise_id];
            return acc;
        }, {});

        const toDelete: { consultant_id: string, expertise_id: string }[] = [];
        const toAdd: { mission_id: string, consultant_id: string, expertise_id: string }[] = [];

        const allConsultantIds = new Set([...Object.keys(initialMapping), ...Object.keys(consultantExpertises)]);

        allConsultantIds.forEach((consultantId: string) => {
            const initialExpertiseIds = new Set(initialMapping[consultantId] || []);
            const currentExpertiseIds = new Set(consultantExpertises[consultantId] || []);

            initialExpertiseIds.forEach((expertiseId: string) => {
                if (!currentExpertiseIds.has(expertiseId)) {
                    toDelete.push({ consultant_id: consultantId, expertise_id: expertiseId });
                }
            });

            currentExpertiseIds.forEach(expertiseId => {
                if (!initialExpertiseIds.has(expertiseId)) {
                    toAdd.push({ mission_id: mission.id, consultant_id: consultantId, expertise_id: expertiseId });
                }
            });
        });

        let hasError = false;
        if (toDelete.length > 0) {
            for (const del of toDelete) {
                const { error } = await supabase
                    .from('mission_expertises')
                    .delete()
                    .eq('mission_id', mission.id)
                    .eq('consultant_id', del.consultant_id)
                    .eq('expertise_id', del.expertise_id);
                if (error) {
                    hasError = true;
                    console.error("Error deleting expertises", error);
                    toast({ title: "Erreur", description: "Impossible de supprimer les expertises.", variant: "destructive" });
                }

            }
        }

        if (toAdd.length > 0) {
            const { error } = await supabase.from('mission_expertises').insert(toAdd);
            if (error) {
                hasError = true;
                console.error("Error adding expertises", error);
                toast({ title: "Erreur", description: "Impossible d'ajouter les expertises.", variant: "destructive" });
            }
        }

        if (!hasError) {
            toast({ title: "Succès", description: "Les expertises ont été mises à jour." });
            await refetchMissionExpertises();
            queryClient.invalidateQueries({queryKey: ['missionDetails', mission.id]});
            if(onSaved) onSaved();
        }
    };

    if (loadingExpertises || loadingConsultants) {
        return <div className="text-center p-8">Chargement des données...</div>;
    }

    if (missionConsultants.length === 0) {
        return <div className="text-center p-8 text-muted-foreground">Aucun consultant n'est assigné à cette mission.</div>;
    }

    const tags = selectedConsultant ? (consultantExpertises[selectedConsultant] || []).map((id: string) => {
        const exp = allExpertises.find((e: any) => e.id === id);
        return exp ? (
            <span key={id} className="inline-flex items-center bg-blue-100 text-blue-800 rounded-full px-3 py-1 mr-2 mb-2 text-xs font-medium">
                {exp.pole} / {exp.category} / {exp.subcategory}
                <button type="button" className="ml-2 text-blue-600 hover:text-red-600" onClick={() => handleRemove(id)}>
                    <X className="h-3 w-3" />
                </button>
            </span>
        ) : null;
    }) : [];

    return (
        <div className="space-y-6 p-1">
            <div className="mb-4">
                <Label className="font-semibold">Consultant</Label>
                <div className="flex flex-wrap gap-2 mt-2">
                    {missionConsultants.map((c: any) => (
                        <Button
                            key={c.id}
                            variant={selectedConsultant === c.id ? 'default' : 'outline'}
                            onClick={() => setSelectedConsultant(c.id)}
                        >
                            {c.full_name}
                        </Button>
                    ))}
                </div>
            </div>
            {selectedConsultant && (
                <Card>
                    <CardHeader>
                        <CardTitle>Ajouter une expertise</CardTitle>
                        <CardDescription>Sélectionnez un pôle, une catégorie puis une sous-catégorie.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div>
                            <Label className="font-medium text-sm mb-1">Pôle</Label>
                            <div className="flex flex-wrap gap-2 mt-1">
                                {poles.map((p: string) => (
                                    <Button key={p} variant={pole === p ? 'secondary' : 'outline'} size="sm" onClick={() => { setPole(p); setCategory(""); setSubcategory(""); }}>{p}</Button>
                                ))}
                            </div>
                        </div>
                        {pole && (
                            <div>
                                <Label className="font-medium text-sm mb-1">Catégorie</Label>
                                <div className="flex flex-wrap gap-2 mt-1">
                                    {categories.map((c: string) => (
                                        <Button key={c} variant={category === c ? 'secondary' : 'outline'} size="sm" onClick={() => { setCategory(c); setSubcategory(""); }}>{c}</Button>
                                    ))}
                                </div>
                            </div>
                        )}
                        {pole && category && (
                            <div>
                                <Label className="font-medium text-sm mb-1">Sous-catégorie</Label>
                                <div className="flex flex-wrap gap-2 mt-1">
                                    {subcategories.map((s: string) => (
                                        <Button key={s} variant={subcategory === s ? 'secondary' : 'outline'} size="sm" onClick={() => setSubcategory(s)}>{s}</Button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </CardContent>
                    <CardFooter>
                        {selectedExpertise && !(consultantExpertises[selectedConsultant] || []).includes(selectedExpertise.id) && (
                            <Button onClick={handleAdd}>Ajouter cette expertise</Button>
                        )}
                    </CardFooter>
                </Card>
            )}
            {selectedConsultant && (
                <Card>
                    <CardHeader>
                        <CardTitle>Expertises pour {missionConsultants.find((c: any) => c.id === selectedConsultant)?.full_name}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {tags.length > 0 ? (
                            <div className="flex flex-wrap gap-2">
                                {tags}
                            </div>
                        ) : (
                            <p className="text-sm text-muted-foreground">Aucune expertise ajoutée pour ce consultant.</p>
                        )}
                    </CardContent>
                </Card>
            )}
            <div className="flex justify-end pt-4">
                <Button onClick={handleSaveChanges}>Enregistrer les modifications</Button>
            </div>
        </div>
    );
} 