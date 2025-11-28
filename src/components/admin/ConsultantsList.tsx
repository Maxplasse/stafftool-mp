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
  
  interface EditingConsultant {
    tjm: number;
    cjm: number;
  }
  
  export function ConsultantsList() {
    const { data: consultants, isLoading } = useConsultants();
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editingValues, setEditingValues] = useState<EditingConsultant>({ tjm: 0, cjm: 0 });
    const { toast } = useToast();
    const queryClient = useQueryClient();
  
    if (isLoading) {
      return <div>Chargement...</div>;
    }
  
    const handleEdit = (consultant: any) => {
      setEditingId(consultant.id);
      setEditingValues({
        tjm: consultant.tjm || 0,
        cjm: consultant.cjm || 0
      });
    };
  
    const handleCancel = () => {
      setEditingId(null);
      setEditingValues({ tjm: 0, cjm: 0 });
    };
  
    const handleSave = async (consultantId: string) => {
      try {
        const { error } = await supabase
          .from('profiles')
          .update({
            tjm: editingValues.tjm,
            cjm: editingValues.cjm
          })
          .eq('id', consultantId);
  
        if (error) throw error;
  
        toast({
          title: "Succès",
          description: "TJM et CJM mis à jour avec succès"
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
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nom</TableHead>
              <TableHead>TJM</TableHead>
              <TableHead>CJM</TableHead>
              <TableHead className="w-[100px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {consultants?.map((consultant) => (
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
                    `${consultant.tjm || 0}€`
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
                    `${consultant.cjm || 0}€`
                  )}
                </TableCell>
                <TableCell>
                  {editingId === consultant.id ? (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleSave(consultant.id)}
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
    );
  }