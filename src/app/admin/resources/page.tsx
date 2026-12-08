import AdminResources from "@/components/AdminResources";

export default function AdminResourcesPage() {
  return <div className="mx-auto max-w-7xl px-5 py-9">
    <h1 className="serif text-4xl text-slate-900">Member resources</h1>
    <p className="mt-2 text-slate-600">Manage links to club forms, meeting documents, policies, and project materials.</p>
    <section className="panel mt-7 p-5 md:p-7"><AdminResources/></section>
  </div>;
}
