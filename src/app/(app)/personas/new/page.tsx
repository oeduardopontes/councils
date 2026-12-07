import { requireUser } from "@/lib/auth";
import { isDemoMode } from "@/lib/llm";
import { NewPersonaWizard } from "@/components/new-persona-wizard";

export const metadata = { title: "New persona" };
export const dynamic = "force-dynamic";

export default async function NewPersonaPage() {
  await requireUser();
  return <NewPersonaWizard demo={isDemoMode()} />;
}
