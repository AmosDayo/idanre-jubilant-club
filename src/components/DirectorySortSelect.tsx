"use client";
export default function DirectorySortSelect({sort}:{sort:"az"|"za"}){
 return <select name="sort" defaultValue={sort} aria-label="Sort members by name" className="rounded-xl border p-2" onChange={e=>e.currentTarget.form?.requestSubmit()}><option value="az">Name: A–Z</option><option value="za">Name: Z–A</option></select>;
}
