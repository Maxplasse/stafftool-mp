import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useState } from "react";
import { MissionDetailsDialog } from "./MissionDetailsDialog";

export function MissionsTable({ missions }: { missions: Mission[] }) {
  const [selectedMission, setSelectedMission] = useState<Mission | null>(null);

  return (
    <>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Mission</TableHead>
              <TableHead className="ml-8">Client</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead>Consultants</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {missions.map((mission) => (
              <TableRow 
                key={mission.id}
                className="cursor-pointer hover:bg-muted/50"
                onClick={() => setSelectedMission(mission)}
              >
                <TableCell className="font-medium">{mission.name}</TableCell>
                <TableCell className="ml-8">{mission.client}</TableCell>
                <TableCell>{mission.type}</TableCell>
                <TableCell>{mission.status}</TableCell>
                <TableCell>{mission.consultants?.join(", ")}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <MissionDetailsDialog
        open={!!selectedMission}
        onOpenChange={(open) => !open && setSelectedMission(null)}
        mission={selectedMission!}
      />
    </>
  );
} 