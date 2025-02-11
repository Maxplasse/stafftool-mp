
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
  const { data: users = [], isLoading: isUsersLoading } = useQuery({
    queryKey: ["users-test"],
    queryFn: async () => {
      console.log("Testing user roles query...");
      const { data, error } = await supabase
        .from("user_roles")
        .select(`
          user_id,
          role,
          profiles!user_roles_user_id_fkey (
            id,
            full_name,
            email
          )
        `)
        .in("role", ["consultant", "manager"]);

      if (error) {
        console.error("Query error:", error);
        throw error;
      }
      return data || [];
    },
    staleTime: 30000, // Cache data for 30 seconds
    refetchOnWindowFocus: false, // Prevent unnecessary refetches
  });

  const { data: clients = [], isLoading: isClientsLoading } = useQuery({
    queryKey: ["clients"],
    queryFn: async () => {
      const { data, error } = await supabase.from("clients").select("*");
      if (error) throw error;
      return data || [];
    },
    staleTime: 30000,
    refetchOnWindowFocus: false,
  });

  const managers = React.useMemo(() => 
    users.filter(user => user.role === "manager").map(user => ({
      id: user.user_id,
      full_name: user.profiles?.full_name || 'Utilisateur sans nom'
    })),
    [users]
  );

  const consultants = React.useMemo(() => 
    users.filter(user => user.role === "consultant").map(user => ({
      id: user.user_id,
      full_name: user.profiles?.full_name || 'Utilisateur sans nom'
    })),
    [users]
  );

  const consultantOptions = React.useMemo(() => 
    consultants.map(c => ({
      label: c.full_name,
      value: c.id,
    })),
    [consultants]
  );

  // If data is loading, show loading state
  if (isUsersLoading || isClientsLoading) {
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
                isLoading={isUsersLoading}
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
