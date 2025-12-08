import { useQuery } from "@tanstack/react-query";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { supabase } from "@/integrations/supabase/client";
import { UseFormReturn } from "react-hook-form";
import { MissionFormValues } from "./CreateMissionForm";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2, Check, ChevronsUpDown, AlertCircle } from "lucide-react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import React from "react";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/use-toast";
import { getTJM, YearlyRates } from "@/lib/rates";

interface Props {
  form: UseFormReturn<MissionFormValues>;
}

interface Profile {
  id: string;
  full_name: string;
  tjm?: YearlyRates | null;
}

export function MissionConsultants({ form }: Props) {
  // UI states
  const [consultantOpen, setConsultantOpen] = React.useState(false);
  const [consultantSearch, setConsultantSearch] = React.useState("");
  const consultantDropdownRef = React.useRef<HTMLDivElement>(null);
  
  // Event listener for clicks outside the dropdown
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (consultantDropdownRef.current && !consultantDropdownRef.current.contains(event.target as Node)) {
        setConsultantOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Fetch all profiles exactly like in MissionClientManager
  const { data: roleUsers = [], isLoading } = useQuery({
    queryKey: ["profiles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select(`
          id,
          full_name,
          tjm
        `)
        .order('full_name');
      
      if (error) throw error;
      return data || [];
    },
  });

  // Create profiles memo like in MissionClientManager
  const profiles = React.useMemo<Profile[]>(() => 
    roleUsers.map(profile => ({
      id: profile.id,
      full_name: profile.full_name || 'Utilisateur sans nom',
      tjm: profile.tjm as YearlyRates | null
    })),
    [roleUsers]
  );

  const selectedConsultants = form.watch('consultants') || [];
  const consultantDays = form.watch('consultant_days') || {};
  const consultantTjm = form.watch('consultant_tjm') || {};

  // Get mission start and end dates
  const startDate = new Date(form.watch('start_date'));
  const endDate = new Date(form.watch('end_date'));

  // Generate array of months for a wider range (current year and next year)
  const months = React.useMemo(() => {
    const months = [];
    const currentYear = new Date().getFullYear();
    
    // Générer les mois pour l'année courante et les deux années suivantes
    for (let year = currentYear - 1; year <= currentYear + 2; year++) {
      for (let month = 1; month <= 12; month++) {
        const date = new Date(year, month - 1, 1);
        months.push({
          value: format(date, 'yyyy-MM'),
          label: format(date, 'MMMM yyyy', { locale: fr })
        });
      }
    }
    return months;
  }, []);

  const addConsultant = (consultantId: string) => {
    if (!selectedConsultants.includes(consultantId)) {
      const consultant = profiles.find(c => c.id === consultantId);
      // Get TJM for the mission's start year
      const missionYear = startDate.getFullYear().toString();
      const tjmForYear = getTJM(consultant?.tjm, missionYear);
      form.setValue('consultants', [...selectedConsultants, consultantId]);
      form.setValue(`consultant_tjm.${consultantId}`, tjmForYear);
      
      // Ajouter uniquement le premier mois de la mission
      const monthlyDays = [
        {
          month: format(startDate, 'yyyy-MM'),
          days: 0
        }
      ];
      
      form.setValue(`consultant_days.${consultantId}`, monthlyDays);
    }
  };

  const removeConsultant = (consultantId: string) => {
    form.setValue('consultants', selectedConsultants.filter(id => id !== consultantId));
    const newConsultantDays = { ...consultantDays };
    delete newConsultantDays[consultantId];
    form.setValue('consultant_days', newConsultantDays);
  };

  const addMonthlyDays = (consultantId: string) => {
    const currentDays = consultantDays[consultantId] || [];
    const missionYear = startDate.getFullYear();
    
    // Si aucun mois n'existe encore, utiliser le mois de début
    if (currentDays.length === 0) {
      form.setValue(`consultant_days.${consultantId}`, [
        { month: format(startDate, 'yyyy-MM'), days: 0 }
      ]);
      return;
    }
    
    // Trouver le dernier mois dans les allocations existantes
    const sortedMonths = [...currentDays].sort((a, b) => 
      new Date(b.month).getTime() - new Date(a.month).getTime()
    );
    const latestMonth = sortedMonths[0].month;
    
    // Vérifier que le mois est valide
    if (!latestMonth || !latestMonth.match(/^\d{4}-\d{2}$/)) {
      // Si le format n'est pas valide, utiliser le mois de début de la mission
      form.setValue(`consultant_days.${consultantId}`, [
        ...currentDays,
        { month: format(startDate, 'yyyy-MM'), days: 0 }
      ]);
      return;
    }
    
    // Analyser le dernier mois pour obtenir l'année et le mois
    const [latestYear, latestMonthNum] = latestMonth.split('-').map(Number);
    
    // Calculer le mois suivant
    let nextYear = latestYear;
    let nextMonth = latestMonthNum + 1;
    
    // Gérer le passage à l'année suivante
    if (nextMonth > 12) {
      // Si le passage à l'année suivante nous fait sortir de l'année de la mission,
      // ne pas ajouter de nouveau mois et afficher un toast
      if (nextYear >= missionYear) {
        toast({
          title: "Restriction de période",
          description: `Vous ne pouvez pas ajouter de périodes en dehors de l'année ${missionYear} de la mission.`,
          variant: "destructive",
        });
        return;
      }
      nextMonth = 1;
      nextYear++;
    }
    
    // Vérifier que le mois suivant est dans l'année de la mission
    if (nextYear !== missionYear) {
      toast({
        title: "Restriction de période",
        description: `Vous ne pouvez pas ajouter de périodes en dehors de l'année ${missionYear} de la mission.`,
        variant: "destructive",
      });
      return;
    }
    
    // Formater le mois suivant comme YYYY-MM
    const nextMonthStr = `${nextYear}-${nextMonth.toString().padStart(2, '0')}`;
    
    // Ajouter le mois suivant aux jours existants
    form.setValue(`consultant_days.${consultantId}`, [
      ...currentDays,
      { month: nextMonthStr, days: 0 }
    ]);
  };

  const removeMonthlyDays = (consultantId: string, index: number) => {
    const currentDays = consultantDays[consultantId] || [];
    form.setValue(
      `consultant_days.${consultantId}`,
      currentDays.filter((_, i) => i !== index)
    );
  };

  // Filter out already selected consultants from the options
  const availableConsultants = profiles.filter(
    c => !selectedConsultants.includes(c.id)
  );
  
  // Filter consultants based on search - use the same pattern as in MissionClientManager
  const filteredConsultants = React.useMemo(() => {
    if (!consultantSearch.trim()) return availableConsultants;
    return availableConsultants.filter(profile => 
      profile.full_name.toLowerCase().includes(consultantSearch.toLowerCase())
    );
  }, [availableConsultants, consultantSearch]);

  // Add a function to calculate revenue
  const calculateRevenue = (consultantId: string) => {
    const days = (consultantDays[consultantId] || []).reduce((sum, month) => sum + (month.days || 0), 0);
    const tjm = consultantTjm[consultantId] || 0;
    return days * tjm;
  };

  if (isLoading) {
    return <div>Chargement...</div>;
  }

  return (
    <div className="space-y-4 p-[1px]">
      <div className="space-y-2">
        <FormLabel>Consultants</FormLabel>
        <div className="relative" ref={consultantDropdownRef}>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            className="w-full justify-between border-2"
            onClick={() => setConsultantOpen(!consultantOpen)}
            disabled={isLoading || availableConsultants.length === 0}
          >
            <span>Ajouter un consultant...</span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
          
          {consultantOpen && (
            <div className="absolute z-50 mt-1 w-full rounded-md border border-gray-200 bg-white shadow-lg">
              <div className="p-2">
                <Input
                  placeholder="Rechercher un consultant..."
                  value={consultantSearch}
                  onChange={(e) => setConsultantSearch(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  className="border-gray-300"
                />
              </div>
              <div className="max-h-60 overflow-auto p-1">
                {filteredConsultants.length === 0 ? (
                  <div className="py-2 px-2 text-sm text-gray-500">
                    Aucun consultant trouvé
                  </div>
                ) : (
                  filteredConsultants.map((profile) => (
                    <div
                      key={profile.id}
                      className={cn(
                        "flex cursor-pointer items-center rounded-md px-2 py-1.5 text-sm",
                        "hover:bg-gray-100"
                      )}
                      onClick={() => {
                        addConsultant(profile.id);
                        setConsultantSearch("");
                        setConsultantOpen(false);
                      }}
                    >
                      {profile.full_name}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {selectedConsultants.map((consultantId) => {
        const consultant = profiles.find(c => c.id === consultantId);
        if (!consultant) return null;

        // Sort monthly days by date to ensure chronological order
        const consultantMonthlyDays = (consultantDays[consultantId] || []).sort((a, b) => 
          new Date(a.month).getTime() - new Date(b.month).getTime()
        );

        return (
          <div key={consultantId} className="border rounded-lg p-4 space-y-4">
            <div className="flex justify-between items-center">
              <div className="space-y-2">
                <div className="font-medium">{consultant.full_name}</div>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">TJM:</span>
                    <Input
                      type="number"
                      value={consultantTjm[consultantId] || 0}
                      onChange={(e) => form.setValue(`consultant_tjm.${consultantId}`, Number(e.target.value))}
                      className="w-24"
                    />
                  </div>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => removeConsultant(consultantId)}
                className="text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-[1fr,1fr,auto] gap-4 font-medium text-sm text-muted-foreground">
                <div>Mois</div>
                <div>Nb jours</div>
                <div></div>
              </div>

              {consultantMonthlyDays.map((monthData: any, index: number) => {
                // Vérifier si le mois est valide
                if (!monthData.month || !monthData.month.match(/^\d{4}-\d{2}$/)) {
                  // Si le mois n'est pas valide, le corriger avec le mois courant
                  const newDays = [...consultantMonthlyDays];
                  newDays[index] = {
                    ...newDays[index],
                    month: format(new Date(), 'yyyy-MM')
                  };
                  form.setValue(`consultant_days.${consultantId}`, newDays);
                  monthData.month = format(new Date(), 'yyyy-MM');
                }
                
                // Vérifier que le mois est dans l'année de la mission
                const monthDate = new Date(monthData.month + "-01");
                const monthYear = monthDate.getFullYear();
                const missionStartYear = startDate.getFullYear();
                
                // Si le mois est en dehors de l'année de la mission, le corriger automatiquement
                if (monthYear !== missionStartYear) {
                  // Trouver un mois équivalent dans l'année de la mission
                  const monthNum = monthDate.getMonth() + 1;
                  const correctedMonth = `${missionStartYear}-${monthNum.toString().padStart(2, '0')}`;
                  
                  // Mettre à jour le mois
                  const newDays = [...consultantMonthlyDays];
                  newDays[index].month = correctedMonth;
                  form.setValue(`consultant_days.${consultantId}`, newDays);
                  
                  // Mettre à jour monthData pour l'affichage actuel
                  monthData.month = correctedMonth;
                }
                
                const isOutsideYear = false; // Toujours faux maintenant car nous corrigeons automatiquement
                
                return (
                  <div key={index} className="grid grid-cols-[1fr,1fr,auto] gap-4 items-center">
                    <div className="relative">
                      <Select
                        value={monthData.month}
                        onValueChange={(value) => {
                          // Vérifier que le mois sélectionné est dans l'année de la mission
                          const selectedDate = new Date(value + "-01");
                          const selectedYear = selectedDate.getFullYear();
                          const missionYear = startDate.getFullYear();
                          
                          if (selectedYear !== missionYear) {
                            toast({
                              title: "Restriction de période",
                              description: `Vous ne pouvez pas sélectionner un mois en dehors de l'année ${missionYear} de la mission.`,
                              variant: "destructive",
                            });
                            return;
                          }
                          
                          const newDays = [...consultantMonthlyDays];
                          newDays[index].month = value;
                          form.setValue(`consultant_days.${consultantId}`, newDays);
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {months
                            .filter(month => {
                              // Ne montrer que les mois de l'année de la mission
                              const monthDate = new Date(month.value + "-01");
                              const monthYear = monthDate.getFullYear();
                              const missionYear = startDate.getFullYear();
                              return monthYear === missionYear;
                            })
                            .map((month) => (
                              <SelectItem key={month.value} value={month.value}>
                                {month.label}
                              </SelectItem>
                            ))
                          }
                        </SelectContent>
                      </Select>
                      {isOutsideYear && (
                        <div className="absolute -top-2 -right-2 bg-amber-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs">
                          !
                        </div>
                      )}
                    </div>

                    <Input
                      type="number"
                      step="0.5"
                      value={monthData.days}
                      onChange={(e) => {
                        // Accepter les valeurs décimales (0.5)
                        let value = e.target.value;
                        // Remplacer la virgule par un point si nécessaire
                        value = value.replace(',', '.');
                        const newDays = [...consultantMonthlyDays];
                        newDays[index].days = parseFloat(value) || 0;
                        form.setValue(`consultant_days.${consultantId}`, newDays);
                      }}
                      placeholder="Nombre de jours"
                    />

                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeMonthlyDays(consultantId, index)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                );
              })}

              <div className="space-y-2">
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addMonthlyDays(consultantId)}
                    className="mt-2"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Ajouter une période
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const currentDays = consultantDays[consultantId] || [];
                      const existingMonths = new Set(currentDays.map(day => day.month));
                      const missionYear = startDate.getFullYear();
                      
                      // Générer uniquement les mois de l'année de la mission
                      const allMonths = [];
                      
                      // Parcourir tous les mois de l'année de la mission (janvier à décembre)
                      for (let month = 1; month <= 12; month++) {
                        const monthDate = new Date(missionYear, month - 1, 1);
                        const monthStr = format(monthDate, 'yyyy-MM');
                        
                        // Ajouter seulement si le mois n'existe pas déjà
                        if (!existingMonths.has(monthStr)) {
                          allMonths.push({
                            month: monthStr,
                            days: 0
                          });
                        }
                      }
                      
                      // Ajouter tous les mois manquants de l'année
                      form.setValue(`consultant_days.${consultantId}`, [
                        ...currentDays,
                        ...allMonths
                      ]);
                    }}
                    className="mt-2"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Ajouter tous les mois de {startDate.getFullYear()}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}