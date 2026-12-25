import LegalPage from "@/components/LegalPage";
import { REGULAMIN } from "@/lib/legal";

export const metadata = { title: "Regulamin | Firtel" };

export default function Page() {
  return <LegalPage doc={REGULAMIN} />;
}
