// Read-only synchronization. Never pass mutations or submission handlers.
export function startAutoRefresh(load:()=>void|Promise<unknown>,interval=30000,initial=true){
 let stopped=false,running=false,last=0;const lowData=()=>document.documentElement?.dataset?.ijcLowData==='true';
 async function run(){if(stopped||running||document.visibilityState==="hidden"||!navigator.onLine||Date.now()-last<1000)return;running=true;last=Date.now();try{await load();}catch{ /* Individual loaders own user-facing errors. */ }finally{running=false;}}
 const timer=window.setInterval(()=>{if(!lowData()||Date.now()-last>=Math.max(interval,120000))void run();},interval);
 const wake=()=>void run();
 document.addEventListener("visibilitychange",wake);window.addEventListener("focus",wake);window.addEventListener("online",wake);window.addEventListener("club-members-changed",wake);
 if(initial)void run();
 return ()=>{stopped=true;window.clearInterval(timer);document.removeEventListener("visibilitychange",wake);window.removeEventListener("focus",wake);window.removeEventListener("online",wake);window.removeEventListener("club-members-changed",wake);};
}
