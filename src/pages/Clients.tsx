
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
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
import { Building2, Plus } from "lucide-react";
import { CreateClientForm } from "@/components/clients/CreateClientForm";
import { supabase } from "@/integrations/supabase/client";
import { Separator } from "@/components/ui/separator";

export default function Clients() {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<any>(null);

  const { data: clients = [], isLoading } = useQuery({
    queryKey: ["clients"],
    queryFn: async () => {
      const { data, error } = await supabase.from("clients").select("*");
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/login");
      }
    };

    checkAuth();
  }, [navigate]);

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

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Nos clients</h1>
        <Sheet open={isOpen} onOpenChange={setIsOpen}>
          <SheetTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Ajouter client
            </Button>
          </SheetTrigger>
          <SheetContent className="w-[600px]">
            <SheetHeader>
              <SheetTitle>Créer un nouveau client</SheetTitle>
            </SheetHeader>
            <CreateClientForm onClose={() => setIsOpen(false)} />
          </SheetContent>
        </Sheet>
      </div>

      <div className="rounded-lg border bg-card">
        {isLoading ? (
          <div className="p-4">Chargement des clients...</div>
        ) : clients.length === 0 ? (
          <div className="p-4 text-muted-foreground">Aucun client pour le moment.</div>
        ) : (
          <div className="divide-y">
            {/* Header */}
            <div className="grid grid-cols-3 p-2 bg-accent/50 font-medium">
              <div>Client</div>
              <div>Secteur</div>
              <div>Typologie</div>
            </div>
            
            {/* Client rows */}
            {clients.map((client) => (
              <Sheet key={client.id}>
                <SheetTrigger asChild>
                  <div className="grid grid-cols-3 py-2 px-4 items-center hover:bg-accent/50 transition-colors cursor-pointer">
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
                </SheetTrigger>
                <SheetContent>
                  <SheetHeader>
                    <SheetTitle>Modifier {client.name}</SheetTitle>
                  </SheetHeader>
                  <div className="mt-6">
                    <p className="text-muted-foreground">Fonctionnalité de modification à venir...</p>
                  </div>
                </SheetContent>
              </Sheet>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
