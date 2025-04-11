import * as z from "zod";

export const clientSchema = z.object({
  name: z.string().min(1, "Le nom est requis"),
  sector: z.string().min(1, "Le secteur est requis"),
  type: z.string().min(1, "La typologie est requise"),
  logo: z.instanceof(File).optional(),
});

export type ClientFormValues = z.infer<typeof clientSchema>;

export const sectors = [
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

export const types = ["Startup", "SMB", "Grand compte", "Asso", "Scaleup"] as const;

export interface ClientFormProps {
  onClose: () => void;
  client?: {
    id: string;
    name: string;
    sector: string;
    type: string;
    logo_url?: string;
  };
}
