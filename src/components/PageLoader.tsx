import Image from "next/image";
import {brandAssets} from "@/lib/brand-assets.generated";
import "./page-loader.css";

export default function PageLoader(){
 return <div className="ijc-page-loader" role="status" aria-live="polite" aria-atomic="true">
  <div className="ijc-loader-card">
   <div className="ijc-loader-emblem" aria-hidden="true">
    <span className="ijc-loader-ring"/>
    <span className="ijc-loader-ring inner"/>
    <Image src={brandAssets.mark} alt="" width={72} height={72} priority unoptimized/>
   </div>
   <span className="ijc-loader-kicker">HERITAGE · SERVICE · FELLOWSHIP</span>
   <h2>Idanre Jubilant Club</h2>
   <p>Preparing your page<span aria-hidden="true">…</span></p>
   <div className="ijc-loader-track" aria-hidden="true"><span/></div>
  </div>
 </div>;
}
