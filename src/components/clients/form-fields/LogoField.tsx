import { useState, useEffect } from "react";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { UseFormReturn } from "react-hook-form";
import { ClientFormValues } from "../client-form-schema";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Upload, X } from "lucide-react";

interface LogoFieldProps {
  form: UseFormReturn<ClientFormValues>;
  currentLogoUrl?: string | null;
}

export function LogoField({ form, currentLogoUrl }: LogoFieldProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Set initial preview URL from currentLogoUrl when component mounts
  useEffect(() => {
    if (currentLogoUrl) {
      setPreviewUrl(currentLogoUrl);
    }
  }, [currentLogoUrl]);

  // Handle file selection
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = event.target.files?.[0];
    
    if (!file) return;
    
    // Validate file type
    if (!file.type.startsWith('image/')) {
      setUploadError("Le fichier doit être une image (PNG, JPG, etc.)");
      return;
    }
    
    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setUploadError("L'image est trop volumineuse (maximum 5MB)");
      return;
    }
    
    // Create a preview URL
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    
    // Set the file in the form
    form.setValue("logo", file);
  };

  // Handle removal of selected image
  const handleRemove = () => {
    form.setValue("logo", null);
    setPreviewUrl(null);
    setUploadError(null);
    
    // If there's a file input, clear it
    const fileInput = document.getElementById("logo-upload") as HTMLInputElement;
    if (fileInput) {
      fileInput.value = "";
    }
  };

  return (
    <FormField
      control={form.control}
      name="logo"
      render={() => (
        <FormItem>
          <FormLabel>Logo</FormLabel>
          <FormControl>
            <div className="space-y-2">
              {previewUrl && (
                <div className="relative w-24 h-24 border rounded-md overflow-hidden">
                  <img
                    src={previewUrl}
                    alt="Logo preview"
                    className="object-contain w-full h-full"
                    onError={() => {
                      setUploadError("Impossible de charger l'image. Veuillez réessayer.");
                      setPreviewUrl(null);
                    }}
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon"
                    className="absolute top-0 right-0 w-6 h-6"
                    onClick={handleRemove}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              )}
              
              {uploadError && (
                <div className="text-red-500 text-sm mb-2">{uploadError}</div>
              )}
              
              <div className="flex flex-col">
                <input
                  id="logo-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => document.getElementById("logo-upload")?.click()}
                >
                  {previewUrl ? "Changer le logo" : "Ajouter un logo"}
                </Button>
                <p className="text-xs text-gray-500 mt-1">
                  Formats acceptés: PNG, JPG. Taille max: 5MB
                </p>
              </div>
            </div>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
} 