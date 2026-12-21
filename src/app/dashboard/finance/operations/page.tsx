import { redirect } from "next/navigation";

export default function LegacyOperationsRoute() {
  redirect("/dashboard/finance/reports");
}
