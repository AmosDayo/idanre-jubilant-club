import AdminAnnouncements from "@/components/AdminAnnouncements";

export default function AdminAnnouncementsPage() {
  return <div className="mx-auto max-w-7xl px-5 py-9">
    <h1 className="serif text-4xl text-slate-900">Member announcements</h1>
    <p className="mt-2 text-slate-600">Publish club updates to the member portal and notify members by email.</p>
    <section className="panel mt-7 p-5 md:p-7"><AdminAnnouncements/></section>
  </div>;
}
