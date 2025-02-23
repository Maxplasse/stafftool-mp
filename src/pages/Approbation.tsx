import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, Calendar as CalendarIcon } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MissionDetailsDialog } from "@/components/approbation/MissionDetailsDialog";
import AbsenceApprobation from "@/components/approbation/AbsenceApprobation";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const months = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Aout", "Sept.", "Octobre", "Nov.", "Déc."
];

export default function Approbation() {
  const [selectedConsultant, setSelectedConsultant] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);

  const { data: managedConsultants, error } = useQuery({
    queryKey: ["managed-consultants"],
    queryFn: async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        console.log('Current user:', user);

        // First get the current user's profile to see their managed list
        const { data: currentUserProfile } = await supabase
          .from('profiles')
          .select('managed')
          .eq('id', user.id)
          .single();

        console.log('Current user managed list:', currentUserProfile?.managed);

        // Get profiles where current user's ID is in their managed array
        const { data: profiles, error: profilesError } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', currentUserProfile?.managed || []);

        console.log('Profiles query error:', profilesError);
        console.log('Found profiles:', profiles);

        // If we have profiles, get their CRA validations
        if (profiles?.length > 0) {
          const { data: validations } = await supabase
            .from('cra_validations')
            .select('*')
            .in('consultant_id', profiles.map(p => p.id))
            .gte('month', `${selectedYear}-01-01`)
            .lte('month', `${selectedYear}-12-31`);

          // Combine the data
          return profiles.map(consultant => ({
            ...consultant,
            statuses: validations
              ?.filter(v => v.consultant_id === consultant.id)
              .reduce((acc, v) => ({
                ...acc,
                [new Date(v.month).getMonth()]: v.status
              }), {})
          }));
        }

        return [];
      } catch (err) {
        console.error('Error:', err);
        throw err;
      }
    }
  });

  // Log query results
  console.log('Query result:', { data: managedConsultants, error });

  return (
    <div className="animate-fade-in space-y-8 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Approbation</h1>
      </div>

      <Tabs defaultValue="cra" className="w-full">
        <div className="flex items-center justify-between mb-6 sticky top-0 bg-white z-10">
          <TabsList>
            <TabsTrigger value="cra" className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              CRA
            </TabsTrigger>
            <TabsTrigger value="absence" className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4" />
              Absence
            </TabsTrigger>
          </TabsList>

          <Select
            value={selectedYear.toString()}
            onValueChange={(value) => setSelectedYear(parseInt(value))}
          >
            <SelectTrigger className="w-[100px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={(currentYear - 1).toString()}>{currentYear - 1}</SelectItem>
              <SelectItem value={currentYear.toString()}>{currentYear}</SelectItem>
              <SelectItem value={(currentYear + 1).toString()}>{currentYear + 1}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <TabsContent value="cra">
          <div className="border rounded-lg">
            <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="sticky left-0 bg-white w-[200px]">Consultant</TableHead>
                    <TableHead>Janvier</TableHead>
                    <TableHead>Février</TableHead>
                    <TableHead>Mars</TableHead>
                    <TableHead>Avril</TableHead>
                    <TableHead>Mai</TableHead>
                    <TableHead>Juin</TableHead>
                    <TableHead>Juillet</TableHead>
                    <TableHead>Aout</TableHead>
                    <TableHead>Sept.</TableHead>
                    <TableHead>Octobre</TableHead>
                    <TableHead>Nov.</TableHead>
                    <TableHead>Déc.</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {managedConsultants?.map((consultant) => (
                    <TableRow key={consultant.id}>
                      <TableCell className="sticky left-0 bg-white font-medium">
                        {consultant.full_name}
                      </TableCell>
                      {months.map((month, index) => (
                        <TableCell key={month}>
                          <Badge
                            variant="secondary"
                            className={cn(
                              "cursor-pointer",
                              consultant.statuses?.[index] === 'validated' 
                                ? "bg-green-100 text-green-800 hover:bg-green-200"
                                : consultant.statuses?.[index] === 'en_attente'
                                ? "bg-yellow-100 text-yellow-800 hover:bg-yellow-200"
                                : "hover:bg-secondary"
                            )}
                            onClick={() => {
                              setSelectedConsultant(consultant.id);
                              setSelectedMonth(`${selectedYear}-${String(index + 1).padStart(2, '0')}`);
                            }}
                          >
                            {consultant.statuses?.[index] === 'validated' 
                              ? 'Validé' 
                              : consultant.statuses?.[index] === 'en_attente'
                              ? 'En attente'
                              : 'À remplir'}
                          </Badge>
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="absence">
          <div className="border rounded-lg">
            <AbsenceApprobation />
          </div>
        </TabsContent>
      </Tabs>

      <MissionDetailsDialog
        isOpen={!!selectedConsultant && !!selectedMonth}
        onClose={() => {
          setSelectedConsultant(null);
          setSelectedMonth(null);
        }}
        consultantId={selectedConsultant}
        month={selectedMonth}
      />
    </div>
  );
} 