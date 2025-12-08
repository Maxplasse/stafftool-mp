import { useState } from "react";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
  } from "@/components/ui/table";
  import { useConsultants } from "@/hooks/useConsultants";
  import { Input } from "@/components/ui/input";
  import { Button } from "@/components/ui/button";
  import { supabase } from "@/integrations/supabase/client";
  import { useToast } from "@/hooks/use-toast";
  import { useQueryClient } from "@tanstack/react-query";
  import { Pencil, Check, X } from "lucide-react";
  import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
  import { getTJM, getCJM, setRateForYear, AVAILABLE_YEARS, YearlyRates } from "@/lib/rates";
  
  interface EditingConsultant {
    tjm: number;
    cjm: number;
  }
  
  export function ConsultantsList() {
    const { data: consultants, isLoading } = useConsultants();
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editingValues, setEditingValues] = useState<EditingConsultant>({ tjm: 0, cjm: 0 });
    const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString());
    const { toast } = useToast();
    const queryClient = useQueryClient();
  
    if (isLoading) {
      return <div>Chargement...</div>;
    }
  
    const handleEdit = (consultant: any) => {
      setEditingId(consultant.id);
      setEditingValues({
        tjm: getTJM(consultant.tjm, selectedYear),
        cjm: getCJM(consultant.cjm, selectedYear)
      });
    };
  
    const handleCancel = () => {
      setEditingId(null);
      setEditingValues({ tjm: 0, cjm: 0 });
    };
  
    const handleSave = async (consultant: any) => {
      try {
        // Get current values and update only the selected year
        const updatedTjm = setRateForYear(consultant.tjm as YearlyRates, selectedYear, editingValues.tjm);
        const updatedCjm = setRateForYear(consultant.cjm as YearlyRates, selectedYear, editingValues.cjm);

        const { error } = await supabase
          .from('profiles')
          .update({
            tjm: updatedTjm,
            cjm: updatedCjm
          })
          .eq('id', consultant.id);
  
        if (error) throw error;
  
        toast({
          title: "Succès",
          description: `TJM et CJM ${selectedYear} mis à jour avec succès`
        });
  
        // Refresh the consultants list
        queryClient.invalidateQueries({ queryKey: ['consultants'] });
        
        setEditingId(null);
        setEditingValues({ tjm: 0, cjm: 0 });
      } catch (error) {
        console.error('Error updating consultant:', error);
        toast({
          title: "Erreur",
          description: "Impossible de mettre à jour les valeurs",
          variant: "destructive"
        });
      }
    };
  
    return (
      <div className="space-y-4">
        {/* Year Filter */}
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">Année :</span>
          <Select value={selectedYear} onValueChange={setSelectedYear}>
            <SelectTrigger className="w-[120px]">
              <SelectValue placeholder="Année" />
            </SelectTrigger>
            <SelectContent>
              {AVAILABLE_YEARS.map((year) => (
                <SelectItem key={year} value={year}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nom</TableHead>
                <TableHead>TJM {selectedYear}</TableHead>
                <TableHead>CJM {selectedYear}</TableHead>
                <TableHead className="w-[100px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
          <TableBody>
            {consultants?.slice().sort((a, b) => (a.full_name || '').localeCompare(b.full_name || '')).map((consultant) => (
                <TableRow key={consultant.id}>
                  <TableCell>{consultant.full_name}</TableCell>
                  <TableCell>
                    {editingId === consultant.id ? (
                      <Input
                        type="number"
                        value={editingValues.tjm}
                        onChange={(e) => setEditingValues(prev => ({ 
                          ...prev, 
                          tjm: parseFloat(e.target.value) || 0 
                        }))}
                        className="w-24"
                      />
                    ) : (
                      `${getTJM(consultant.tjm, selectedYear)}€`
                    )}
                  </TableCell>
                  <TableCell>
                    {editingId === consultant.id ? (
                      <Input
                        type="number"
                        value={editingValues.cjm}
                        onChange={(e) => setEditingValues(prev => ({ 
                          ...prev, 
                          cjm: parseFloat(e.target.value) || 0 
                        }))}
                        className="w-24"
                      />
                    ) : (
                      `${getCJM(consultant.cjm, selectedYear)}€`
                    )}
                  </TableCell>
                  <TableCell>
                    {editingId === consultant.id ? (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleSave(consultant)}
                        >
                          <Check className="h-4 w-4 text-green-600" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={handleCancel}
                        >
                          <X className="h-4 w-4 text-red-600" />
                        </Button>
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleEdit(consultant)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    );
  }
