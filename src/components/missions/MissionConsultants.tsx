
import { useQuery } from "@tanstack/react-query";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { MultiSelect } from "@/components/ui/multi-select";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { UseFormReturn } from "react-hook-form";
import { MissionFormValues } from "./CreateMissionForm";
import { Button } from "@/components/ui/button";
import { Plus, X } from "lucide-react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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
      console.log("🔍 Fetching consultants...");
      
      const { data, error } = await supabase
        .from("profiles")
        .select(`
          id,
          full_name,
          user_roles!inner (
            role
          )
        `)
        .eq('user_roles.role', 'consultant');
      
      console.log("📊 Consultants data:", data);
      if (error) {
        console.error("❌ Error fetching consultants:", error);
        throw error;
      }

      return data || [];
    },
  });

  const selectedConsultants = form.watch('consultants');
  const consultantDays = form.watch('consultant_days') || {};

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

  return (
    <div className="space-y-4">
      <FormField
        control={form.control}
        name="consultants"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Consultants assignés</FormLabel>
            <FormControl>
              <MultiSelect
                options={consultants.map(c => ({
                  label: c.full_name || c.id,
                  value: c.id,
                }))}
                selected={field.value}
                onChange={field.onChange}
                placeholder="Sélectionner les consultants..."
                isLoading={isLoading}
                emptyMessage="Aucun consultant trouvé."
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {selectedConsultants?.map((consultantId) => {
        const consultant = consultants.find(c => c.id === consultantId);
        const consultantMonthlyDays = consultantDays[consultantId] || [];

        return (
          <div key={consultantId} className="border rounded-lg p-4 space-y-4">
            <div className="font-medium">
              {consultant?.full_name}
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-[1fr,1fr,auto] gap-4 font-medium text-sm text-muted-foreground">
                <div>Mois</div>
                <div>Nb jours</div>
                <div></div>
              </div>

              {consultantMonthlyDays.map((monthData: any, index: number) => (
                <div key={index} className="grid grid-cols-[1fr,1fr,auto] gap-4 items-center">
                  <FormField
                    control={form.control}
                    name={`consultant_days.${consultantId}.${index}.month`}
                    render={({ field }) => (
                      <FormItem>
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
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
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name={`consultant_days.${consultantId}.${index}.days`}
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Input
                            type="number"
                            placeholder="Nombre de jours"
                            {...field}
                            onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <Button
                    variant="ghost"
                    size="icon"
                    type="button"
                    onClick={() => removeMonthlyDays(consultantId, index)}
                  >
                    <X className="h-4 w-4" />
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
