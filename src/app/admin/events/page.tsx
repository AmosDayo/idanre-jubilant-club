import AdminContentEditor from "@/components/AdminContentEditor";
import AdminEvents from "@/components/AdminEvents";

export default function AdminEventsPage() {
  return <div className="mx-auto max-w-7xl px-5 py-9">
    <div className="eyebrow">Club calendar</div>
    <h1 className="serif mt-2 text-4xl text-slate-900">Events & announcements</h1>
    <p className="mt-2 text-slate-600">Publish events, collect RSVPs, and notify members about upcoming gatherings.</p>
    <section className="panel mt-7 p-5 md:p-7"><h2 className="serif mb-2 text-2xl text-[#102b3f]">Public homepage banner</h2><p className="mb-5 text-sm text-slate-600">A brief notice shown on the public landing page. Use Member announcements for member notifications.</p><AdminContentEditor section="announcements"/></section>
    <section className="panel mt-7 p-5 md:p-7"><h2 className="serif mb-5 text-2xl text-[#102b3f]">Event schedule</h2><AdminEvents/></section>
  </div>;
}
