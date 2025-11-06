import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { MissionBasicInfo } from "./MissionBasicInfo";
import { MissionClientManager } from "./MissionClientManager";
import { MissionTypeStatus } from "./MissionTypeStatus";
import { MissionDates } from "./MissionDates";
import { MissionConsultants } from "./MissionConsultants";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";
import { 
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from "@/components/ui/dialog";
import { useEffect, useState } from "react";
import { MissionExpertisesSelector } from "./MissionExpertisesSelector";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { X } from "lucide-react";

const monthlyDaysSchema = z.object({
  month: z.string(),
  days: z.number(),
});

const formSchema = z.object({
  label: z.string().min(1, "Le libellé est requis"),
  type: z.enum(["internal", "billable"], {
    required_error: "Le type est requis",
  }),
  client_id: z.string().uuid("Le client est requis").optional().nullable(),
  manager_id: z.string().uuid("Le manager est requis"),
  responsable_id: z.string().uuid("Le responsable est requis").optional().nullable(),
  status: z.enum(["pipeline", "signed", "completed"], {
    required_error: "Le statut est requis",
  }),
  start_date: z.string().min(1, "La date de début est requise"),
  end_date: z.string().min(1, "La date de fin est requise"),
  consultants: z.array(z.string().uuid()).default([]),
  consultant_days: z.record(z.string(), z.array(monthlyDaysSchema)).default({}),
  consultant_tjm: z.record(z.string(), z.number()).default({}),
}).superRefine((data, ctx) => {
  if (data.type === 'billable' && !data.client_id) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Le client est requis pour une mission refacturable",
      path: ["client_id"],
    });
  }
  
  // Vérification que les dates sont dans la même année
  if (data.start_date && data.end_date) {
    const startYear = new Date(data.start_date).getFullYear();
    const endYear = new Date(data.end_date).getFullYear();
    
    if (startYear !== endYear) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "La date de fin doit être dans la même année que la date de début",
        path: ["end_date"],
      });
    }
  }
});

export type MissionFormValues = z.infer<typeof formSchema>;

interface Props {
  onSuccess: (() => void) | null;
  onClose: () => void;
  mission?: any;
  open: boolean;
}

interface MissionConsultant {
  consultant_id: string;
  monthly_days?: any[];
}

interface Mission {
  id: string;
  label: string;
  client_id: string;
  manager_id: string;
  type: 'internal' | 'billable';
  status: 'pipeline' | 'signed' | 'completed';
  start_date: string;
  end_date: string;
  mission_consultants?: MissionConsultant[];
}

// Helper function to calculate revenue
const calculateRevenue = (days: any[], tjm: number) => {
  return days.reduce((sum, month) => sum + (month.days || 0), 0) * tjm;
};

function generateMonthOptions() {
  const currentYear = new Date().getFullYear();
  const months = [
    'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
    'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'
  ];
  
  const options = [];
  
  // Current year months
  months.forEach((month, index) => {
    options.push({
      label: `${month} ${currentYear}`,
      value: `${currentYear}-${String(index + 1).padStart(2, '0')}`
    });
  });
  
  // Next year months
  months.forEach((month, index) => {
    options.push({
      label: `${month} ${currentYear + 1}`,
      value: `${currentYear + 1}-${String(index + 1).padStart(2, '0')}`
    });
  });
  
  return options;
}

function ConsultantExpertiseSelector({ consultants, expertises, value, onChange }) {
  const [selectedConsultant, setSelectedConsultant] = useState(consultants[0]?.id || "");
  const [pole, setPole] = useState("");
  const [category, setCategory] = useState("");
  const [subcategory, setSubcategory] = useState("");

  useEffect(() => {
    if (consultants.length > 0 && !consultants.some(c => c.id === selectedConsultant)) {
      setSelectedConsultant(consultants[0].id);
    }
  }, [consultants, selectedConsultant]);

  useEffect(() => {
    const consultant = consultants.find((c: any) => c.id === selectedConsultant);
    if (consultant && typeof consultant.team === 'string' && consultant.team.toLowerCase() !== 'transverse') {
      const poleMatch = Array.from(new Set(expertises.map(e => e.pole as string))).find(
        p => typeof p === 'string' && p.toLowerCase() === consultant.team.toLowerCase()
      );
      if (poleMatch) setPole(poleMatch as string);
      else setPole("");
    } else {
      setPole("");
    }
    setCategory("");
    setSubcategory("");
  }, [selectedConsultant, consultants, expertises]);

  const poles = Array.from(new Set(expertises.map(e => e.pole as string)));
  const categories = pole ? Array.from(new Set(expertises.filter(e => e.pole === pole).map(e => e.category as string))) : [];
  const subcategories = pole && category ? Array.from(new Set(expertises.filter(e => e.pole === pole && e.category === category).map(e => e.subcategory as string))) : [];

  const selectedExpertise = expertises.find(e => e.pole === pole && e.category === category && e.subcategory === subcategory);

  const handleAdd = () => {
    if (!selectedConsultant || !selectedExpertise) return;
    const current = value[selectedConsultant] || [];
    if (!current.includes(selectedExpertise.id)) {
      onChange({
        ...value,
        [selectedConsultant]: [...current, selectedExpertise.id]
      });
    }
    setSubcategory("");
  };

  const handleRemove = (expertiseId: string) => {
    onChange({
      ...value,
      [selectedConsultant]: (value[selectedConsultant] || []).filter(id => id !== expertiseId)
    });
  };

  const tags = selectedConsultant ? (value[selectedConsultant] || []).map((id: string) => {
    const exp = expertises.find((e: any) => e.id === id);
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
    <div className="space-y-6">
      <div className="mb-4">
        <Label className="font-semibold">Consultant</Label>
        <div className="flex flex-wrap gap-2 mt-2">
          {consultants.map((c: any) => (
            <Button
              key={c.id}
              type="button"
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
                      <Button key={p} type="button" variant={pole === p ? 'secondary' : 'outline'} size="sm" onClick={() => { setPole(p); setCategory(""); setSubcategory(""); }}>{p}</Button>
                    ))}
                  </div>
                </div>
                {pole && (
                  <div>
                    <Label className="font-medium text-sm mb-1">Catégorie</Label>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {categories.map((c: string) => (
                        <Button key={c} type="button" variant={category === c ? 'secondary' : 'outline'} size="sm" onClick={() => { setCategory(c); setSubcategory(""); }}>{c}</Button>
                      ))}
                    </div>
                  </div>
                )}
                {pole && category && (
                  <div>
                    <Label className="font-medium text-sm mb-1">Sous-catégorie</Label>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {subcategories.map((s: string) => (
                        <Button key={s} type="button" variant={subcategory === s ? 'secondary' : 'outline'} size="sm" onClick={() => setSubcategory(s)}>{s}</Button>
                      ))}
                    </div>
                  </div>
                )}
            </CardContent>
            <CardFooter>
                {selectedExpertise && !(value[selectedConsultant] || []).includes(selectedExpertise.id) && (
                    <Button type="button" onClick={handleAdd}>Ajouter cette expertise</Button>
                )}
            </CardFooter>
        </Card>
      )}

      {selectedConsultant && (
          <Card>
              <CardHeader>
                  <CardTitle>Expertises pour {consultants.find(c => c.id === selectedConsultant)?.full_name}</CardTitle>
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
    </div>
  );
}

export function CreateMissionForm({ onSuccess, onClose, mission, open }: Props) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [step, setStep] = useState(1);
  const [selectedExpertises, setSelectedExpertises] = useState<string[]>([]);
  const [expertises, setExpertises] = useState<any[]>([]);
  const [loadingExpertises, setLoadingExpertises] = useState(false);
  const [consultantExpertises, setConsultantExpertises] = useState<{ [consultantId: string]: string[] }>({});

  // Charger la liste complète des consultants (id, full_name, team)
  const { data: allConsultants = [], isLoading: loadingConsultants } = useQuery({
    queryKey: ["profiles-full"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select(`id, full_name, team`)
        .order('full_name');
      if (error) throw error;
      return data || [];
    },
  });

  const form = useForm<MissionFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      label: mission?.label || "",
      type: mission?.type || "billable",
      client_id: mission?.client_id || null,
      manager_id: mission?.manager_id || "",
      responsable_id: mission?.responsable_id || null,
      status: mission?.status || "pipeline",
      start_date: mission?.start_date || "",
      end_date: mission?.end_date || "",
      consultants: Array.isArray(mission?.mission_consultants) 
        ? mission.mission_consultants
            .filter((mc: MissionConsultant) => mc?.consultant_id)
            .map((mc: MissionConsultant) => mc.consultant_id)
        : [],
      consultant_days: mission?.mission_consultants?.reduce((acc: any, mc: any) => ({
        ...acc,
        [mc.consultant_id]: mc.monthly_days || []
      }), {}) || {},
      consultant_tjm: mission?.mission_consultants?.reduce((acc: any, mc: any) => ({
        ...acc,
        [mc.consultant_id]: mc.daily_rate || 0
      }), {}) || {},
    },
    mode: "onSubmit",
  });

  // Reset form when dialog is opened with no mission (creation mode)
  useEffect(() => {
    if (open && !mission) {
      form.reset({
        label: "",
        type: "billable",
        client_id: null,
        manager_id: "",
        responsable_id: null,
        status: "pipeline",
        start_date: "",
        end_date: "",
        consultants: [],
        consultant_days: {},
        consultant_tjm: {},
      });
      setStep(1);
      setConsultantExpertises({});
      form.clearErrors();
    }
  }, [open, mission, form]);

  // Watch client_id changes to clear validation errors when a client is selected
  useEffect(() => {
    const subscription = form.watch((value, { name }) => {
      // Clear errors for any field that gets filled
      if (name && value[name]) {
        form.clearErrors(name);
      }
      
      // Special case for client_id when type is billable
      if (name === 'client_id' && value.client_id && value.type === 'billable') {
        form.clearErrors('client_id');
      }
      
      // For specific fields we know have validation
      if (name === 'manager_id' && value.manager_id) {
        form.clearErrors('manager_id');
      }
      
      if (name === 'responsable_id' && value.responsable_id) {
        form.clearErrors('responsable_id');
      }
      
      if (name === 'start_date' && value.start_date) {
        form.clearErrors('start_date');
      }
      
      if (name === 'end_date' && value.end_date) {
        form.clearErrors('end_date');
      }
      
      if (name === 'label' && value.label) {
        form.clearErrors('label');
      }
    });
    return () => subscription.unsubscribe();
  }, [form]);

  // Charger les expertises au montage de la modal
  useEffect(() => {
    if (open) {
      setLoadingExpertises(true);
      supabase
        .from('expertises')
        .select('id, pole, category, subcategory')
        .order('pole')
        .order('category')
        .order('subcategory')
        .then(({ data, error }) => {
          if (error) {
            setExpertises([]);
            toast({
              title: "Erreur",
              description: "Impossible de charger les expertises",
              variant: "destructive",
            });
          } else {
            setExpertises(data || []);
          }
          setLoadingExpertises(false);
        });
    }
  }, [open, toast]);

  function handleNextStep() {
    // TODO: Ajouter la validation de l'étape courante si besoin
    setStep((prev) => Math.min(prev + 1, 3));
  }

  function handlePrevStep() {
    setStep((prev) => Math.max(prev - 1, 1));
  }

  // Vérifie si l'étape 1 est valide
  function isStep1Valid() {
    const values = form.getValues();
    if (!values.label || !values.manager_id) return false;
    if (values.type === 'billable' && !values.client_id) return false;
    return true;
  }

  async function onSubmit(values: MissionFormValues) {
    console.log("SUBMIT VALUES", values, consultantExpertises);
    
    // Vérifier si des mois sont en dehors de l'année de la mission
    const startYear = new Date(values.start_date).getFullYear();
    let hasMonthsOutsideYear = false;
    
    for (const consultantId of values.consultants) {
      const monthlyDays = values.consultant_days[consultantId] || [];
      for (const monthData of monthlyDays) {
        const monthYear = new Date(monthData.month + "-01").getFullYear();
        if (monthYear !== startYear) {
          hasMonthsOutsideYear = true;
          break;
        }
      }
      if (hasMonthsOutsideYear) break;
    }
    
    // Afficher un avertissement si des mois sont en dehors de l'année
    if (hasMonthsOutsideYear) {
      const confirm = window.confirm(
        `Attention : certaines périodes sont en dehors de l'année ${startYear} de la mission. Voulez-vous continuer quand même ?`
      );
      if (!confirm) return;
    }
    
    try {
      // 1. Calcul du budget total
      const totalBudget = values.consultants.reduce((sum, consultantId) => {
        const days = values.consultant_days[consultantId] || [];
        const tjm = values.consultant_tjm[consultantId] || 0;
        return sum + calculateRevenue(days, tjm);
      }, 0);

      let pipelineBudget = 0;
      let signedBudget = 0;
      if (values.status === 'pipeline') {
        pipelineBudget = totalBudget;
      } else if (values.status === 'signed' || values.status === 'completed') {
        signedBudget = totalBudget;
      }

      // 2. Création de la mission
      const { data: newMission, error: missionError } = await supabase
        .from("missions")
        .insert({
          label: values.label,
          client_id: values.type === 'internal' ? null : values.client_id,
          manager_id: values.manager_id,
          responsable_id: values.responsable_id,
          type: values.type,
          status: values.status,
          start_date: values.start_date,
          end_date: values.end_date,
          pipeline_budget: pipelineBudget,
          signed_budget: signedBudget,
          total_budget: totalBudget
        })
        .select()
        .single();

      if (missionError || !newMission) {
        throw missionError || new Error("Erreur lors de la création de la mission");
      }

      // 3. Ajout des consultants
      if (values.consultants.length > 0) {
        const consultantInserts = values.consultants.map(consultant_id => {
          const revenue = calculateRevenue(
            values.consultant_days[consultant_id] || [],
            values.consultant_tjm[consultant_id] || 0
          );
          const year = values.start_date ? new Date(values.start_date).getFullYear() : new Date().getFullYear();
          return {
            mission_id: newMission.id,
            consultant_id,
            monthly_days: values.consultant_days[consultant_id] || [],
            daily_rate: values.consultant_tjm[consultant_id] || 0,
            revenue: revenue,
            year: year,
            status: values.status
          };
        });
        const { error: consultantsError } = await supabase
          .from("mission_consultants")
          .insert(consultantInserts);
        if (consultantsError) throw consultantsError;
      }

      // 4. Ajout des expertises (mission_expertises) liées aux consultants
      const expertiseInserts = [];
      for (const consultantId of Object.keys(consultantExpertises)) {
        for (const expertiseId of consultantExpertises[consultantId] || []) {
          expertiseInserts.push({
            mission_id: newMission.id,
            expertise_id: expertiseId,
            consultant_id: consultantId
          });
        }
      }
      if (expertiseInserts.length > 0) {
        const { error: expertisesError } = await supabase
          .from("mission_expertises")
          .insert(expertiseInserts);
        if (expertisesError) throw expertisesError;
      }

      await queryClient.invalidateQueries({ queryKey: ["missions"] });

      toast({
        title: "Succès",
        description: "Mission créée avec succès",
      });

      if (onSuccess) onSuccess();
    } catch (error) {
      console.error('Error submitting form:', error);
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors de la création de la mission",
        variant: "destructive",
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{mission ? "Modifier la mission" : "Créer une nouvelle mission"}</DialogTitle>
          <div className="text-muted-foreground text-base font-medium mt-1 mb-2">
            {step === 1 && "Étape 1/3 — Informations principales"}
            {step === 2 && "Étape 2/3 — Consultants"}
            {step === 3 && "Étape 3/3 — Expertises"}
          </div>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {step === 1 && (
              <>
                {/* Étape 1 : Infos principales */}
                <MissionBasicInfo form={form} />
                <MissionTypeStatus form={form} />
                <MissionClientManager form={form} />
                <MissionDates form={form} />
              </>
            )}
            {step === 2 && (
              <>
                {/* Étape 2 : Consultants */}
                {form.watch('start_date') && form.watch('end_date') ? (
                  <>
                    <MissionConsultants form={form} />
                    {form.watch('consultants')?.length === 0 && (
                      <div className="mt-4 text-center text-muted-foreground text-sm">
                        Aucun consultant ajouté pour l'instant.
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-sm text-muted-foreground">Veuillez d'abord renseigner les dates de début et de fin.</div>
                )}
              </>
            )}
            {step === 3 && (
              <>
                {/* Étape 3 : Sélecteur d'expertises par consultant */}
                {loadingExpertises || loadingConsultants ? (
                  <div className="text-center text-muted-foreground py-8">Chargement des expertises...</div>
                ) : (
                  <ConsultantExpertiseSelector
                    consultants={form.watch('consultants').map((id: string) => {
                      const c = allConsultants.find((c: any) => c.id === id);
                      return c ? { id: c.id, full_name: c.full_name, team: c.team || "" } : { id, full_name: id, team: "" };
                    })}
                    expertises={expertises}
                    value={consultantExpertises}
                    onChange={setConsultantExpertises}
                  />
                )}
              </>
            )}
            <DialogFooter className="pt-4">
              {step > 1 && (
                <Button type="button" variant="outline" onClick={handlePrevStep}>
                  Précédent
                </Button>
              )}
              {step < 3 && (
                <Button type="button" onClick={handleNextStep} disabled={step === 1 && !isStep1Valid()}>
                  Suivant
                </Button>
              )}
              {step === 3 && (
                <Button type="submit">
                  {mission ? "Mettre à jour" : "Créer"} la mission
                </Button>
              )}
              {step === 1 && (
                <Button type="button" variant="outline" onClick={onClose}>
                  Annuler
                </Button>
              )}
            </DialogFooter>
            {/* Affichage des erreurs de validation */}
            {Object.keys(form.formState.errors).length > 0 && (
              <div className="mt-2 text-red-600 text-sm">
                <div>Erreurs de validation :</div>
                <ul className="list-disc ml-5">
                  {Object.entries(form.formState.errors).map(([field, error]) => (
                    <li key={field}>{field} : {error?.message?.toString() || 'Erreur'}</li>
                  ))}
                </ul>
              </div>
            )}
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}