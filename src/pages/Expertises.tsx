import { Layout } from "@/components/layout/Layout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { 
  MissionsList, 
  ConsultantsList, 
  ProfileShow, 
  MissionShow 
} from "@/components/expertises";
import { useState } from "react";

export default function Expertises() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProfile, setSelectedProfile] = useState<any>(null);
  const [selectedMission, setSelectedMission] = useState<any>(null);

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

  if (selectedMission) {
    return (
      <Layout>
        <div className="animate-fade-in p-6">
          <MissionShow 
            mission={selectedMission} 
            onBack={() => setSelectedMission(null)} 
          />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="animate-fade-in space-y-4 p-6">
        <div className="grid grid-cols-4 items-center gap-4">
          <h1 className="text-2xl font-bold justify-self-start col-span-1">Expertises</h1>
          <div className="relative w-full justify-self-center col-span-2">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input
              placeholder="Rechercher par mission, client, expertise, ressources"
              className="w-full pl-10"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="col-span-1" />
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
            <MissionsList 
              searchQuery={searchQuery} 
              onMissionSelect={setSelectedMission}
            />
          </TabsContent>
        </Tabs>
      </div>
    </Layout>
  );
} 