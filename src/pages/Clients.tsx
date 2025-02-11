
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
import { Building2, Plus, Search } from "lucide-react";
import { ClientForm } from "@/components/clients/ClientForm";
import { supabase } from "@/integrations/supabase/client";
import { useAuthCheck } from "@/hooks/useAuthCheck";
import { Input } from "@/components/ui/input";

export default function Clients() {
  useAuthCheck();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const { data: clients = [], isLoading } = useQuery({
    queryKey: ["clients"],
    queryFn: async () => {
      const { data, error } = await supabase.from("clients").select("*");
      if (error) throw error;
      return data;
    },
  });

  const filteredClients = clients.filter((client) => {
    const searchTerm = searchQuery.toLowerCase();
    return (
      client.name.toLowerCase().includes(searchTerm) ||
      client.sector.toLowerCase().includes(searchTerm) ||
      client.type.toLowerCase().includes(searchTerm)
    );
  });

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

  const handleClientSelect = (client: any) => {
    setSelectedClient(client);
    setIsOpen(true);
  };

  const handleClose = () => {
    setIsOpen(false);
    setSelectedClient(null);
  };

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Nos clients</h1>
        
        <div className="flex items-center gap-4 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Recherche par client, secteur, typologie"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>

        <Sheet open={isOpen} onOpenChange={setIsOpen}>
          <SheetTrigger asChild>
            <Button onClick={() => setIsOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Ajouter client
            </Button>
          </SheetTrigger>
          <SheetContent className="w-[600px]">
            <SheetHeader>
              <SheetTitle>{selectedClient ? `Modifier ${selectedClient.name}` : "Créer un nouveau client"}</SheetTitle>
            </SheetHeader>
            <ClientForm onClose={handleClose} client={selectedClient} />
          </SheetContent>
        </Sheet>
      </div>

      <div className="rounded-lg border bg-card">
        {isLoading ? (
          <div className="p-4">Chargement des clients...</div>
        ) : filteredClients.length === 0 ? (
          <div className="p-4 text-muted-foreground">Aucun client pour le moment.</div>
        ) : (
          <div className="divide-y">
            <div className="grid grid-cols-3 p-2 bg-accent/50 font-medium">
              <div>Client</div>
              <div>Secteur</div>
              <div>Typologie</div>
            </div>
            
            {filteredClients.map((client) => (
              <div
                key={client.id}
                onClick={() => handleClientSelect(client)}
                className="grid grid-cols-3 py-2 px-4 items-center hover:bg-accent/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center space-x-3">
                  <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                    <Building2 className="h-4 w-4 text-primary" />
                  </div>
                  <div className="font-medium">{client.name}</div>
                </div>
                <div className="text-muted-foreground">{client.sector}</div>
                <div>
                  <Badge className={`${getTypeColor(client.type)}`}>
                    {client.type}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
