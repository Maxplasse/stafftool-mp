import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";

interface Expertise {
  id: string;
  name: string;
  category: string;
}

interface ExpertiseSelectorProps {
  onExpertiseAdd: (expertise: string) => void;
}

export function ExpertiseSelector({ onExpertiseAdd }: ExpertiseSelectorProps) {
  const [open, setOpen] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [expertises, setExpertises] = useState<Expertise[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  console.log('Component render state:', {
    open,
    categories,
    selectedCategory,
    expertises,
    isLoading
  });

  useEffect(() => {
    console.log('useEffect triggered');
    const fetchCategories = async () => {
      try {
        console.log('Fetching categories...');
        setIsLoading(true);
        const { data, error } = await supabase
          .from('expertises')
          .select('category')
          .not('category', 'is', null);
        
        console.log('Supabase response:', { data, error });
        
        if (error) throw error;
        
        if (data) {
          console.log('Raw data:', data);
          const categoryValues = data.map(item => item.category);
          console.log('Mapped categories:', categoryValues);
          const uniqueSet = new Set(categoryValues);
          console.log('Unique set:', uniqueSet);
          const uniqueCategories = Array.from(uniqueSet);
          console.log('Final categories array:', uniqueCategories);
          setCategories(uniqueCategories);
        }
      } catch (error) {
        console.error('Error fetching categories:', error);
        setCategories([]);
      } finally {
        setIsLoading(false);
      }
    };

    fetchCategories();
  }, []);

  const handleCategorySelect = async (category: string) => {
    try {
      setSelectedCategory(category);
      setOpen(false);
      
      const { data, error } = await supabase
        .from('expertises')
        .select('id, subcategory, category')
        .eq('category', category);
      
      if (error) throw error;

      // Map the results to match the expected interface, using subcategory as name
      const mappedData = data?.map(item => ({
        id: item.id,
        name: item.subcategory,
        category: item.category
      })) || [];
      
      setExpertises(mappedData);
    } catch (error) {
      console.error('Error fetching expertises:', error);
      setExpertises([]);
    }
  };

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-medium">Ajouter une expertise</h3>
      
      <div className="flex flex-col gap-4">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={open}
              className="justify-between"
              disabled={isLoading}
            >
              {selectedCategory || "Sélectionner une catégorie"}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="p-0">
            <Command>
              <CommandInput placeholder="Rechercher une catégorie..." />
              <CommandList>
                <CommandEmpty>Aucune catégorie trouvée.</CommandEmpty>
                <CommandGroup>
                  {isLoading ? (
                    <CommandItem disabled>Chargement des catégories...</CommandItem>
                  ) : categories.length === 0 ? (
                    <CommandItem disabled>Aucune catégorie disponible</CommandItem>
                  ) : (
                    categories.map((category) => (
                      <CommandItem
                        key={category}
                        onSelect={() => handleCategorySelect(category)}
                      >
                        {category}
                      </CommandItem>
                    ))
                  )}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>

        {selectedCategory && expertises.length > 0 && (
          <Command>
            <CommandInput placeholder="Rechercher une expertise..." />
            <CommandList>
              <CommandEmpty>Aucune expertise trouvée.</CommandEmpty>
              <CommandGroup>
                {expertises.map((expertise) => (
                  <CommandItem
                    key={expertise.id}
                    onSelect={() => onExpertiseAdd(expertise.name)}
                  >
                    {expertise.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        )}
      </div>
    </div>
  );
} 