import { Image as ImageIcon } from "lucide-react";
import AdminContentEditor from "@/components/AdminContentEditor";
import AdminGallery from "@/components/AdminGallery";

export default function AdminMediaPage() {
  return <div className="mx-auto max-w-7xl px-5 py-9">
    <div className="eyebrow">Photo and video library</div>
    <h1 className="serif mt-2 text-4xl text-slate-900">Media manager</h1>
    <p className="mt-2 text-slate-500">Manage homepage imagery and the public gallery. Uploaded homepage images publish immediately.</p>
    <section className="panel mt-7 p-5 md:p-7"><div className="mb-5 flex items-center gap-3"><ImageIcon aria-hidden="true" className="text-[#075e4b]"/><div><h2 className="serif text-2xl text-[#102b3f]">Hero and section images</h2><p className="mt-1 text-sm text-slate-500">Choose the images displayed across the public homepage.</p></div></div><AdminContentEditor section="media"/></section>
    <section className="panel mt-7 p-5 md:p-7"><div className="mb-5"><div className="eyebrow">Public gallery</div><h2 className="serif mt-2 text-2xl text-[#102b3f]">Gallery photos and videos</h2><p className="mt-1 text-sm text-slate-500">Upload and remove media shown in the homepage gallery.</p></div><AdminGallery/></section>
  </div>;
}
