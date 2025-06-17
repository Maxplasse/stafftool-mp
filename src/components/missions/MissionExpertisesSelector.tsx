import React, { useState, useMemo } from "react";

interface Expertise {
  id: string;
  pole: string;
  category: string;
  subcategory: string;
}

interface MissionExpertisesSelectorProps {
  expertises: Expertise[];
  value: string[];
  onChange: (ids: string[]) => void;
}

export function MissionExpertisesSelector({ expertises, value, onChange }: MissionExpertisesSelectorProps) {
  const [searchPole, setSearchPole] = useState("");
  const [searchCategory, setSearchCategory] = useState("");
  const [searchSubcategory, setSearchSubcategory] = useState("");
  const [selectedPole, setSelectedPole] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  // Poles disponibles
  const poles = useMemo(() => {
    const set = new Set<string>();
    expertises.forEach(e => set.add(e.pole));
    return Array.from(set).filter(p => p.toLowerCase().includes(searchPole.toLowerCase()));
  }, [expertises, searchPole]);

  // Catégories filtrées par pôle
  const categories = useMemo(() => {
    if (!selectedPole) return [];
    const set = new Set<string>();
    expertises.filter(e => e.pole === selectedPole).forEach(e => set.add(e.category));
    return Array.from(set).filter(c => c.toLowerCase().includes(searchCategory.toLowerCase()));
  }, [expertises, selectedPole, searchCategory]);

  // Sous-catégories filtrées par catégorie
  const subcategories = useMemo(() => {
    if (!selectedPole || !selectedCategory) return [];
    return expertises
      .filter(e => e.pole === selectedPole && e.category === selectedCategory)
      .filter(e => e.subcategory.toLowerCase().includes(searchSubcategory.toLowerCase()))
      .map(e => ({ id: e.id, subcategory: e.subcategory }));
  }, [expertises, selectedPole, selectedCategory, searchSubcategory]);

  // Ajout d'une expertise
  const handleAddExpertise = (id: string) => {
    if (!value.includes(id)) {
      onChange([...value, id]);
    }
    // Reset sélection pour ajout rapide
    setSelectedPole(null);
    setSelectedCategory(null);
    setSearchPole("");
    setSearchCategory("");
    setSearchSubcategory("");
  };

  // Suppression d'une expertise
  const handleRemoveExpertise = (id: string) => {
    onChange(value.filter(eid => eid !== id));
  };

  // Affichage des expertises sélectionnées (tags)
  const selectedExpertises = value
    .map(id => expertises.find(e => e.id === id))
    .filter(Boolean) as Expertise[];

  return (
    <div>
      {selectedExpertises.length > 0 && (
        <div className="mb-2 font-medium">Expertises ajoutées à la mission</div>
      )}
      {/* Tags des expertises sélectionnées */}
      <div className="flex flex-wrap gap-2 mb-4">
        {selectedExpertises.map((e, idx) => (
          <span
            key={e.id}
            className={
              `inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-primary/10 text-primary `
            }
          >
            {e.pole} / {e.category} / {e.subcategory}
            <button
              type="button"
              className="ml-2 text-primary/70 hover:text-destructive"
              onClick={() => handleRemoveExpertise(e.id)}
              aria-label="Supprimer"
              style={{ fontWeight: 'bold', fontSize: '1.1em', marginLeft: 8 }}
            >
              ×
            </button>
          </span>
        ))}
      </div>

      {/* Sélection pôle */}
      <div className="mb-4">
        <label className="block font-medium mb-1">Sélectionner un pôle</label>
        <input
          type="text"
          placeholder="Rechercher un pôle"
          className="input mb-2 w-full"
          value={searchPole}
          onChange={e => setSearchPole(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          {poles.map(pole => (
            <button
              key={pole}
              type="button"
              className={`px-3 py-1 rounded border ${selectedPole === pole ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}
              onClick={() => {
                setSelectedPole(pole);
                setSelectedCategory(null);
                setSearchCategory("");
                setSearchSubcategory("");
              }}
            >
              {pole}
            </button>
          ))}
        </div>
      </div>

      {/* Sélection catégorie */}
      {selectedPole && (
        <div className="mb-4">
          <label className="block font-medium mb-1">Sélectionner une catégorie</label>
          <input
            type="text"
            placeholder="Rechercher une catégorie"
            className="input mb-2 w-full"
            value={searchCategory}
            onChange={e => setSearchCategory(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {categories.map(category => (
              <button
                key={category}
                type="button"
                className={`px-3 py-1 rounded border ${selectedCategory === category ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}
                onClick={() => {
                  setSelectedCategory(category);
                  setSearchSubcategory("");
                }}
              >
                {category}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Sélection sous-catégorie */}
      {selectedPole && selectedCategory && (
        <div className="mb-4">
          <label className="block font-medium mb-1">Sélectionner une expertise</label>
          <input
            type="text"
            placeholder="Rechercher une expertise"
            className="input mb-2 w-full"
            value={searchSubcategory}
            onChange={e => setSearchSubcategory(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {subcategories.map(({ id, subcategory }) => (
              <button
                key={id}
                type="button"
                className="px-3 py-1 rounded border bg-muted hover:bg-primary/10"
                onClick={() => handleAddExpertise(id)}
                disabled={value.includes(id)}
              >
                {subcategory}
              </button>
            ))}
            {subcategories.length === 0 && (
              <span className="text-muted-foreground text-sm">Aucune expertise trouvée</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
} 