"use client";
import {useEffect,useState} from "react";
import PreferenceSwitch from "./PreferenceSwitch";
export default function AppearanceTheme(){
 const [dark,setDark]=useState<boolean|null>(null),[notice,setNotice]=useState("");
 useEffect(()=>{const sync=()=>{try{setDark(localStorage.getItem("ijc-theme")==="dark");}catch{setDark(null);setNotice("Theme storage is unavailable on this device.");}};sync();window.addEventListener("ijc-theme-changed",sync);window.addEventListener("storage",sync);return()=>{window.removeEventListener("ijc-theme-changed",sync);window.removeEventListener("storage",sync);};},[]);
 function change(value:boolean){try{localStorage.setItem("ijc-theme",value?"dark":"light");setDark(value);window.dispatchEvent(new Event("ijc-theme-changed"));setNotice("Theme saved on this device.");}catch{setNotice("Theme could not be saved on this device.");}}
 return dark===null?<p role="status">{notice||"Checking theme…"}</p>:<PreferenceSwitch label="Dark appearance" description="Apply dark mode on this device." checked={dark} onChange={change} status={notice&&<p className="prefs-feedback" role="status">{notice}</p>}/>;
}
