import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getCategoryColor } from "@/lib/utils/categoryColors";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";

interface AddExpertiseDialogProps {
  onSave: (expertiseIds: string[]) => void;
}

export function AddExpertiseDialog({ onSave }: AddExpertiseDialogProps) {
  const [open, setOpen] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedExpertises, setSelectedExpertises] = useState<Array<{ id: string; name: string }>>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Fetch categories when dialog opens
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        setIsLoading(true);
        const { data, error } = await supabase
          .from('expertises')
          .select('category')
          .not('category', 'is', null);
        
        if (error) throw error;
        
        if (data) {
          const uniqueCategories = Array.from(new Set(data.map(item => item.category)));
          setCategories(uniqueCategories);
        }
      } catch (error) {
        console.error('Error fetching categories:', error);
        setCategories([]);
      } finally {
        setIsLoading(false);
      }
    };

    if (open) {
      fetchCategories();
    }
  }, [open]);

  const handleExpertiseAdd = (expertise: { id: string; name: string }) => {
    if (!selectedExpertises.some(e => e.id === expertise.id)) {
      setSelectedExpertises([...selectedExpertises, expertise]);
    }
  };

  const handleExpertiseRemove = (expertiseId: string) => {
    setSelectedExpertises(selectedExpertises.filter(e => e.id !== expertiseId));
  };

  const handleSave = () => {
    onSave(selectedExpertises.map(e => e.id));
    setSelectedExpertises([]);
    setSelectedCategory(null);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Plus className="mr-2 h-4 w-4" />
          Ajouter des expertises
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Ajouter des expertises</DialogTitle>
        </DialogHeader>
        <div className="space-y-6">
          <div className="space-y-4">
            <h4 className="text-sm font-medium">Catégorie</h4>
            {isLoading ? (
              <div className="text-sm text-muted-foreground">
                Chargement des catégories...
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {categories.map((category) => (
                  <Button
                    key={category}
                    variant={selectedCategory === category ? "default" : "outline"}
                    onClick={() => setSelectedCategory(category)}
                    className="justify-start"
                  >
                    {category}
                  </Button>
                ))}
              </div>
            )}
          </div>

          {selectedCategory && (
            <div className="space-y-4">
              <h4 className="text-sm font-medium">Expertises disponibles</h4>
              <ExpertiseList 
                category={selectedCategory}
                onSelect={handleExpertiseAdd}
                selectedIds={selectedExpertises.map(e => e.id)}
              />
            </div>
          )}
          
          {selectedExpertises.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium">Expertises sélectionnées</h4>
              <div className="flex flex-wrap gap-2">
                {selectedExpertises.map((expertise) => (
                  <Badge 
                    key={expertise.id} 
                    variant="outline"
                    className={`${getCategoryColor(selectedCategory || '')} border`}
                  >
                    {expertise.name}
                    <button
                      onClick={() => handleExpertiseRemove(expertise.id)}
                      className="ml-2 hover:text-destructive/70"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>
          )}
          
          <div className="flex justify-end">
            <Button 
              onClick={handleSave}
              disabled={selectedExpertises.length === 0}
            >
              Enregistrer
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Separate component for the expertise list
function ExpertiseList({ 
  category, 
  onSelect, 
  selectedIds 
}: { 
  category: string; 
  onSelect: (expertise: { id: string; name: string }) => void;
  selectedIds: string[];
}) {
  const [expertises, setExpertises] = useState<Array<{ id: string; name: string }>>([]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const fetchExpertises = async () => {
      const { data } = await supabase
        .from('expertises')
        .select('id, subcategory, category')
        .eq('category', category);
      
      if (data) {
        // Map the results to match the expected interface, using subcategory as name
        const mappedData = data.map(item => ({
          id: item.id,
          name: item.subcategory
        }));
        setExpertises(mappedData);
      }
    };

    fetchExpertises();
  }, [category]);

  const filteredExpertises = expertises.filter(expertise =>
    expertise.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="relative">
        <Input
          type="text"
          placeholder="Rechercher une expertise"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full"
        />
        <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 transform text-muted-foreground" />
      </div>

      <div className="grid grid-cols-2 gap-2 max-h-[200px] overflow-y-auto">
        {filteredExpertises.map((expertise) => (
          <Button
            key={expertise.id}
            variant={selectedIds.includes(expertise.id) ? "default" : "outline"}
            onClick={() => onSelect(expertise)}
            className="justify-start"
            disabled={selectedIds.includes(expertise.id)}
          >
            {expertise.name}
          </Button>
        ))}
        {filteredExpertises.length === 0 && (
          <div className="col-span-2 text-center text-sm text-muted-foreground py-4">
            Aucune expertise trouvée
          </div>
        )}
      </div>
    </div>
  );
} 