import Image from "next/image";
/** Decorative mark beside the club name; the parent link provides the accessible name. */
export default function ClubMark({size=48}:{size?:number}){
 return <Image className="club-digital-mark" src="/brand/jubilant-mark-v3.svg" alt="" aria-hidden="true" width={size} height={size} unoptimized/>;
}
