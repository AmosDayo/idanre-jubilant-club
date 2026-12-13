import PortalNav from "./PortalNav";
export default function MemberNavigation({ userId }: { userId: string }) {
  return <PortalNav userId={userId} />;
}
