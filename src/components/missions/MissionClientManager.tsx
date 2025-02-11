
import * as React from "react";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MultiSelect } from "@/components/ui/multi-select";
import { UseFormReturn } from "react-hook-form";
import { MissionFormValues } from "./CreateMissionForm";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  form: UseFormReturn<MissionFormValues>;
}

export function MissionClientManager({ form }: Props) {
  // First, fetch managers and consultants
  const { data: roleUsers = [], isLoading: isRolesLoading } = useQuery({
    queryKey: ["managers-consultants"],
    queryFn: async () => {
      console.log("Fetching managers and consultants...");
      const { data, error } = await supabase
        .from("user_roles")
        .select(`
          role,
          user_id,
          profiles!user_roles_user_id_fkey (
            id,
            full_name
          )
        `)
        .in("role", ["manager", "consultant"]);

      console.log("Fetched data:", data);
      
      if (error) {
        console.error("Error fetching roles:", error);
        throw error;
      }
      return data || [];
    },
  });

  // Then, fetch clients separately
  const { data: clients = [], isLoading: isClientsLoading } = useQuery({
    queryKey: ["clients"],
    queryFn: async () => {
      const { data, error } = await supabase.from("clients").select("*");
      if (error) throw error;
      return data || [];
    },
  });

  // Process managers and consultants once data is loaded
  const managers = React.useMemo(() => 
    roleUsers
      .filter(user => user.role === "manager")
      .map(user => ({
        id: user.user_id,
        full_name: user.profiles?.full_name || 'Utilisateur sans nom'
      })),
    [roleUsers]
  );

  const consultantOptions = React.useMemo(() => 
    roleUsers
      .filter(user => user.role === "consultant")
      .map(user => ({
        label: user.profiles?.full_name || 'Utilisateur sans nom',
        value: user.user_id
      })),
    [roleUsers]
  );

  console.log("Managers:", managers);
  console.log("Consultant options:", consultantOptions);

  // Show loading state if either query is loading
  if (isRolesLoading || isClientsLoading) {
    return <div>Chargement...</div>;
  }

  return (
    <>
      <FormField
        control={form.control}
        name="client_id"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Client</FormLabel>
            <Select onValueChange={field.onChange} value={field.value || ""}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner un client" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {clients.map((client) => (
                  <SelectItem key={client.id} value={client.id}>
                    {client.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="manager_id"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Responsable</FormLabel>
            <Select onValueChange={field.onChange} value={field.value || ""}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner un responsable" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {managers.map((manager) => (
                  <SelectItem key={manager.id} value={manager.id}>
                    {manager.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="consultants"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Consultants assignés</FormLabel>
            <FormControl>
              <MultiSelect
                options={consultantOptions}
                selected={field.value || []}
                onChange={field.onChange}
                placeholder="Sélectionner les consultants..."
                isLoading={isRolesLoading}
                emptyMessage="Aucun consultant trouvé."
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}
