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
import { Plus, Trash2, Check, ChevronsUpDown } from "lucide-react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import React from "react";
import { cn } from "@/lib/utils";

interface Props {
  form: UseFormReturn<MissionFormValues>;
}

interface Profile {
  id: string;
  full_name: string;
  tjm?: number;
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
      tjm: profile.tjm || 0
    })),
    [roleUsers]
  );

  const selectedConsultants = form.watch('consultants') || [];
  const consultantDays = form.watch('consultant_days') || {};
  const consultantTjm = form.watch('consultant_tjm') || {};

  // Get mission start and end dates
  const startDate = new Date(form.watch('start_date'));
  const endDate = new Date(form.watch('end_date'));

  // Generate array of months between start and end date
  const months = React.useMemo(() => {
    const months = [];
    const currentDate = new Date(startDate);
    
    while (currentDate <= endDate) {
      months.push({
        value: format(currentDate, 'yyyy-MM'),
        label: format(currentDate, 'MMMM yyyy', { locale: fr })
      });
      currentDate.setMonth(currentDate.getMonth() + 1);
    }
    return months;
  }, [startDate, endDate]);

  const addConsultant = (consultantId: string) => {
    if (!selectedConsultants.includes(consultantId)) {
      const consultant = profiles.find(c => c.id === consultantId);
      form.setValue('consultants', [...selectedConsultants, consultantId]);
      form.setValue(`consultant_tjm.${consultantId}`, consultant?.tjm || 0);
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
    
    // If no months exist yet, use the start date
    if (currentDays.length === 0) {
      form.setValue(`consultant_days.${consultantId}`, [
        { month: format(startDate, 'yyyy-MM'), days: 0 }
      ]);
      return;
    }
    
    // Find the latest month in the existing allocations
    const sortedMonths = [...currentDays].sort((a, b) => 
      new Date(b.month).getTime() - new Date(a.month).getTime()
    );
    const latestMonth = sortedMonths[0].month;
    
    // Parse the latest month to get the year and month
    const [latestYear, latestMonthNum] = latestMonth.split('-').map(Number);
    
    // Calculate the next month
    let nextYear = latestYear;
    let nextMonth = latestMonthNum + 1;
    
    // Handle year rollover
    if (nextMonth > 12) {
      nextMonth = 1;
      nextYear++;
    }
    
    // Format the next month as YYYY-MM
    const nextMonthStr = `${nextYear}-${nextMonth.toString().padStart(2, '0')}`;
    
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

        const consultantMonthlyDays = consultantDays[consultantId] || [];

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

              {consultantMonthlyDays.map((monthData: any, index: number) => (
                <div key={index} className="grid grid-cols-[1fr,1fr,auto] gap-4 items-center">
                  <Select
                    value={monthData.month}
                    onValueChange={(value) => {
                      const newDays = [...consultantMonthlyDays];
                      newDays[index].month = value;
                      form.setValue(`consultant_days.${consultantId}`, newDays);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {months.map((month) => (
                        <SelectItem key={month.value} value={month.value}>
                          {month.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Input
                    type="number"
                    value={monthData.days}
                    onChange={(e) => {
                      const newDays = [...consultantMonthlyDays];
                      newDays[index].days = parseFloat(e.target.value) || 0;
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
              ))}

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
            </div>
          </div>
        );
      })}
    </div>
  );
}