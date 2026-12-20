// 安全性テスト用に、小さな架空の Word / Excel をその場で作る
const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PR = 'http://schemas.openxmlformats.org/package/2006/relationships';
export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const core = `${X}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>架空 作成者</dc:creator><dc:title>架空の名簿</dc:title></cp:coreProperties>`;
const rootRels = main => `${X}<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="${main}"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
const types = overrides => `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${overrides}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;

// paras：段落の中身（w:r などのXML）の配列。links：rId -> 外部のリンク先
export function docx(PZ, paras, links = {}) {
  const body = paras.map(p => `<w:p>${p}</w:p>`).join('');
  const doc = `${X}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${R}"><w:body>${body}</w:body></w:document>`;
  const rels = `${X}<Relationships xmlns="${PR}">${Object.entries(links).map(([id, t]) => `<Relationship Id="${id}" Type="${R}/hyperlink" Target="${esc(t)}" TargetMode="External"/>`).join('')}</Relationships>`;
  return PZ.zip([
    { name: '[Content_Types].xml', data: PZ.enc(types('<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>')) },
    { name: '_rels/.rels', data: PZ.enc(rootRels('word/document.xml')) },
    { name: 'word/document.xml', data: PZ.enc(doc) },
    { name: 'word/_rels/document.xml.rels', data: PZ.enc(rels) },
    { name: 'docProps/core.xml', data: PZ.enc(core) },
  ]);
}
export const run = t => `<w:r><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;

// rows：セルの値の配列の配列（文字は inlineStr、{f:'式'} は数式だけのセル）。opts.links：{'C2':'mailto:…'}、opts.drawing：図形の部品を付ける
export function xlsx(PZ, rows, opts = {}) {
  const col = i => String.fromCharCode(65 + i);
  const cell = (v, ref) => v == null || v === '' ? '' : typeof v === 'object' ? `<c r="${ref}"><f>${esc(v.f)}</f></c>`
    : typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  const data = rows.map((r, i) => `<row r="${i + 1}">${r.map((v, j) => cell(v, col(j) + (i + 1))).join('')}</row>`).join('');
  const links = Object.entries(opts.links || {});
  const hl = links.length ? `<hyperlinks>${links.map(([ref], k) => `<hyperlink ref="${ref}" r:id="rIdL${k}"/>`).join('')}</hyperlinks>` : '';
  const dr = opts.drawing ? '<drawing r:id="rIdD"/>' : '';
  const sheet = `${X}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheetData>${data}</sheetData>${hl}${dr}</worksheet>`;
  const srels = `${X}<Relationships xmlns="${PR}">${links.map(([, t], k) => `<Relationship Id="rIdL${k}" Type="${R}/hyperlink" Target="${esc(t)}" TargetMode="External"/>`).join('')}${opts.drawing ? `<Relationship Id="rIdD" Type="${R}/drawing" Target="../drawings/drawing1.xml"/>` : ''}</Relationships>`;
  const entries = [
    { name: '[Content_Types].xml', data: PZ.enc(types('<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>')) },
    { name: '_rels/.rels', data: PZ.enc(rootRels('xl/workbook.xml')) },
    { name: 'xl/workbook.xml', data: PZ.enc(`${X}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets><sheet name="${esc(opts.sheet || '名簿')}" sheetId="1" r:id="rId1"/></sheets></workbook>`) },
    { name: 'xl/_rels/workbook.xml.rels', data: PZ.enc(`${X}<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`) },
    { name: 'xl/worksheets/sheet1.xml', data: PZ.enc(sheet) },
    { name: 'xl/worksheets/_rels/sheet1.xml.rels', data: PZ.enc(srels) },
    { name: 'docProps/core.xml', data: PZ.enc(core) },
  ];
  if (opts.drawing) entries.push({ name: 'xl/drawings/drawing1.xml', data: PZ.enc(`${X}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing"/>`) });
  return PZ.zip(entries);
}
