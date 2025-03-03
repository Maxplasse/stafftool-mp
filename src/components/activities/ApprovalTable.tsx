import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useState } from "react";
import { CRAApprovalDialog } from "./CRAApprovalDialog";

interface Profile {
  id: string;
  full_name: string;
}

interface CRAStatus {
  profileId: string;
  month: string;
  status: 'en_attente' | 'soumis' | 'valide';
}

export function ApprovalTable() {
  const [selectedCRA, setSelectedCRA] = useState<CRAStatus | null>(null);
  
  const { data: profiles } = useQuery({
    queryKey: ['profiles'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name')
        .order('full_name');
      
      if (error) throw error;
      return data as Profile[];
    }
  });

  const { data: cras } = useQuery({
    queryKey: ['cras-status'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cra')
        .select('id, user_id, days_values, status, month');
      
      if (error) throw error;
      return data;
    }
  });

  // Get all months from CRAs
  const months = cras ? [...new Set(cras.map(cra => cra.month))].sort() : [];

  // Get status for each profile and month
  const getStatus = (profileId: string, month: string) => {
    const profileCRAs = cras?.filter(cra => 
      cra.user_id === profileId && 
      Object.keys(cra.days_values || {}).some(date => date.startsWith(month))
    );

    if (!profileCRAs?.length) return 'en_attente';
    
    // If any CRA is validated, show as validated
    if (profileCRAs.some(cra => cra.status === 'valide')) return 'valide';
    // If any CRA is submitted, show as submitted
    if (profileCRAs.some(cra => cra.status === 'soumis')) return 'soumis';
    // Otherwise, show as pending
    return 'en_attente';
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'en_attente': return 'En attente';
      case 'soumis': return 'Soumis';
      case 'valide': return 'Validé';
      default: return status;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'en_attente': return 'bg-yellow-100 text-yellow-800';
      case 'soumis': return 'bg-blue-100 text-blue-800';
      case 'valide': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="space-y-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Consultant</TableHead>
            {months.map(month => (
              <TableHead key={month}>{month}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {profiles?.map(profile => (
            <TableRow key={profile.id}>
              <TableCell>{profile.full_name}</TableCell>
              {months.map(month => {
                const status = getStatus(profile.id, month);
                return (
                  <TableCell key={month}>
                    <Button
                      variant="ghost"
                      className={`${getStatusColor(status)} w-full`}
                      onClick={() => setSelectedCRA({
                        profileId: profile.id,
                        month,
                        status
                      })}
                    >
                      {getStatusLabel(status)}
                    </Button>
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <CRAApprovalDialog
        open={!!selectedCRA}
        onOpenChange={(open) => !open && setSelectedCRA(null)}
        profileId={selectedCRA?.profileId}
        month={selectedCRA?.month}
        status={selectedCRA?.status}
      />
    </div>
  );
} 