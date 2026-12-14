// Minimal Open XML workbook. Text cells are always literal, never formulas.
type Cell = string | number;
const escapeXml = (s: string) =>
  s
    .replace(/[\p{Cc}]/gu, " ")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const ns = "http://schemas.openxmlformats.org/";
export function workbook(sheets: Record<string, Cell[][]>) {
  const files: Record<string, string> = {};
  const names = Object.keys(sheets);
  const rel = (items: string[]) =>
    '<Relationships xmlns="' +
    ns +
    'package/2006/relationships">' +
    items
      .map(
        (target, i) =>
          '<Relationship Id="r' +
          i +
          '" Type="' +
          ns +
          "officeDocument/2006/relationships/" +
          (target.endsWith("workbook.xml") ? "officeDocument" : "worksheet") +
          '" Target="' +
          target +
          '"/>',
      )
      .join("") +
    "</Relationships>";
  const paths = names.map((_, i) => "worksheets/sheet" + (i + 1) + ".xml");
  files["_rels/.rels"] = rel(["xl/workbook.xml"]);
  files["xl/_rels/workbook.xml.rels"] = rel(paths);
  files["[Content_Types].xml"] =
    '<Types xmlns="' +
    ns +
    'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    ["workbook.xml", ...paths]
      .map(
        (path, i) =>
          '<Override PartName="/xl/' +
          path +
          '" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.' +
          (i ? "worksheet" : "sheet.main") +
          '+xml"/>',
      )
      .join("") +
    "</Types>";
  files["xl/workbook.xml"] =
    '<workbook xmlns="' +
    ns +
    'spreadsheetml/2006/main" xmlns:r="' +
    ns +
    'officeDocument/2006/relationships"><sheets>' +
    names
      .map(
        (name, i) =>
          '<sheet name="' +
          escapeXml(name) +
          '" sheetId="' +
          (i + 1) +
          '" r:id="r' +
          i +
          '"/>',
      )
      .join("") +
    "</sheets></workbook>";
  names.forEach((name, i) => {
    const rows = sheets[name];
    files["xl/" + paths[i]] =
      '<worksheet xmlns="' +
      ns +
      'spreadsheetml/2006/main"><cols>' +
      rows[0]
        .map(
          (_, col) =>
            '<col min="' +
            (col + 1) +
            '" max="' +
            (col + 1) +
            '" width="' +
            (col === 0 ? 32 : 24) +
            '" customWidth="1"/>',
        )
        .join("") +
      "</cols><sheetData>" +
      rows
        .map(
          (row) =>
            "<row>" +
            row
              .map((v) =>
                typeof v === "number"
                  ? "<c><v>" + v + "</v></c>"
                  : '<c t="inlineStr"><is><t>' + escapeXml(v) + "</t></is></c>",
              )
              .join("") +
            "</row>",
        )
        .join("") +
      "</sheetData></worksheet>";
  });
  return zip(files);
}
// Stored ZIP records avoid a runtime dependency for small ledger exports.
function zip(files: Record<string, string>) {
  const bytes = new TextEncoder(),
    parts: Uint8Array<ArrayBuffer>[] = [],
    directory: Uint8Array<ArrayBuffer>[] = [];
  const words = (...values: number[]) =>
    new Uint8Array(values.flatMap((v) => [v & 255, (v >>> 8) & 255]));
  const long = (v: number) => [v, v >>> 16];
  let offset = 0;
  for (const [path, xml] of Object.entries(files)) {
    const name = bytes.encode(path),
      data = bytes.encode(xml);
    let crc = -1;
    for (const b of data) {
      crc ^= b;
      for (let j = 0; j < 8; j++)
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    const common = [
      20,
      0,
      0,
      0,
      33,
      ...long(~crc),
      ...long(data.length),
      ...long(data.length),
      name.length,
      0,
    ];
    const header = words(0x4b50, 0x0403, ...common);
    parts.push(header, name, data);
    directory.push(
      words(0x4b50, 0x0201, 20, ...common, 0, 0, 0, 0, 0, ...long(offset)),
      name,
    );
    offset += header.length + name.length + data.length;
  }
  const count = Object.keys(files).length;
  return new Blob(
    [
      ...parts,
      ...directory,
      words(
        0x4b50,
        0x0605,
        0,
        0,
        count,
        count,
        ...long(directory.reduce((s, p) => s + p.length, 0)),
        ...long(offset),
        0,
      ),
    ],
    {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  );
}
