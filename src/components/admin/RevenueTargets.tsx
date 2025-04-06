import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Edit, Trash2, Plus, Check, X } from "lucide-react";

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const MONTH_NAMES = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin", 
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"
];

const CATEGORIES = [
  { id: "total", name: "Total" },
  { id: "marketing", name: "Marketing" },
  { id: "product", name: "Product" },
  { id: "ux", name: "UX" },
  { id: "transvers", name: "Transverse" }
];

export function RevenueTargets() {
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [targets, setTargets] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [editingTarget, setEditingTarget] = useState<{category: string, month: number} | null>(null);
  const [editValue, setEditValue] = useState<string>("");

  // Fetch available years for the dropdown
  const [years, setYears] = useState<number[]>([]);
  
  useEffect(() => {
    const fetchYears = async () => {
      const currentYear = new Date().getFullYear();
      // Include current year and next 2 years
      const availableYears = [currentYear - 1, currentYear, currentYear + 1, currentYear + 2];
      setYears(availableYears);
    };
    
    fetchYears();
  }, []);

  useEffect(() => {
    fetchTargets();
  }, [selectedYear]);

  const fetchTargets = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from("revenue_targets")
        .select("*")
        .eq("year", selectedYear)
        .order("category", { nullsFirst: true });

      if (error) throw error;

      // Process and organize data by category and month
      const processedData = processTargetsData(data || []);
      setTargets(processedData);
    } catch (error) {
      console.error("Error fetching targets:", error);
      toast.error("Échec de la récupération des objectifs de CA");
    } finally {
      setIsLoading(false);
    }
  };

  // Process the raw data from the database into a more usable format
  const processTargetsData = (rawData: any[]) => {
    // Group by category
    const categoriesMap = new Map();
    
    CATEGORIES.forEach(category => {
      categoriesMap.set(category.id, {
        category: category.id,
        name: category.name,
        months: {},
        annualTotal: 0
      });
    });
    
    // Fill in the actual values
    rawData.forEach(item => {
      const category = item.category;
      const month = item.month;
      const value = item.value;
      
      if (!categoriesMap.has(category)) {
        categoriesMap.set(category, {
          category: category,
          name: getCategoryName(category),
          months: {},
          annualTotal: 0
        });
      }
      
      const categoryData = categoriesMap.get(category);
      categoryData.months[month] = value;
      categoryData.annualTotal = (categoryData.annualTotal || 0) + value;
    });
    
    return Array.from(categoriesMap.values());
  };

  const startEdit = (category: string, month: number, value: number = 0) => {
    setEditingTarget({ category, month });
    setEditValue(value.toString());
  };

  const saveEdit = async () => {
    if (!editingTarget) return;
    
    try {
      const numericValue = parseFloat(editValue) || 0;
      const { category, month } = editingTarget;
      
      // Check if this is an update or new entry
      const existingTarget = targets.find(t => t.category === category)?.months[month];
      
      if (existingTarget !== undefined) {
        // Update existing entry
        const { error } = await supabase
          .from("revenue_targets")
          .update({
            value: numericValue,
            updated_at: new Date().toISOString()
          })
          .eq("year", selectedYear)
          .eq("category", category)
          .eq("month", month);
  
        if (error) throw error;
        toast.success("Objectif de CA mis à jour avec succès");
      } else {
        // Create new entry
        const { error } = await supabase
          .from("revenue_targets")
          .insert({
            year: selectedYear,
            category: category,
            month: month,
            value: numericValue
          });
  
        if (error) throw error;
        toast.success("Objectif de CA ajouté avec succès");
      }
      
      setEditingTarget(null);
      fetchTargets();
    } catch (error) {
      console.error("Error saving target:", error);
      toast.error("Échec de l'enregistrement de l'objectif de CA");
    }
  };

  const cancelEdit = () => {
    setEditingTarget(null);
    setEditValue("");
  };

  const deleteTarget = async (category: string, month: number) => {
    if (!confirm("Êtes-vous sûr de vouloir supprimer cet objectif de CA ?")) return;
    
    try {
      const { error } = await supabase
        .from("revenue_targets")
        .delete()
        .eq("year", selectedYear)
        .eq("category", category)
        .eq("month", month);

      if (error) throw error;

      toast.success("Objectif de CA supprimé avec succès");
      fetchTargets();
    } catch (error) {
      console.error("Error deleting target:", error);
      toast.error("Échec de la suppression de l'objectif de CA");
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0
    }).format(value);
  };

  // Get category name for display
  const getCategoryName = (categoryId: string) => {
    const category = CATEGORIES.find(c => c.id === categoryId);
    return category ? category.name : "Unknown";
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Objectifs de CA</h2>
        <div className="flex items-center gap-2">
          <Select
            value={selectedYear.toString()}
            onValueChange={(value) => setSelectedYear(parseInt(value))}
          >
            <SelectTrigger className="w-36">
              <SelectValue placeholder="Sélectionner une année" />
            </SelectTrigger>
            <SelectContent>
              {years.map((year) => (
                <SelectItem key={year} value={year.toString()}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <div className="text-center py-4">Chargement...</div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-32">Catégorie</TableHead>
              {MONTHS.map((month, idx) => (
                <TableHead key={month} className="text-right w-[120px]">
                  {MONTH_NAMES[idx]}
                </TableHead>
              ))}
              <TableHead className="text-right w-[120px]">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {targets.map((target) => (
              <TableRow key={target.category} className="group">
                <TableCell className="font-medium">{target.name}</TableCell>
                {MONTHS.map((month) => {
                  const isEditing = editingTarget && 
                                    editingTarget.category === target.category && 
                                    editingTarget.month === month;
                  const value = target.months[month];
                  const hasValue = value !== undefined;
                  
                  return (
                    <TableCell 
                      key={month} 
                      className={`text-right w-[120px] relative group/cell ${hasValue ? "hover:bg-muted/40 cursor-pointer" : "hover:bg-muted/20 cursor-pointer"}`}
                      onClick={() => startEdit(target.category, month, hasValue ? value : 0)}
                    >
                      {isEditing ? (
                        <div className="flex items-center justify-end gap-1">
                          <Input
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            className="w-24 text-right"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                saveEdit();
                              } else if (e.key === 'Escape') {
                                cancelEdit();
                              }
                            }}
                          />
                          <div className="flex">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={(e) => {
                                e.stopPropagation();
                                saveEdit();
                              }}
                              className="h-8 w-8"
                            >
                              <Check className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={(e) => {
                                e.stopPropagation();
                                cancelEdit();
                              }}
                              className="h-8 w-8"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                            {hasValue && (
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteTarget(target.category, month);
                                }}
                                className="h-8 w-8 text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="min-h-[36px] flex items-center justify-end">
                          {hasValue ? formatCurrency(value) : "Cliquer pour ajouter"}
                        </div>
                      )}
                    </TableCell>
                  );
                })}
                <TableCell className="text-right font-bold w-[120px]">
                  {formatCurrency(target.annualTotal || 0)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
} 