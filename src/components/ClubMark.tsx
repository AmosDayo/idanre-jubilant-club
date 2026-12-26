import Image from "next/image";
import {brandAssets} from "@/lib/brand-assets.generated";
/** Decorative mark beside the club name; the parent link provides the accessible name. */
export default function ClubMark({size=48}:{size?:number}){
 return <Image className="club-digital-mark" src={brandAssets.mark} alt="" aria-hidden="true" width={size} height={size} unoptimized/>;
}
