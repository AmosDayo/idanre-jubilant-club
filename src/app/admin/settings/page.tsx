import AdminContentEditor from "@/components/AdminContentEditor";

export default function AdminSettingsPage() {
  return <div className="mx-auto max-w-5xl px-5 py-9">
    <div className="eyebrow">Public site configuration</div>
    <h1 className="serif mt-2 text-4xl text-slate-900">Social & contact settings</h1>
    <p className="mt-2 text-slate-500">Set official social media destinations and the public contact email used by the homepage footer.</p>
    <section className="panel mt-7 p-5 md:p-7"><AdminContentEditor section="settings"/></section>
  </div>;
}
