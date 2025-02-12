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
import { Plus, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";

interface Props {
  form: UseFormReturn<MissionFormValues>;
}

const months = Array.from({ length: 12 }, (_, i) => ({
  value: (i + 1).toString(),
  label: format(new Date(2024, i, 1), 'MMMM', { locale: fr }),
}));

export function MissionConsultants({ form }: Props) {
  const { data: consultants = [], isLoading } = useQuery({
    queryKey: ["consultants"],
    queryFn: async () => {
      const { data: profilesWithRoles, error } = await supabase
        .from("profiles")
        .select(`
          id,
          full_name,
          user_roles!inner (
            role
          )
        `)
        .in('user_roles.role', ['consultant', 'manager']);
      
      if (error) throw error;

      return (profilesWithRoles || [])
        .filter(profile => profile && profile.id && profile.full_name)
        .map(profile => ({
          id: profile.id,
          full_name: profile.full_name,
        }));
    },
  });

  const selectedConsultants = form.watch('consultants') || [];
  const consultantDays = form.watch('consultant_days') || {};

  const addConsultant = (consultantId: string) => {
    if (!selectedConsultants.includes(consultantId)) {
      form.setValue('consultants', [...selectedConsultants, consultantId]);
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
    form.setValue(`consultant_days.${consultantId}`, [
      ...currentDays,
      { month: "1", days: 0 }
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
  const availableConsultants = consultants.filter(
    c => !selectedConsultants.includes(c.id)
  );

  return (
    <div className="space-y-4 p-[1px]">
      <div className="space-y-2">
        <FormLabel>Consultants</FormLabel>
        <Select
          value=""
          onValueChange={addConsultant}
          disabled={isLoading || availableConsultants.length === 0}
        >
          <SelectTrigger className="border-2">
            <SelectValue placeholder="Ajouter un consultant..." />
          </SelectTrigger>
          <SelectContent>
            {availableConsultants.map((consultant) => (
              <SelectItem key={consultant.id} value={consultant.id}>
                {consultant.full_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {selectedConsultants.map((consultantId) => {
        const consultant = consultants.find(c => c.id === consultantId);
        if (!consultant) return null;

        const consultantMonthlyDays = consultantDays[consultantId] || [];

        return (
          <div key={consultantId} className="border rounded-lg p-4 space-y-4">
            <div className="flex justify-between items-center">
              <div className="font-medium">
                {consultant.full_name}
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
