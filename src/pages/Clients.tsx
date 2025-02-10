
import { CreateClientForm } from "@/components/clients/CreateClientForm";

export default function Clients() {
  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Nos Clients</h1>
      </div>
      <div className="max-w-2xl">
        <CreateClientForm />
      </div>
    </div>
  );
}
