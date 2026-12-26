import RoleNavigation from "@/components/RoleNavigation";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Office from "./Office";

export default async function OfficePage({
  section = "",meetingId,
}: {
  section?: string;meetingId?:string;
}) {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return (
      <main className="p-8">
        The club workspace is temporarily unavailable. Please try again later.
      </main>
    );
  }
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await db
    .from("profiles")
    .select("role,membership_status")
    .eq("id", user.id)
    .single();
  if (data?.role === "admin") {
    const { data: assurance } =
      await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance?.currentLevel !== "aal2") redirect("/admin-security");
  } else if (
    !data ||
    !["Active", "Dues Paid"].includes(data.membership_status)
  ) {
    redirect("/dashboard");
  }
  if (section === "roles") redirect(data.role === "admin" ? "/admin/roles" : "/dashboard/office/officers");
  return (
    <>
      {process.env.VERCEL_ENV === "preview" && (
        <p className="bg-amber-100 px-5 py-3 text-center text-sm text-amber-950">
          Preview environment. Confirm the connected database before making
          changes.
        </p>
      )}
      <RoleNavigation role={data.role} userId={user.id} />
      <Office key={section+":"+(meetingId||"")} section={section} meetingId={meetingId} />
    </>
  );
}
