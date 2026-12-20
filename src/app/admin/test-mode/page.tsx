import { redirect } from "next/navigation";

export default function TestModeRedirect() {
  redirect("/admin/members?tab=test-accounts#test-account-tools");
}
