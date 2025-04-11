import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Building2, Plus, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { ClientForm } from "@/components/clients/ClientForm";
import { supabase } from "@/integrations/supabase/client";
import { useAuthCheck } from "@/hooks/useAuthCheck";
import { Input } from "@/components/ui/input";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

// Define the client interface
interface Client {
  id: string;
  name: string;
  sector: string;
  type: string;
  contact_name?: string;
  logo_url?: string;
}

export default function Clients() {
  useAuthCheck();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const { data, isLoading } = useQuery({
    queryKey: ["clients", currentPage],
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("clients")
        .select("*", { count: "exact" })
        .order('name', { ascending: true });
      if (error) throw error;
      return { clients: data as Client[] || [], total: count || 0 };
    },
  });

  // Add the role check query
  const { data: userProfile } = useQuery({
    queryKey: ['user-profile'],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;

      const { data } = await supabase
        .from('profiles')
        .select(`
          id,
          user_roles!inner (
            role
          )
        `)
        .eq('id', session.user.id)
        .single();
      
      return data?.user_roles?.[0] || null;
    }
  });

  // Fixed search functionality
  const filteredClients = (data?.clients || []).filter((client) => {
    const searchTerm = searchQuery.toLowerCase();
    return (
      client.name?.toLowerCase().includes(searchTerm) ||
      client.sector?.toLowerCase().includes(searchTerm) ||
      client.type?.toLowerCase().includes(searchTerm)
    );
  }).sort((a, b) => a.name.localeCompare(b.name));

  const paginatedClients = filteredClients.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const totalPages = Math.ceil(filteredClients.length / itemsPerPage);

  // Helper function to get page numbers to display
  const getPageNumbers = () => {
    const pages = [];
    if (totalPages <= 3) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    pages.push(1);
    if (currentPage > 2) pages.push('...');
    if (currentPage !== 1 && currentPage !== totalPages) pages.push(currentPage);
    if (currentPage < totalPages - 1) pages.push('...');
    if (totalPages > 1) pages.push(totalPages);
    
    return pages;
  };

  const getTypeColor = (type: string) => {
    const colors: Record<string, string> = {
      "Startup": "bg-blue-100 text-blue-800",
      "SMB": "bg-green-100 text-green-800",
      "Grand compte": "bg-purple-100 text-purple-800",
      "Asso": "bg-orange-100 text-orange-800",
      "Scaleup": "bg-pink-100 text-pink-800",
    };
    return colors[type] || "bg-gray-100 text-gray-800";
  };

  const handleClientSelect = (client: Client) => {
    setSelectedClient(client);
    setIsOpen(true);
  };

  const handleClose = () => {
    setIsOpen(false);
    setSelectedClient(null);
  };

  return (
    <div className="p-6">
      <div className="flex items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold">Nos clients</h1>
        
        <div className="flex-1 flex justify-center">
          <div className="relative w-[400px]">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Rechercher un client, un secteur, une typologie"
              className="pl-8"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {userProfile?.role !== 'consultant' && (
          <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetTrigger asChild>
              <Button onClick={() => setSelectedClient(null)}>
                <Plus className="mr-2 h-4 w-4" />
                Ajouter un client
              </Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>
                  {selectedClient ? "Modifier le client" : "Ajouter un client"}
                </SheetTitle>
              </SheetHeader>
              <ClientForm onClose={handleClose} client={selectedClient} />
            </SheetContent>
          </Sheet>
        )}
      </div>

      {/* Update client count to use filteredClients */}
      <div className="text-sm text-muted-foreground">
        {filteredClients.length} client{filteredClients.length > 1 ? 's' : ''} trouvé{filteredClients.length > 1 ? 's' : ''}
      </div>

      {/* Add margin-top to the table container */}
      <div className="rounded-[8px] overflow-hidden mt-4">
        <Table className="w-full caption-bottom text-sm">
          <TableHeader className="bg-slate-50">
            <TableRow className="h-12 hover:bg-transparent border-b">
              <TableHead className="font-medium text-base first:rounded-tl-[8px] bg-slate-50">
                Client
              </TableHead>
              <TableHead className="font-medium text-base bg-slate-50">
                Secteur
              </TableHead>
              <TableHead className="font-medium text-base bg-slate-50">
                Type
              </TableHead>
              <TableHead className="font-medium text-base last:rounded-tr-[8px] bg-slate-50">
                Statut
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedClients.map((client) => (
              <TableRow
                key={client.id}
                className="cursor-pointer hover:bg-muted/50 border-b last:border-b-0"
                onClick={() => handleClientSelect(client)}
              >
                <TableCell className="py-4">
                  <div className="flex items-center gap-4">
                    <Avatar className="h-10 w-10">
                      {client.logo_url ? (
                        <AvatarImage src={client.logo_url} alt={client.name} />
                      ) : (
                        <AvatarFallback className="bg-slate-100">
                          <Building2 className="h-5 w-5 text-slate-600" />
                        </AvatarFallback>
                      )}
                    </Avatar>
                    <div className="space-y-1">
                      <div className="font-medium text-base">{client.name}</div>
                      <div className="text-sm text-slate-500">
                        {client.contact_name}
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="py-4 text-slate-500">
                  {client.sector}
                </TableCell>
                <TableCell className="py-4">
                  <Badge 
                    variant="secondary" 
                    className={getTypeColor(client.type)}
                  >
                    {client.type}
                  </Badge>
                </TableCell>
                <TableCell className="py-4">
                  <Badge 
                    variant="secondary"
                    className="bg-green-100 text-green-800 hover:bg-green-100"
                  >
                    Actif
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Updated Pagination controls */}
      <div className="flex items-center justify-center mt-6 gap-2">
        <Button
          variant="outline"
          size="icon"
          className="h-10 w-10 rounded-lg"
          onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
          disabled={currentPage === 1}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        
        {getPageNumbers().map((pageNum, index) => (
          <Button
            key={index}
            variant={pageNum === currentPage ? "default" : "outline"}
            className={`h-10 w-10 rounded-lg ${
              pageNum === currentPage ? "bg-orange-400 hover:bg-orange-400" : ""
            }`}
            onClick={() => typeof pageNum === 'number' ? setCurrentPage(pageNum) : null}
            disabled={typeof pageNum !== 'number'}
          >
            {pageNum}
          </Button>
        ))}

        <Button
          variant="outline"
          size="icon"
          className="h-10 w-10 rounded-lg"
          onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
          disabled={currentPage === totalPages}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
