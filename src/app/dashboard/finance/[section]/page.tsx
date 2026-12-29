import Workspace from "../Workspace";

export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string,string|string[]|undefined>>;
}) {
  const [{ section }, query] = await Promise.all([params, searchParams]);
  const period=typeof query.period==="string"?query.period:undefined;
  return <Workspace section={section} reconciliationPeriod={period} ledgerQuery={query} />;
}
