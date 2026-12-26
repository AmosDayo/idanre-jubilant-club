import Link from "next/link";
import type {Metadata} from "next";
import {ArrowLeft} from "lucide-react";
import InstallClubApp from "@/components/InstallClubApp";
export const metadata:Metadata={title:"Install Jubilant | Idanre Jubilant Club",description:"Install the official club app directly from your browser."};
export default function InstallPage(){
 return <main className="ijc-install-page">
  <div className="ijc-install-page-inner">
   <Link href="/" className="access-back"><ArrowLeft size={16} aria-hidden="true"/> Back to website</Link>
   <h1 className="serif ijc-install-heading">Your club on your phone</h1>
   <InstallClubApp dedicated/>
  </div>
 </main>;
}
