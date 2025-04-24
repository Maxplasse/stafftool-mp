import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConsultantsList } from "@/components/admin/ConsultantsList";
import { ConsultantsTargets } from "@/components/admin/ConsultantsTargets";
import { CRAManagement } from "@/components/admin/CRAManagement";
import { RevenueTargets } from "@/components/admin/RevenueTargets";
import { AbsenceManagement } from "@/components/admin/AbsenceManagement";

export default function Admin() {
  return (
    <div className="container py-6 space-y-6">
      <h1 className="text-2xl font-bold">Administration</h1>

      <Tabs defaultValue="consultants" className="w-full">
        <TabsList>
          <TabsTrigger value="consultants">Consultants</TabsTrigger>
          <TabsTrigger value="cra">CRA</TabsTrigger>
          <TabsTrigger value="revenue">CA Cible</TabsTrigger>
        </TabsList>

        <TabsContent value="consultants">
          <Tabs defaultValue="list" className="w-full mt-6">
            <TabsList>
              <TabsTrigger value="list">Nos consultants</TabsTrigger>
              <TabsTrigger value="targets">Consultants cibles</TabsTrigger>
              <TabsTrigger value="absences">Absences</TabsTrigger>
            </TabsList>

            <TabsContent value="list" className="mt-6">
              <ConsultantsList />
            </TabsContent>

            <TabsContent value="targets" className="mt-6">
              <ConsultantsTargets />
            </TabsContent>
            
            <TabsContent value="absences" className="mt-6">
              <AbsenceManagement />
            </TabsContent>
          </Tabs>
        </TabsContent>

        <TabsContent value="cra">
          <div className="mt-6">
            <CRAManagement />
          </div>
        </TabsContent>

        <TabsContent value="revenue">
          <div className="mt-6">
            <RevenueTargets />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}