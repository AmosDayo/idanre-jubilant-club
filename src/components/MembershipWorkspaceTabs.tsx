import Link from "next/link";
import { SiteText } from "@/components/SiteLanguage";

const sections = [
  { id: "members", label: "Members", href: "/admin/members" },
  { id: "applications", label: "Applications", href: "/admin/applications" },
  { id: "invitations", label: "Invitations", href: "/admin/members?tab=invitations" },
  { id: "test-accounts", label: "Test accounts", href: "/admin/members?tab=test-accounts" },
] as const;

export default function MembershipWorkspaceTabs({ active }: { active: typeof sections[number]["id"] }) {
  return (
    <nav aria-label="Membership management sections" className="my-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      {sections.map(({ id, label, href }) => (
        <Link key={id} href={href} aria-current={id === active ? "page" : undefined}
          className={`btn justify-center text-center ${id === active ? "btn-primary" : "btn-outline"}`}>
          <SiteText>{label}</SiteText>
        </Link>
      ))}
    </nav>
  );
}
