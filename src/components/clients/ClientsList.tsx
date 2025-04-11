import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Card, CardContent } from "@/components/ui/card";

interface Client {
  id: string;
  name: string;
  type: string;
  sector: string;
  // add other client fields you have
}

export function ClientsList() {
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const { data, isLoading } = useQuery({
    queryKey: ["clients", currentPage],
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("clients")
        .select("*", { count: "exact" })
        .range((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage - 1)
        .order('name', { ascending: true });

      if (error) throw error;
      return { clients: data as Client[], total: count || 0 };
    },
  });

  const totalPages = Math.ceil((data?.total || 0) / itemsPerPage);

  if (isLoading) {
    return <div>Chargement...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4">
        {data?.clients.map((client) => (
          <Card key={client.id}>
            <CardContent className="p-4">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="font-semibold">{client.name}</h3>
                  <div className="text-sm text-muted-foreground">
                    {client.sector} • {client.type}
                  </div>
                </div>
                {/* Add any actions you want here */}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          Page {currentPage} sur {totalPages}
        </div>
        
        <Pagination>
          <PaginationContent>
            <PaginationItem>
              {currentPage > 1 ? (
                <PaginationPrevious onClick={() => setCurrentPage(p => Math.max(1, p - 1))} />
              ) : (
                <PaginationPrevious className="pointer-events-none opacity-50" />
              )}
            </PaginationItem>
            <PaginationItem>
              {currentPage < totalPages ? (
                <PaginationNext onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} />
              ) : (
                <PaginationNext className="pointer-events-none opacity-50" />
              )}
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>
    </div>
  );
} 