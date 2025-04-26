import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Plus, ArrowLeft, ArrowRight, Check, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getCategoryColor } from "@/lib/utils/categoryColors";
import { Input } from "@/components/ui/input";

interface AddExpertiseDialogProps {
  onSave: (expertiseIds: string[]) => void;
}

type Step = 'pole' | 'category' | 'subcategory';

interface Expertise {
  id: string;
  name: string;
  pole: string;
  category: string;
  subcategory: string;
}

export function AddExpertiseDialog({ onSave }: AddExpertiseDialogProps) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('pole');
  const [isLoading, setIsLoading] = useState(true);
  
  // Data states
  const [poles, setPoles] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [expertises, setExpertises] = useState<Expertise[]>([]);
  
  // Selection states
  const [selectedPole, setSelectedPole] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedExpertises, setSelectedExpertises] = useState<Expertise[]>([]);
  
  // Search states
  const [poleSearchQuery, setPoleSearchQuery] = useState('');
  const [categorySearchQuery, setCategorySearchQuery] = useState('');
  const [subcategorySearchQuery, setSubcategorySearchQuery] = useState('');

  // Reset all states when dialog closes
  useEffect(() => {
    if (!open) {
      setStep('pole');
      setSelectedPole(null);
      setSelectedCategory(null);
      setSelectedExpertises([]);
      setPoleSearchQuery('');
      setCategorySearchQuery('');
      setSubcategorySearchQuery('');
    } else {
      // Load initial data when dialog opens
      fetchExpertisesData();
    }
  }, [open]);

  // Fetch all expertises data
  const fetchExpertisesData = async () => {
    try {
      setIsLoading(true);
      const { data, error } = await supabase
        .from('expertises')
        .select('id, pole, category, subcategory')
        .order('pole')
        .order('category')
        .order('subcategory');
      
      if (error) throw error;
      
      if (data) {
        // Map data to our format
        const mappedData = data.map(item => ({
          id: item.id,
          name: item.subcategory, // For backward compatibility
          pole: item.pole || 'Non catégorisé',
          category: item.category || 'Non catégorisé',
          subcategory: item.subcategory
        }));
        
        // Extract unique poles
        const uniquePoles = Array.from(new Set(mappedData.map(item => item.pole)));
        setPoles(uniquePoles);
        setExpertises(mappedData);
      }
    } catch (error) {
      console.error('Error fetching expertises data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Get categories for selected pole
  const getCategoriesForPole = () => {
    if (!selectedPole) return [];
    
    const filteredCategories = expertises
      .filter(exp => exp.pole === selectedPole)
      .map(exp => exp.category);
    
    return Array.from(new Set(filteredCategories));
  };

  // Get subcategories for selected category
  const getSubcategoriesForCategory = () => {
    if (!selectedPole || !selectedCategory) return [];
    
    return expertises.filter(
      exp => exp.pole === selectedPole && exp.category === selectedCategory
    );
  };

  // Handle adding an expertise to selection
  const handleExpertiseAdd = (expertise: Expertise) => {
    if (!selectedExpertises.some(e => e.id === expertise.id)) {
      setSelectedExpertises([...selectedExpertises, expertise]);
    }
  };

  // Handle removing an expertise from selection
  const handleExpertiseRemove = (expertiseId: string) => {
    setSelectedExpertises(selectedExpertises.filter(e => e.id !== expertiseId));
  };

  // Handle the final save action
  const handleSave = () => {
    onSave(selectedExpertises.map(e => e.id));
    setOpen(false);
  };

  // Filter poles by search query
  const filteredPoles = poles.filter(pole => 
    pole.toLowerCase().includes(poleSearchQuery.toLowerCase())
  );

  // Filter categories by search query
  const filteredCategories = getCategoriesForPole().filter(category => 
    category.toLowerCase().includes(categorySearchQuery.toLowerCase())
  );

  // Filter subcategories by search query
  const filteredSubcategories = getSubcategoriesForCategory().filter(expertise => 
    expertise.subcategory.toLowerCase().includes(subcategorySearchQuery.toLowerCase())
  );

  // Handle navigation between steps
  const goToStep = (newStep: Step) => {
    setStep(newStep);
  };

  const goBack = () => {
    if (step === 'category') {
      setStep('pole');
      setSelectedCategory(null);
    } else if (step === 'subcategory') {
      setStep('category');
    }
  };

  const goNext = () => {
    if (step === 'pole' && selectedPole) {
      setStep('category');
    } else if (step === 'category' && selectedCategory) {
      setStep('subcategory');
    }
  };

  // Render the current step
  const renderStepContent = () => {
    switch (step) {
      case 'pole':
        return (
          <div className="space-y-4">
            <h4 className="text-sm font-medium">Sélectionner un pôle</h4>
            <div className="relative">
              <Input
                type="text"
                placeholder="Rechercher un pôle"
                value={poleSearchQuery}
                onChange={(e) => setPoleSearchQuery(e.target.value)}
                className="w-full"
              />
              <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 transform text-muted-foreground" />
            </div>
            
            <div className="grid grid-cols-2 gap-2 max-h-[300px] overflow-y-auto">
              {isLoading ? (
                <div className="col-span-2 text-center text-sm text-muted-foreground py-4">
                  Chargement des pôles...
                </div>
              ) : (
                filteredPoles.map((pole) => (
                  <Button
                    key={pole}
                    variant={selectedPole === pole ? "default" : "outline"}
                    onClick={() => setSelectedPole(pole)}
                    className="justify-start"
                  >
                    {pole}
                  </Button>
                ))
              )}
              {!isLoading && filteredPoles.length === 0 && (
                <div className="col-span-2 text-center text-sm text-muted-foreground py-4">
                  Aucun pôle trouvé
                </div>
              )}
            </div>
          </div>
        );
      
      case 'category':
        return (
          <div className="space-y-4">
            <div className="flex items-center space-x-2">
              <h4 className="text-sm font-medium">Pôle:</h4>
              <Badge variant="secondary">{selectedPole}</Badge>
            </div>
            
            <h4 className="text-sm font-medium">Sélectionner une catégorie</h4>
            <div className="relative">
              <Input
                type="text"
                placeholder="Rechercher une catégorie"
                value={categorySearchQuery}
                onChange={(e) => setCategorySearchQuery(e.target.value)}
                className="w-full"
              />
              <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 transform text-muted-foreground" />
            </div>
            
            <div className="grid grid-cols-2 gap-2 max-h-[300px] overflow-y-auto">
              {filteredCategories.map((category) => (
                <Button
                  key={category}
                  variant={selectedCategory === category ? "default" : "outline"}
                  onClick={() => setSelectedCategory(category)}
                  className="justify-start"
                >
                  {category}
                </Button>
              ))}
              {filteredCategories.length === 0 && (
                <div className="col-span-2 text-center text-sm text-muted-foreground py-4">
                  Aucune catégorie trouvée
                </div>
              )}
            </div>
          </div>
        );
      
      case 'subcategory':
        return (
          <div className="space-y-4">
            <div className="flex flex-col space-y-2">
              <div className="flex items-center space-x-2">
                <h4 className="text-sm font-medium">Pôle:</h4>
                <Badge variant="secondary">{selectedPole}</Badge>
              </div>
              <div className="flex items-center space-x-2">
                <h4 className="text-sm font-medium">Catégorie:</h4>
                <Badge variant="secondary">{selectedCategory}</Badge>
              </div>
            </div>
            
            <h4 className="text-sm font-medium">Sélectionner des expertises</h4>
            <div className="relative">
              <Input
                type="text"
                placeholder="Rechercher une expertise"
                value={subcategorySearchQuery}
                onChange={(e) => setSubcategorySearchQuery(e.target.value)}
                className="w-full"
              />
              <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 transform text-muted-foreground" />
            </div>
            
            <div className="grid grid-cols-2 gap-2 max-h-[200px] overflow-y-auto">
              {filteredSubcategories.map((expertise) => (
                <Button
                  key={expertise.id}
                  variant={selectedExpertises.some(e => e.id === expertise.id) ? "default" : "outline"}
                  onClick={() => handleExpertiseAdd(expertise)}
                  className="justify-start"
                  disabled={selectedExpertises.some(e => e.id === expertise.id)}
                >
                  {expertise.subcategory}
                </Button>
              ))}
              {filteredSubcategories.length === 0 && (
                <div className="col-span-2 text-center text-sm text-muted-foreground py-4">
                  Aucune expertise trouvée
                </div>
              )}
            </div>
            
            {selectedExpertises.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-sm font-medium">Expertises sélectionnées</h4>
                <div className="flex flex-wrap gap-2">
                  {selectedExpertises.map((expertise) => (
                    <Badge 
                      key={expertise.id} 
                      variant="outline"
                      className={`${getCategoryColor(expertise.category)} border`}
                    >
                      {expertise.subcategory}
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
          </div>
        );
    }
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
          <DialogTitle>
            {step === 'pole' && 'Étape 1: Choisir un pôle'}
            {step === 'category' && 'Étape 2: Choisir une catégorie'}
            {step === 'subcategory' && 'Étape 3: Choisir des expertises'}
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-6">
          {renderStepContent()}
        </div>
        
        <DialogFooter className="flex justify-between mt-4">
          <div>
            {step !== 'pole' && (
              <Button variant="outline" onClick={goBack} size="sm">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Retour
              </Button>
            )}
          </div>
          
          <div>
            {step !== 'subcategory' ? (
              <Button 
                onClick={goNext} 
                disabled={(step === 'pole' && !selectedPole) || (step === 'category' && !selectedCategory)}
                size="sm"
              >
                Suivant
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            ) : (
              <Button 
                onClick={handleSave} 
                disabled={selectedExpertises.length === 0}
                size="sm"
              >
                Enregistrer
                <Check className="ml-2 h-4 w-4" />
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
} 