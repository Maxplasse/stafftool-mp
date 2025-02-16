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
import { Badge } from "@/components/ui/badge";
import AbsenceApprobation from "@/components/approbation/AbsenceApprobation";

// This would come from your API/database
const consultants = [
  {
    name: "Alizée Dumas-Dewilde",
    months: {
      janvier: "Validé",
      février: "Validé",
      mars: "En cours",
      avril: null,
      mai: "Validé",
      juin: "Validé",
      juillet: null,
      aout: null,
      septembre: null,
      octobre: null,
      novembre: null,
      decembre: null,
    },
  },
  {
    name: "Dimitri Thibaut",
    months: {
      janvier: null,
      février: "Validé",
      mars: null,
      avril: null,
      mai: "Validé",
      juin: "Validé",
      juillet: null,
      aout: null,
      septembre: null,
      octobre: null,
      novembre: null,
      decembre: null,
    },
  },
  {
    name: "Marine Chouard",
    months: {
      janvier: null,
      février: "Validé",
      mars: null,
      avril: null,
      mai: "Validé",
      juin: "Validé",
      juillet: null,
      aout: null,
      septembre: null,
      octobre: null,
      novembre: null,
      decembre: null,
    },
  },
  {
    name: "Nayana Auscher",
    months: {
      janvier: null,
      février: null,
      mars: null,
      avril: null,
      mai: null,
      juin: null,
      juillet: null,
      aout: null,
      septembre: null,
      octobre: null,
      novembre: null,
      decembre: null,
    },
  },
];

export default function Approbation() {
  console.log("Approbation component mounted");
  return (
    <div className="animate-fade-in space-y-8 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Approbation</h1>
      </div>

      <Tabs defaultValue="cra" className="w-full">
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

        <TabsContent value="cra" className="space-y-6 mt-6">
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[200px]">Consultant</TableHead>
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
                {consultants.map((consultant) => (
                  <TableRow key={consultant.name}>
                    <TableCell className="font-medium">
                      {consultant.name}
                    </TableCell>
                    {Object.entries(consultant.months).map(([month, status]) => (
                      <TableCell key={month}>
                        {status && (
                          <Badge
                            variant="secondary"
                            className={
                              status === "Validé"
                                ? "bg-green-100 text-green-800 hover:bg-green-100"
                                : "bg-orange-100 text-orange-800 hover:bg-orange-100"
                            }
                          >
                            {status}
                          </Badge>
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="absence" className="space-y-6 mt-6">
          <div className="border rounded-lg">
            <AbsenceApprobation />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
} 