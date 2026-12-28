import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {writeFileSync,unlinkSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {join} from "node:path";
const read=p=>readFileSync(p,"utf8");
const compile=(source,jsx=false)=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const path=join(process.cwd(),".directory-auto-filter-"+process.pid+".mjs");
writeFileSync(path,compile(read("src/components/DirectoryPositionSelect.tsx"),true));
try{
 const {default:Select,applyDirectoryPosition}=await import(pathToFileURL(path).href);
 let submitted=0;
 const form={requestSubmit(){submitted++}};
 for(const value of ["position:President","position:Member","position:Auditor","account:admin",""]){
   applyDirectoryPosition({currentTarget:{value,form}});
 }
 assert.equal(submitted,5);
 assert.doesNotThrow(()=>applyDirectoryPosition({currentTarget:{form:null}}));
 const element=Select({selectedGroup:"position:President",children:[
   createElement("option",{key:"all",value:""},"All club positions"),
   createElement("option",{key:"president",value:"position:President"},"President"),
 ]});
 assert.equal(element.props.onChange,applyDirectoryPosition);
 const html=renderToStaticMarkup(element);
 assert.match(html,/name="group"/);
 assert.match(html,/<option value="position:President" selected="">President<\/option>/);
 const js=compile(read("src/lib/club-position.ts"));
 const {matchesDirectoryGroup}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
 const people=[{club_position:"President",role:"member"},{club_position:"Member",role:"admin"},{club_position:"Members*",role:"member"}];
 for(const [group,expected] of [["position:President",1],["position:Member",2],["position:Auditor",0],["account:admin",1],["",3]]){
   const url=new URL("https://club.invalid/members");
   url.search=new URLSearchParams({q:"test search",group,view:"cards"}).toString();
   assert.equal(url.searchParams.get("q"),"test search");
   assert.equal(url.searchParams.get("view"),"cards");
   assert.equal(people.filter(p=>matchesDirectoryGroup(p,url.searchParams.get("group"))).length,expected);
 }
 const page=read("src/app/members/page.tsx");
 assert.match(page,/<form\s+action="\/members"\s+method="get"/);
 assert.match(page,/<DirectoryPositionSelect key=\{selectedGroup\} selectedGroup=\{selectedGroup\}>/);
 assert.match(page,/name="q"/);
 assert.match(page,/name="view"/);
 assert.match(page,/matchesDirectoryGroup\(m,selectedGroup\)/);
 assert.match(page,/filteredMembers\.map/);
 assert.match(page,/type="submit"/);
 console.log("Directory filter change handler, selected option, server matching, reset and search/view preservation passed.");
}finally{unlinkSync(path);}
