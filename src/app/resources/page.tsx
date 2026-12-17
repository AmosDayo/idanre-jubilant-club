import {ResourceWorkspace} from "./ResourceWorkspace";
export default function Page({searchParams}:{searchParams:Promise<{q?:string;category?:string}>}){return <ResourceWorkspace searchParams={searchParams}/>;}
