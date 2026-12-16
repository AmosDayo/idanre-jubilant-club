import PublicSite from "@/components/PublicSite";
import { notFound } from "next/navigation";
type Props = { params: Promise<{ section: string }> };
const pages: Record<string, string> = {
  about: "About us",
  leadership: "Leadership",
  projects: "Projects and impact",
  events: "News and events",
  gallery: "Gallery",
  finances: "Club finances",
  membership: "Membership",
  contact: "Contact",
};
export async function generateMetadata({ params }: Props) {
  return {
    title:
      (pages[(await params).section] || "Club") + " | Idanre Jubilant Club",
    description: "Explore "+(pages[(await params).section]||"the club")+" at Idanre Jubilant Club.",
  };
}
export default async function Page({ params }: Props) {
  const { section } = await params;
  if (!Object.hasOwn(pages, section)) notFound();
  return <PublicSite section={section} />;
}
