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
import { LogoField } from "./form-fields/LogoField";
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

  async function uploadLogo(file: File): Promise<string | null> {
    try {
      // Ensure we have a valid file
      if (!file) {
        console.error("No file provided for upload");
        return null;
      }

      // Check authentication status
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      // Log session details to help debug the problem
      console.log("Authentication status:", session ? "Authenticated" : "Not authenticated");
      if (sessionError) {
        console.error("Session error:", sessionError);
      }
      
      if (!session) {
        toast({
          variant: "destructive",
          title: "Erreur d'authentification",
          description: "Vous devez être connecté pour télécharger des logos.",
        });
        return null;
      }
      
      // Create a simple filename to avoid path issues
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}.${fileExt}`;
      
      console.log("Attempting to upload file:", fileName);
      console.log("User ID:", session.user.id);
      
      // Try using an alternative approach with auth headers
      const { data, error } = await supabase.storage
        .from("clients")
        .upload(fileName, file, { 
          upsert: true,
          contentType: file.type,
          // Add user ID as metadata to help with debugging
          duplex: 'half',
          cacheControl: '3600'
        });
      
      if (error) {
        console.error("Error uploading logo:", error);
        
        // Check if bucket exists
        const { data: buckets, error: bucketsError } = await supabase.storage.listBuckets();
        console.log("Available buckets:", buckets, bucketsError);
        
        // Try simpler approach with minimal options
        console.log("Trying fallback upload approach...");
        const fallbackResult = await supabase.storage
          .from("clients")
          .upload(`fallback-${fileName}`, file);
        
        if (fallbackResult.error) {
          console.error("Fallback upload also failed:", fallbackResult.error);
          
          toast({
            variant: "destructive",
            title: "Erreur d'upload",
            description: `Impossible de télécharger le logo: ${error.message || "Erreur inconnue"}`,
          });
          
          return null;
        } else {
          // Get URL from fallback approach
          const { data: { publicUrl } } = supabase.storage
            .from("clients")
            .getPublicUrl(`fallback-${fileName}`);
          
          console.log("Fallback upload succeeded, URL:", publicUrl);
          return publicUrl;
        }
      }
      
      // Get the public URL
      const { data: { publicUrl } } = supabase.storage
        .from("clients")
        .getPublicUrl(fileName);
      
      console.log("File uploaded successfully, URL:", publicUrl);
      return publicUrl;
    } catch (error) {
      console.error("Logo upload failed:", error);
      
      toast({
        variant: "destructive",
        title: "Erreur d'upload",
        description: "Une erreur est survenue lors du téléchargement du logo.",
      });
      
      return null;
    }
  }

  async function onSubmit(values: ClientFormValues) {
    setIsLoading(true);
    try {
      let logoUrl = client?.logo_url;
      
      // If there's a new logo file, upload it
      if (values.logo instanceof File) {
        const uploadedUrl = await uploadLogo(values.logo);
        if (uploadedUrl) {
          logoUrl = uploadedUrl;
        }
      }
      
      // Prepare the data object - handles the case where logo_url might not exist
      const clientData: any = {
        name: values.name,
        sector: values.sector,
        type: values.type,
        updated_at: new Date().toISOString(),
      };
      
      // Only include logo_url if we have a value to avoid errors
      if (logoUrl) {
        clientData.logo_url = logoUrl;
      }
      
      if (client?.id) {
        const { error } = await supabase
          .from("clients")
          .update(clientData)
          .eq("id", client.id);

        if (error) {
          console.error("Update error:", error);
          throw error;
        }

        toast({
          title: "Client modifié avec succès",
          description: "Les modifications ont été enregistrées.",
        });
      } else {
        const { error } = await supabase
          .from("clients")
          .insert(clientData);

        if (error) {
          console.error("Insert error:", error);
          throw error;
        }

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

        <LogoField form={form} currentLogoUrl={client?.logo_url} />
        <SectorField form={form} />
        <TypeField form={form} />

        <Button type="submit" disabled={isLoading}>
          {isLoading ? "Enregistrement..." : client ? "Modifier le client" : "Créer le client"}
        </Button>
      </form>
    </Form>
  );
}
