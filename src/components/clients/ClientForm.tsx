
"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { SectorField } from "./form-fields/SectorField";
import { TypeField } from "./form-fields/TypeField";
import { ClientFormProps, ClientFormValues, clientSchema } from "./client-form-schema";

export function ClientForm({ onClose, client }: ClientFormProps) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const queryClient = useQueryClient();

  const form = useForm<ClientFormValues>({
    resolver: zodResolver(clientSchema),
    defaultValues: {
      name: client?.name ?? "",
      sector: client?.sector ?? "",
      type: client?.type ?? "",
    },
  });

  async function onSubmit(values: ClientFormValues) {
    setIsLoading(true);
    try {
      if (client?.id) {
        const { error } = await supabase
          .from("clients")
          .update({
            name: values.name,
            sector: values.sector,
            type: values.type,
            updated_at: new Date().toISOString(),
          })
          .eq("id", client.id);

        if (error) throw error;

        toast({
          title: "Client modifié avec succès",
          description: "Les modifications ont été enregistrées.",
        });
      } else {
        const { error } = await supabase
          .from("clients")
          .insert({
            name: values.name,
            sector: values.sector,
            type: values.type,
          });

        if (error) throw error;

        toast({
          title: "Client créé avec succès",
          description: "Le client a été ajouté à la base de données.",
        });
      }

      await queryClient.invalidateQueries({ queryKey: ["clients"] });
      onClose();
    } catch (error) {
      console.error("Error:", error);
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Une erreur est survenue lors de l'opération.",
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nom</FormLabel>
              <FormControl>
                <Input placeholder="Nom du client" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <SectorField form={form} />
        <TypeField form={form} />

        <Button type="submit" disabled={isLoading}>
          {isLoading ? "Enregistrement..." : client ? "Modifier le client" : "Créer le client"}
        </Button>
      </form>
    </Form>
  );
}
