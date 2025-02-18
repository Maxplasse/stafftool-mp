import { Layout } from "@/components/layout/Layout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { MissionsList } from "@/components/expertises/MissionsList";
import { ConsultantsList } from "@/components/expertises/ConsultantsList";
import { ProfileShow } from "@/components/expertises/ProfileShow";
import { useState } from "react";

export default function Expertises() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProfile, setSelectedProfile] = useState<any>(null);

  if (selectedProfile) {
    return (
      <Layout>
        <div className="animate-fade-in p-6">
          <ProfileShow 
            profile={selectedProfile} 
            onBack={() => setSelectedProfile(null)} 
          />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="animate-fade-in space-y-4 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Expertises</h1>
          <div className="relative w-72">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input
              placeholder="Rechercher une expertise..."
              className="w-full pl-10"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <Tabs defaultValue="consultants" className="w-full">
          <TabsList className="mb-2">
            <TabsTrigger value="consultants">Consultants</TabsTrigger>
            <TabsTrigger value="missions">Missions</TabsTrigger>
          </TabsList>

          <TabsContent value="consultants">
            <ConsultantsList 
              searchQuery={searchQuery} 
              onProfileSelect={setSelectedProfile}
            />
          </TabsContent>

          <TabsContent value="missions">
            <MissionsList searchQuery={searchQuery} />
          </TabsContent>
        </Tabs>
      </div>
    </Layout>
  );
} 