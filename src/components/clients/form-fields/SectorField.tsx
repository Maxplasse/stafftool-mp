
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
import { sectors } from "../client-form-schema";
import { UseFormReturn } from "react-hook-form";
import { ClientFormValues } from "../client-form-schema";

interface SectorFieldProps {
  form: UseFormReturn<ClientFormValues>;
}

export function SectorField({ form }: SectorFieldProps) {
  return (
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
  );
}
