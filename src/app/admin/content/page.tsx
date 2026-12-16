import AdminContentEditor from "@/components/AdminContentEditor";
import PublicPublishing from "@/components/PublicPublishing";

export default function AdminContentPage() {
  return <div className="mx-auto max-w-5xl px-5 py-9">
    <div className="eyebrow">Content management</div>
    <h1 className="serif mt-2 text-4xl text-slate-900">Website content</h1>
    <p className="mt-2 text-slate-500">Edit homepage messaging, club values, leadership, and public navigation.</p>
    <section className="panel mt-7 p-5 md:p-7"><AdminContentEditor section="content"/></section>
    <section className="panel mt-6 p-4 md:p-6"><PublicPublishing/></section>
  </div>;
}
