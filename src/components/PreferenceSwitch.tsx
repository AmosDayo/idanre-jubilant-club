import type {ReactNode} from "react";
export default function PreferenceSwitch({label,description,checked,disabled,onChange,status}:{label:string;description?:ReactNode;checked:boolean;disabled?:boolean;onChange:(value:boolean)=>void;status?:ReactNode}){
 return <div className="prefs-control"><label className="prefs-switch"><span className="prefs-copy"><strong>{label}</strong>{description&&<small>{description}</small>}</span><input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={e=>onChange(e.target.checked)}/></label>{status}</div>;
}
