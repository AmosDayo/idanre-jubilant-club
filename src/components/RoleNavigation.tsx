import AdminNavigation from "@/components/AdminNavigation";
import MemberNavigation from "@/components/MemberNavigation";

export default function RoleNavigation({ userId, role }: { userId: string; role: string }) {
  return role === "admin"
    ? <AdminNavigation/>
    : <MemberNavigation userId={userId}/>;
}
