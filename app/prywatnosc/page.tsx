import LegalPage from "@/components/LegalPage";
import { PRYWATNOSC } from "@/lib/legal";

export const metadata = { title: "Polityka prywatności | Firtel" };

export default function Page() {
  return <LegalPage doc={PRYWATNOSC} />;
}
