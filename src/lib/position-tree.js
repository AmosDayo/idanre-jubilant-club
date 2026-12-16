export function buildPositionTree(roles, authorities){
 const nodes=new Map(),canonical=new Map(roles.map(r=>[r.trim().toLowerCase(),r]));
 const key=r=>"role:"+r;
 for(const r of roles)nodes.set(key(r),{id:key(r),label:r,role:r,children:[]});
 const parents=new Map();
 for(const r of roles){
 const raw=(authorities[r]||"").trim(), matched=canonical.get(raw.toLowerCase());
 if(matched)parents.set(key(r),key(matched));
 else{const label=raw||"Reporting authority not specified",id="authority:"+label.toLowerCase();if(!nodes.has(id))nodes.set(id,{id,label,role:null,children:[]});parents.set(key(r),id);}
 }
 const unresolved=new Set();
 for(const r of roles){let id=key(r),seen=new Set();while(parents.has(id)){if(seen.has(id)){for(const s of seen)unresolved.add(s);break;}seen.add(id);id=parents.get(id);}}
 if(unresolved.size){const id="authority:review";nodes.set(id,{id,label:"Reporting relationships require review",role:null,children:[]});for(const r of unresolved)parents.set(r,id);}
 const roots=[];for(const [id,node] of nodes){const parent=parents.get(id);if(parent&&nodes.has(parent))nodes.get(parent).children.push(node);else roots.push(node);}
 return roots.filter(n=>n.role||n.children.length);
}
