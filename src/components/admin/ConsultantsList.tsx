import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
  } from "@/components/ui/table";
  import { useConsultants } from "@/hooks/useConsultants";
  
  export function ConsultantsList() {
    const { data: consultants, isLoading } = useConsultants();
  
    if (isLoading) {
      return <div>Chargement...</div>;
    }
  
    return (
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nom</TableHead>
              <TableHead>TJM</TableHead>
              <TableHead>CJM</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {consultants?.map((consultant) => (
              <TableRow key={consultant.id}>
                <TableCell>{consultant.full_name}</TableCell>
                <TableCell>{consultant.tjm}€</TableCell>
                <TableCell>{consultant.cjm}€</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }