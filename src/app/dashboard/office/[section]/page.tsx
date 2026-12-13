import Workspace from "../Workspace";
export const dynamic="force-dynamic";
export default async function Page({params}:{params:Promise<{section:string}>}){return <Workspace section={(await params).section}/>}