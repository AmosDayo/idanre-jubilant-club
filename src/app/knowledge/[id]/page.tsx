import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function Source({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { data } = await (
    await createClient()
  ).rpc("jubilant_source", { doc: id });
  if (!data) notFound();
  return (
    <main className="mx-auto max-w-3xl p-6 py-14">
      <Link href="/">← Idanre Jubilant Club</Link>
      <header className="my-6 rounded-3xl bg-[#102b3f] p-8 text-white">
        <small>
          {data.kind} · Approved {data.approved.slice(0, 10)}
        </small>
        <h1 className="serif mt-3 text-4xl">{data.title}</h1>
      </header>
      <article className="whitespace-pre-wrap break-words leading-8">
        {data.body}
      </article>
    </main>
  );
}
