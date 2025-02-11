
"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import {
  Form,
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
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

const clientSchema = z.object({
  name: z.string().min(1, "Le nom est requis"),
  sector: z.string().min(1, "Le secteur est requis"),
  type: z.string().min(1, "La typologie est requise"),
});

type ClientFormValues = z.infer<typeof clientSchema>;

const sectors = [
  "Immobilier",
  "BAF",
  "Grande distribution",
  "Transports/Logistique",
  "Pharma/Santé",
  "Service B2B",
  "Service",
  "e-commerce",
  "Luxe",
  "Tourisme/Loisir",
  "Tech",
  "Recrutement",
  "Education",
] as const;

const types = ["Startup", "SMB", "Grand compte", "Asso", "Scaleup"] as const;

interface ClientFormProps {
  onClose: () => void;
  client?: {
    id: string;
    name: string;
    sector: string;
    type: string;
  };
}

export function ClientForm({ onClose, client }: ClientFormProps) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const queryClient = useQueryClient();

  const form = useForm<ClientFormValues>({
    resolver: zodResolver(clientSchema),
    defaultValues: {
      name: client?.name || "",
      sector: client?.sector || "",
      type: client?.type || "",
    },
  });

  async function onSubmit(values: ClientFormValues) {
    setIsLoading(true);
    try {
      if (client) {
        // Mode modification
        const { error } = await supabase
          .from("clients")
          .update({
            name: values.name,
            sector: values.sector,
            type: values.type,
          })
          .eq('id', client.id);

        if (error) throw error;

        toast({
          title: "Client modifié avec succès",
          description: "Les modifications ont été enregistrées.",
        });
      } else {
        // Mode création
        const { error } = await supabase.from("clients").insert({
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

      // Invalider le cache pour forcer le rechargement de la liste des clients
      await queryClient.invalidateQueries({ queryKey: ["clients"] });
      onClose();
    } catch (error) {
      console.error(error);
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

        <FormField
          control={form.control}
          name="sector"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Secteur</FormLabel>
              <Select
                onValueChange={field.onChange}
                value={field.value}
                defaultValue={field.value}
              >
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionnez un secteur" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {sectors.map((sector) => (
                    <SelectItem key={sector} value={sector}>
                      {sector}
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
          name="type"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Typologie</FormLabel>
              <Select
                onValueChange={field.onChange}
                value={field.value}
                defaultValue={field.value}
              >
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionnez une typologie" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {types.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button type="submit" disabled={isLoading}>
          {isLoading ? "Enregistrement..." : client ? "Modifier le client" : "Créer le client"}
        </Button>
      </form>
    </Form>
  );
}
