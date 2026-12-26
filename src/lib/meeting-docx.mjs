// Minimal standards-compliant Office Open XML package, UTF-8, stored ZIP entries.
// No third-party service receives the private meeting text.
const encoder=new TextEncoder();
function crc32(bytes){let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
function zip(entries){
 const local=[],central=[];let offset=0,centralSize=0;
 for(const [name,content] of entries){const n=encoder.encode(name),data=encoder.encode(content),crc=crc32(data);
  const a=new Uint8Array(30+n.length),x=new DataView(a.buffer);x.setUint32(0,0x04034b50,true);x.setUint16(4,20,true);x.setUint16(6,0x800,true);x.setUint16(12,33,true);x.setUint32(14,crc,true);x.setUint32(18,data.length,true);x.setUint32(22,data.length,true);x.setUint16(26,n.length,true);a.set(n,30);local.push(a,data);
  const b=new Uint8Array(46+n.length),y=new DataView(b.buffer);y.setUint32(0,0x02014b50,true);y.setUint16(4,20,true);y.setUint16(6,20,true);y.setUint16(8,0x800,true);y.setUint16(14,33,true);y.setUint32(16,crc,true);y.setUint32(20,data.length,true);y.setUint32(24,data.length,true);y.setUint16(28,n.length,true);y.setUint32(42,offset,true);b.set(n,46);central.push(b);centralSize+=b.length;offset+=a.length+data.length;
 }
 const tail=new Uint8Array(22),t=new DataView(tail.buffer);t.setUint32(0,0x06054b50,true);t.setUint16(8,entries.length,true);t.setUint16(10,entries.length,true);t.setUint32(12,centralSize,true);t.setUint32(16,offset,true);
 const out=new Uint8Array(offset+centralSize+22);let at=0;for(const part of [...local,...central,tail]){out.set(part,at);at+=part.length;}return out;
}
const esc=s=>String(s||"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const p=(text,heading=false)=>'<w:p><w:pPr><w:spacing w:after="120"/>'+(heading?'<w:keepNext/>':'')+'</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>'+(heading?'<w:b/><w:color w:val="075E4B"/><w:sz w:val="32"/>':'<w:sz w:val="22"/>')+'</w:rPr><w:t xml:space="preserve">'+esc(text)+'</w:t></w:r></w:p>';
export function meetingDocx(title,sections){
 const body=p("IDANRE JUBILANT CLUB",true)+p(title,true)+sections.map(s=>p(s.title,true)+String(s.text||"").split(/\r?\n/).map(line=>p(line)).join("")).join("");
 return zip([
 ["[Content_Types].xml",'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
 ["_rels/.rels",'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
 ["word/document.xml",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>']
 ]);
}
