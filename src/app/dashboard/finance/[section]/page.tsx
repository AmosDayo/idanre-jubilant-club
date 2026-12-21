import Workspace from "../Workspace";

export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ period?: string }>;
}) {
  const [{ section }, { period }] = await Promise.all([params, searchParams]);
  return <Workspace section={section} reconciliationPeriod={period} />;
}
