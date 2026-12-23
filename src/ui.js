'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 right:'M9 5l7 7-7 7',left:'M15 5l-7 7 7 7',next:'M4 12h16m-7-7 7 7-7 7',back:'M20 12H4m7 7-7-7 7-7',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.8 2.4C12 12.5 12 12.7 12 14m0 3v.15',
 lock:'M6 10h12a2 2 0 0 1 2 2v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a2 2 0 0 1 2-2zm1 0V7a5 5 0 1 1 10 0v3m-5 5v2',
 grid:'M3 4h18v16H3zM3 9h18M3 14.5h18M9 9v11m6-11v11',
 book:'M4 3h11l5 5v13H4zM14 3v6h6M8 12h8m-8 4h8m-4-4v4',
 upload:'M3 16v4h18v-4M12 16V3M6 9l6-6 6 6',
 folder:'M3 19V5h7l2 3h9v11z',
 check:'M5 12l4 4L19 6',x:'M6 6l12 12M6 18 18 6',
 warn:'M12 3L1.6 21h20.8zM12 9v5m0 3v.2',
 edit:'M4 16L16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7v.2',
 filter:'M3 5h18M6 12h12M9 19h6',copy:'M8 8h12v13H8zM4 16V3h11',
 save:'M3 16v5h18v-5M12 3v12m-5-5 5 5 5-5',
 doc:'M5 2h10l5 5v15H5zM14 2v6h6M9 12h7m-7 4h7',
 shield:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 12l3 3 5-6',
 mouse:'M8 2h8a4 4 0 0 1 4 4v10a7 7 0 0 1-7 6h-2a7 7 0 0 1-7-6V6a4 4 0 0 1 4-4zM12 6v3',
 home:'M2 11 12 2l10 9M5 10v11h5v-7h4v7h5V10',
 gear:'M12 2.5v3m0 13v3M2.5 12h3m13 0h3M5.3 5.3l2.1 2.1m9.2 9.2 2.1 2.1M5.3 18.7l2.1-2.1m9.2-9.2 2.1-2.1M12 7.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9z',
 people:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 10v-1a6 6 0 0 1 12 0v1m3-10a3 3 0 1 0 0-6m2 16h3v-1a5 5 0 0 0-4-4.9',
 plus:'M12 5v14M5 12h14'
};
function icon(key,n=19){return `<svg width="${n}" height="${n}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`}
const logo=`<svg aria-hidden="true" width="37" height="37" viewBox="0 0 40 40"><rect width="40" height="40" rx="11" fill="#114ad1"/><path d="M10 14h19l-5-5M30 26H11l5 5" stroke="#fff" fill="none" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="14" r="2.6" fill="#8af0d8"/><circle cx="30" cy="26" r="2.6" fill="#8af0d8"/></svg>`;
function art(file){
return `<svg aria-hidden="true" class="art" viewBox="0 0 220 140" fill="none" stroke-linecap="round" stroke-linejoin="round">
<ellipse cx="110" cy="127" rx="77" ry="6" fill="#eaf0f9"/>
<path d="M22 94C8 65 35 31 62 32 86 35 85 6 123 8c36 2 34 31 56 37 27 8 35 53 4 67-36 14-142 23-161-18" fill="${file?'#ebf3ff':'#e4f8f4'}"/>
<path stroke="#608de9" stroke-width="2.8" d="M30 45h10m-5-5v10m148 41h12m-6-6v12"/>
<circle cx="178" cy="27" r="4" stroke="#1bb9a1" stroke-width="2.5"/><circle cx="23" cy="85" r="3.3" fill="#63cbbd"/>
${file?`<g transform="translate(65 24) rotate(-13 33 43)" stroke-width="2.2">
<path d="M6 0h43l19 19v66q0 6-6 6H6q-6 0-6-6V6q0-6 6-6" stroke="#1754c6" fill="white"/><path d="M49 0v15q0 4 4 4h15" fill="#a4caff" stroke="#1754c6"/>
<path d="M12 20h22m-22 10h41m-41 10h37m-37 10h40m-40 10h29" stroke="#8fb9f6" stroke-width="4"/>
<rect x="-13" y="40" width="36" height="34" rx="5" fill="#195ad8"/><path stroke="#fff" stroke-width="3.2" d="M-5 49l5 16 5-12 5 12 5-16"/></g>
<g transform="translate(103 37) rotate(9 34 42)"><path d="M6 0h46l18 18v66q0 5-6 5H6q-6 0-6-5V6q0-6 6-6" fill="#fff" stroke="#087c6b" stroke-width="2.4"/>
<path d="M52 0v14q0 4 4 4h14" fill="#97e3cf" stroke="#087c6b" stroke-width="2"/>
<rect x="11" y="26" width="48" height="48" rx="2" fill="#dcf7ef"/>
<path d="M11 26h48v48H11zM27 26v48m16-48v48M11 38h48M11 50h48M11 62h48" stroke="#62bfaa" stroke-width="1.7"/><path d="M11 26h48v12H11z" fill="#45b79f"/>
<rect x="-14" y="35" width="36" height="36" rx="5" fill="#07816a"/><path d="M-2 45l12 16M10 45-2 61" stroke="#fff" stroke-width="3.5"/></g>`:
`<g transform="translate(60 18) rotate(-7 43 50)"><rect y="5" width="88" height="101" rx="9" fill="#99c6ff" stroke="#1954c3" stroke-width="2.4"/><rect x="8" y="13" width="72" height="85" rx="4" fill="#fff" stroke="#3678d5" stroke-width="1.5"/>
<path d="M32 4a12 12 0 0 1 24 0h5q4 0 4 4v10H23V8q0-4 4-4z" fill="#2766d9" stroke="#1954c3" stroke-width="2"/><circle cx="44" cy="3" r="3" fill="#fff"/>
<path d="M20 35h40M20 46h47M20 57h27M20 68h30M20 79h22" stroke="#87b6ef" stroke-width="4"/></g>
<g transform="translate(102 60) rotate(6 36 29)"><path d="M8 0h58q8 0 8 8v34q0 8-8 8H34L19 62V50H8q-8 0-8-8V8q0-8 8-8z" fill="white" stroke="#087d6d" stroke-width="2.4"/>
<rect x="12" y="12" width="43" height="15" rx="2" fill="#8ae6cd"/>
<path d="M17 19h31M16 35h25" stroke="#088775" stroke-width="3.6"/>
<path d="M56 9q4 0 4 4v22q0 4-4 4m8-30q-4 0-4 4m0 22q0 4 4 4" stroke="#142f65" stroke-width="2.4"/></g>`}
</svg>`}
const main=$('main'),dlg=$('dialog');
let state,epoch=0,timer,pending=0;
const MAX_FILES=20;
// files：読み込んだファイル（1つの session を共有して、同じ人はどのファイルでも同じ偽名にする）
// names：Wordで手入力した名前（すべてのファイルで置き換える）。置き換えない候補は Word ファイルごとの f.exclude に持つ
function fresh(){return {files:[],cur:0,get file(){return this.files[this.cur]||null},mode:'all',pattern:null,sheet:0,changes:new Map(),session:new PZ.Session(),before:false,flag:false,modified:false,txt:'',page:0,custom:false,part:0,mark:true,names:new Map()}}
const opt=(v,t,on)=>`<option value="${v}" ${on?'selected':''}>${esc(t)}</option>`;
// 選んでいる置き換え方（4つの基本か、自分のパターン）
const preset=()=>state.pattern||state.mode;
const presetObj=()=>state.pattern||PZ.PRESETS[state.mode];
const nameStyle=()=>presetObj().nameStyle==='code'?'code':'fake';
function showToast(t){clearTimeout(timer);$('toast').textContent=t;if(t)timer=setTimeout(()=>showToast(''),3200)}
function modal(title,body){
 dlg.innerHTML=`<div class="between"><h2 id="dialogTitle">${esc(title)}</h2><button aria-label="閉じる" class="close" data-a="close">${icon('x')}</button></div><div class="stack">${body}</div>`;
 if(!dlg.open)dlg.showModal()
}
const tip=(t,warn=false)=>`<div class="notice ${warn?'warn':''}">${icon(warn?'warn':'info')}<p>${esc(t)}</p></div>`;
function header(step=0){
 const flow=!!step;
 $('header').className=flow?'flow':'';
 $('header').innerHTML=`<div class="top between"><div class="inline"><button class="brand" data-a="home" aria-label="個人情報置き換えツールの最初の画面">${logo}個人情報置き換えツール</button></div>
 ${flow?`<ol class="steps" aria-label="作業手順">${['読み込み','置き換え設定','確認・保存'].map((s,i)=>`<li ${step===i+1?'aria-current="step"':''}>${step>i+1?`<button data-a="go${i+1}"><i>${icon('check',16)}</i>${s}</button>`:`<i>${i+1}</i>${s}`}</li>`).join('')}</ol>`:''}
 <div class="tools"><span class="secure">${icon('lock',17)}オフライン</span><span class="divider"></span><button class="help" id="mapBtn" data-a="map" hidden>${icon('people',20)}<span>対応表</span></button><button class="help" data-a="settings" aria-label="設定">${icon('gear',20)}<span>設定</span></button><button class="help" data-a="help" aria-label="使い方">${icon('help',20)}<span>使い方</span></button></div></div>`;
 refreshMap()
}
// 名前の対応表のボタンは、置き換えた名前があるときだけ出す
function refreshMap(){const b=$('mapBtn');if(b)b.hidden=!(state&&state.page&&state.page!==1&&(state.session.persons.size||state.session.codes.size))}
function page(n,content){pending++;epoch++;state.page=n;header(n===4?0:n);showToast('');main.innerHTML=content;window.scrollTo(0,0);const title=main.querySelector('h1');title.tabIndex=-1;title.focus({preventScroll:true});document.title=title.textContent+'｜個人情報置き換えツール'}
function home(){
 pending++;$('live').textContent='';state=fresh();$('file').value='';
 page(0,`<section class="home"><h1>何を置き換えますか？</h1>
 <p>氏名や連絡先などを、架空の情報に置き換えます。</p>
 <div class="choices"><button class="choice" data-a="go1">${art(true)}<b>ファイルを読み込む ${icon('right',22)}</b><span>Excel・Word・CSV の名簿や台帳</span></button>
 <button class="choice" data-a="paste">${art(false)}<b>文章を貼り付ける ${icon('right',22)}</b><span>メールや議事録などの文章</span></button></div>
 <button class="link demo" data-a="sample">${icon('grid',20)}サンプルの名簿で試す</button>
 <div class="note row">${icon('shield',20)}<span>この端末内で処理します。元のファイルは変更しません。共有前に必ず内容をご確認ください。</span></div>
 </section>`)
}
const fileLabel=(f=state.file)=>`<div class="fileLabel">${icon(f.doc?'doc':'book',23)}<b title="${esc(f.name)}">${esc(f.name)}</b></div>`;
// 複数のファイルを読み込んだときは、プレビューするファイルを選べるようにする
const fileSwitch=()=>state.files.length>1?`<div class="fileLabel">${icon(state.file.doc?'doc':'book',23)}<select id="fileSel" aria-label="プレビューするファイル">${state.files.map((f,i)=>opt(i,f.name,i===state.cur)).join('')}</select></div>`:fileLabel();
function upload(){
 const n=state.files.length;
 page(1,`<section class="work narrow"><h1>ファイルを読み込む</h1>
 <div class="drop" id="drop">${icon('upload',40)}<h2>ここにファイルをドロップ</h2>
 <p class="sub">Excel（.xlsx）、Word（.docx）、CSV（.csv / .tsv）。複数まとめて読み込めます</p>
 <button class="btn primary" data-a="choose">${icon('folder')}ファイルを選ぶ</button></div>
 ${n?`<ul class="filelist" aria-label="読み込んだファイル">${state.files.map((f,i)=>`<li class="between panel">${fileLabel(f)}<button class="link" data-a="remove" data-i="${i}" aria-label="${esc(f.name)}を取り消す">取り消す</button></li>`).join('')}</ul>`:`<div class="center row"><button class="link demo" data-a="sample">${icon('grid')}サンプルの名簿で試す</button></div>`}
 ${tip('ファイルは端末内で処理し、別名で保存します。同じ人には、どのファイルでも同じ偽名を使います。検出できない情報もあるため、共有前に内容を確認してください。')}
 <div class="actions"><button class="btn" data-a="home">${icon('back')}戻る</button><button class="btn primary" data-a="go2" ${!n?'disabled':''}>置き換え方を選ぶ${icon('next')}</button></div></section>`)
}
const sampleText='担当：山田太郎様\n\n次回の打ち合わせは、4月15日（水）10時からです。\n資料については、下記の連絡先までお知らせください。\n\n電話：090-0000-0001\nメール：sample@example.invalid';
async function readOne(file){
 const name=file?file.name:'社員名簿（サンプル）.xlsx';
 const ext=name.split('.').pop().toLowerCase();
 if(!['csv','tsv','xlsx','docx'].includes(ext))throw Error('Excel（.xlsx）、Word（.docx）、CSV（.csv / .tsv）を選んでください。');
 const bytes=file?await file.arrayBuffer():Uint8Array.from(atob(book),c=>c.charCodeAt(0));
 const doc=ext==='docx';
 let model,entries;
 if(doc||ext==='xlsx'){
   entries=await PZ.unzip(bytes);
   model=doc?PZ.loadDocx(entries):await PZ.loadXlsx(entries);
   if(!doc)checkSheets(model,entries);
 }else ({model,entries}=await PZ.loadCsv(bytes,name));
 if(doc?!model.blocks.length:!model.sheets.length)throw Error('表示できるデータがありません。');
 const f={name,ext,doc,model,entries,size:file?file.size:bytes.length,output:null,cands:[]};
 if(doc)f.txt=PZ.docxPlainText(model);
 else PZ.applyPreset(model,preset());
 return f
}
// 保存する名前は元のファイル名を使わず、置換済み_001 から順に付ける
function renumber(){state.files.forEach((f,i)=>{if(!f.named)f.filename='置換済み_'+String(i+1).padStart(3,'0')+'.'+f.ext})}
async function loadFiles(list){
 const id=++pending;showToast('読み込んでいます…');
 const sample=list.length===1&&!list[0],errors=[],added=[];
 if(sample)state=fresh();
 for(const file of list){
   if(file&&state.files.concat(added).some(f=>f.name===file.name&&f.size===file.size)){errors.push(file.name+'：同じファイルはすでに読み込んでいます。');continue}
   if(state.files.length+added.length>=MAX_FILES){errors.push(`一度に読み込めるのは ${MAX_FILES} 件までです。`);break}
   try{added.push(await readOne(file))}catch(e){errors.push((file?file.name+'：':'')+(e.message||'ファイルを確認してください。'))}
   if(id!==pending)return;
 }
 showToast('');
 state.files.push(...added);renumber();
 if(errors.length)modal(added.length?'読み込めなかったファイルがあります':'読み込めませんでした',errors.map(t=>tip(t,true)).join('')+end('close','閉じる'));
 if(sample&&added.length)review();else if(!sample)upload()
}
const modes=[['all','まとめて置き換える','氏名・連絡先を変更し、住所などを削除'],['ai','地域・年代を残す','市区町村と年代を分析に使う'],['names','名前だけ偽名にする','電話・メール・住所はそのまま'],['code','名前を番号にする','人物0001などに変更し、読みを削除']];
function picks(){
 const own=state.pattern;
 return `<div class="presets" role="group" aria-label="置き換え方">${modes.map(([key,title,desc])=>`<button class="style ${!own&&state.mode===key?'selected':''}" data-a="mode" data-mode="${key}" aria-pressed="${!own&&state.mode===key}"><span class="dot"></span><span><b>${title}</b><small>${desc}</small></span></button>`).join('')}</div>${own?`<p class="sub own">${icon('gear',16)}自分のパターン「${esc(own.name)}」を使っています。上から選ぶと基本の置き換え方に戻ります。</p>`:''}`
}
const end=(act,text,prev='')=>`<div class="end">${prev?`<button class="btn" data-a="close">${prev}</button>`:''}<button class="btn primary" data-a="${act}">${text}</button></div>`;
function backbar(txt){return `<div class="actions"><button class="btn" data-a="go1">${icon('back')}戻る</button><span class="sub" id="footnote">${esc(txt)}</span><button class="btn primary" id="next" data-a="go3">確認・保存へ${icon('next')}</button></div>`}
// reprocess=false は、ファイルの切り替えなど処理済みの結果を見せ直すだけのとき
function review(reprocess=true){
 if(!state.file)return upload();
 if(state.file.doc)return textPage(true,reprocess);
 page(2,`<section class="work screen"><div class="headline"><h1>置き換え方を選ぶ</h1><span class="sub">${icon('info',17)}表の見出しから列ごとに変更できます。</span></div>
 <div id="pick">${picks()}</div>
 <div class="panel grow" id="grid"><div class="inside">表示しています…</div></div></section>${backbar('')}`);
 if(reprocess||state.files.some(f=>!f.output))update();else draw()
}
const labels={keep:'そのまま',clear:'空欄にする',fake:'偽名にする',dummy:'架空の値',age:'年代にする',city:'市区町村',month:'年月にする',shuffle:'行を入れ替える'};
const activeSheet=()=>state.file.model.sheets[state.sheet];
function columnActions(c){
 const list=['keep'];
 if(c.role==='none'||c.role==='text')list.push('full','phone','email','id','birth','address');
 else list.push(...(PZ.ROLE_ACTIONS[c.role]||[]).filter(x=>x!=='keep'&&x!=='clear'&&(x!=='shuffle'||c.action==='shuffle')));
 list.push('clear');
 if(c.action==='shuffle'&&!list.includes('shuffle'))list.push('shuffle');
 return list.map(x=>[x,x==='keep' && !c.detected?'文中を検出':x==='fake'?(nameStyle()==='code'?'番号にする':c.role.startsWith('kana')?'読みを変更':labels.fake):labels[x]||({full:'氏名として',phone:'電話として',email:'メールとして',id:'番号として',birth:'生年月日として',address:'住所として'})[x]])
}
function checkSheets(model,entries){
 const map=new Map(entries.map(e=>[e.name,e.data]));
 const xml=PZ.dec(map.get('xl/workbook.xml'));
 if(!model.sheets.length||model.sheets.length!==(xml.match(/<sheet\b/g)||[]).length)
   throw Error('読み取れないシートがあります。通常の .xlsx 形式で保存し直してください。');
 if(map.has(model.sharedPath)){
   const ss=PZ.dec(map.get(model.sharedPath));
   if((ss.match(/<(?:[\w.-]+:)?si\b/g)||[]).length!==model.shared.length)
     throw Error('この形式の共有文字列を読み取れませんでした。');
 }
 for(const sh of model.sheets){
   const xml=PZ.dec(map.get(sh.path));
   if(!/<worksheet\b/.test(xml)||(xml.match(/<(?:[\w.-]+:)?row\b/g)||[]).length!==sh.rows.length)
     throw Error('通常のワークシート以外を含むファイルには対応していません。');
   for(const r of sh.rows)for(const c of r.cells){
     if(c.t==='s'&&!model.shared[Number(/<v>(\d+)<\/v>/.exec(c.inner)?.[1])])
       throw Error('参照先の文字列がないセルがあります。');
   }
 }
}
// 手入力したセル（キーは ファイル/シート/行/列）
function editsFor(fi){
 const edits=new Map(),file=state.files[fi];
 for(const [id,value] of state.changes){
   const [f,i,r,j]=id.split('/').map(Number);if(f!==fi)continue;
   const sh=file.model.sheets[i],path=sh.path;
   if(!edits.has(path))edits.set(path,new Map());
   const rows=edits.get(path);
   if(!rows.has(r))rows.set(r,new Map());
   rows.get(r).set(sh.columns[j].col,value);
 }
 return edits;
}
function pretty(cell,model){
 if(!cell)return '';
 const value=PZ.cellText(cell,model.shared);
 if(!value&&/<f\b/.test(cell.inner))return '（数式・計算結果なし）';
 if((!cell.t||cell.t==='n')&&model.dateStyles.has(String(cell.s))){
   const d=PZ.parseDateValue(value,true,model.date1904);
   if(d)return `${d.y}/${d.m}/${d.d}`;
 }
 return value;
}
// 画面には書き出し対象のXMLから読んだ値を表示する。
function inspectGrid(sh,si,model,bytes,fi){
 const outgoing=PZ.parseSheet(PZ.dec(bytes)),rows=[];
 let flags=0,changed=0,heads=0,formulas=0,first=0; // heads：見出しと、それより上の行で変わったセル
 const filled=sh.columns.map(c=>sh.rows.filter(r=>r.r>sh.headerRow&&r.cells.some(x=>x.col===c.col&&pretty(x,model).trim())).length);
 if(sh.rows.length!==outgoing.length)throw Error('行数が変わったため出力を中止しました。');
 for(let i=0;i<sh.rows.length;i++){
   const r=sh.rows[i],out=outgoing[i];
   if(out.r!==r.r)throw Error('行の順序を確認できません。');
   for(const c of out.cells)if(/<f\b/.test(c.inner))formulas++;
   if(!r.cells.length&&!out.cells.length)continue;
   const a=new Map(r.cells.map(c=>[c.col,c])),b=new Map(out.cells.map(c=>[c.col,c]));
   if(r.r<=sh.headerRow){for(const [col,c] of b)if(pretty(a.get(col),model)!==pretty(c,model))heads++;continue}
   const cells=sh.columns.map((c,j)=>{
     const src=a.get(c.col),dst=b.get(c.col),before=pretty(src,model),after=pretty(dst,model);
     const id=fi+'/'+si+'/'+r.r+'/'+j,diff=before!==after;
     const warn=!diff&&PZ.unchangedNeedsCheck(c,before,filled[j]);
     if(warn){flags++;if(!first)first=r.r}
     if(diff)changed++;
     return {id,before,after,changed:diff,warn}
   });
   rows.push({r:r.r,cells})
 }
 return {rows,flags,changed,heads,formulas,first}
}
function readOptions(){
 return {kinds:PZ.textKindsFor(preset()),honorOnly:true,otherCells:presetObj().otherCells!==false,mark:false,today:new Date()}
}
function reportError(e){
 modal('処理を続けられませんでした',tip(e.message||'ファイルの内容を確認してください。',true)+end('close','閉じる'))
}
// すべてのファイルの名前を先に集めてから、全ファイルを同じ session で処理する（読み込み順で結果が変わらない）
async function update(focus='',reset=false,paint=true){
 const tick=++epoch,{session}=state;
 const btn=$('next');if(btn)btn.disabled=true;
 for(const f of state.files){f.output=null;f.prepared=null}
 try{
  // 今のファイル・設定から集め直す（取り消したファイルや「そのまま」にした列の値を、検査や対応表に残さない）
  session.beginRun();session.nameStyle=nameStyle();
  const opts=readOptions();
  // 名前を置き換えるパターンなら、Excel・CSVの備考などの文章にある名前（姓と名がそろったもの）も拾う
  const textNames=opts.otherCells&&opts.kinds.name!=='keep';
  for(const f of state.files)if(!f.doc)PZ.collectXlsxNames(f.model,session,{textNames,entries:f.entries});
  // Word は名簿（Excel・CSV）の名前を手がかりに候補を探す。選んだ候補と手入力の名前は、ほかのファイルでも置き換える
  for(const f of state.files)if(f.doc)f.cands=PZ.wordCandidates(f.entries,session,{names:state.names});
  // あるWordで外した名前でも、ほかのWordで置き換える候補なら、名簿の名前と同じく全ファイルで使う
  if(opts.kinds.name!=='keep')for(const f of state.files)if(f.doc)for(const c of f.cands)if(c.mei&&!exOf(f).has(c.key))session.addKnown(c);
  if(opts.kinds.name!=='keep')for(const [key,p] of state.names)session.addKnown({key,sei:p.sei,mei:p.mei});
  PZ.primeNames(session);
  // どのファイルの番号とも重ならないダミーにするため、元の番号を先に集めておく
  session.shortage=0;
  for(const f of state.files)PZ.reserveOriginals(f.doc?f.txt:f.model,session);
  PZ.dropReservedClashes(session);
  for(const [i,f] of state.files.entries()){
    if(f.doc){
      const r=PZ.convertWord(f.entries,session,{...opts,mark:state.mark,names:state.names,exclude:exOf(f)});
      f.output={...r,changed:r.count};
      continue
    }
    // Excel は色付きで作り、色を付けないときは保存の前に色だけ外す
    const out=await PZ.processXlsx(f.entries,f.model,session,{...opts,mark:true,edits:editsFor(i)});
    if(tick!==epoch)return;
    const map=new Map(out.entries.map(e=>[e.name,e.data]));
    const sheets=f.model.sheets.map((sh,k)=>inspectGrid(sh,k,f.model,map.get(sh.path),i));
    f.output={entries:out.entries,report:out.report,sheets,warnings:[],changed:sheets.reduce((n,x)=>n+x.changed,0),heads:sheets.reduce((n,x)=>n+x.heads,0)};
  }
  if(tick!==epoch)return;
  session.endRun();
  if(paint)draw(focus,reset);refreshMap()
 }catch(err){
  if(tick!==epoch)return;
  if($('grid'))$('grid').innerHTML=`<div class="inside">${tip(err.message,true)}</div>`;
  else if($('converted'))$('converted').textContent='変換できませんでした。';
  reportError(err)
 }
}
const hasRows=f=>f.doc||f.output.sheets.some(s=>s.rows.length);
function draw(focus='',reset=false){
 if(state.file.doc)drawDoc();
 else{state.stats=state.file.output.sheets[state.sheet];drawTable(focus,reset)}
 const btn=$('next');if(btn)btn.disabled=!state.files.every(f=>f.output)||!state.files.some(hasRows)
}
function showHeader(){
 const sh=activeSheet();
 modal('データの開始行を確認',`<p>見出しが複数行ある場合は、見出しの最後の行を指定します。1行目からデータの場合は「0」を指定してください。</p><label>見出しの行番号（0 は見出しなし）<input type="number" min="0" step="1" max="${sh.rows.at(-1)?.r||0}" id="heading" required value="${sh.headerRow}" style="display:block;width:100%;padding:8px;margin-top:6px"></label>
 <p class="sub">このシートの列とセルの個別設定をリセットします。</p>${end('reheader','再判定する','キャンセル')}`)
}
function reheader(){
 const el=$('heading');if(!el.reportValidity())return;
 const sh=activeSheet(),n=Number(el.value);
 PZ.reanalyzeSheet(sh,state.file.model.shared,n);
 for(const c of sh.columns)c.action=PZ.presetAction(preset(),c);
 const prefix=state.cur+'/'+state.sheet+'/';
 for(const id of state.changes.keys())if(id.startsWith(prefix))state.changes.delete(id);
 state.part=0;state.flag=state.modified=state.before=false;dlg.close();update('headerBtn',true)
}
function drawTable(focus='',reset=false){
 const old=$('tablebox'),scrollX=reset?0:old?.scrollLeft||0,scrollY=reset?0:old?.scrollTop||0;
 const {file,before}=state,sh=activeSheet(),cols=sh.columns;
 const {rows,flags,changed,heads}=state.stats,headNote=heads?`（ほかに見出しなど ${heads}件）`:'';
 if(!flags)state.flag=false;
 const filtered=rows.filter(r=>!state.flag||r.cells.some(c=>c.warn));
 const pageSize=50,pages=Math.max(1,Math.ceil(filtered.length/pageSize));
 state.part=Math.min(Math.max(state.part,0),pages-1);
 const slice=filtered.slice(state.part*pageSize,(state.part+1)*pageSize);
 const paging=pages<2?'':`<span class="inline"><button class="pager" id="prev" aria-label="前の50行" data-a="prev" ${!state.part?'disabled':''}>${icon('left',16)}</button>${state.part+1} / ${pages}<button class="pager" id="more" aria-label="次の50行" data-a="more" ${state.part>=pages-1?'disabled':''}>${icon('right',16)}</button></span>`;

 const visible=cols.map((c,j)=>j).filter(j=>!state.modified||rows.some(r=>r.cells[j].changed||r.cells[j].warn));
 $('grid').innerHTML=`<div class="toolbar between">
 <div class="row">${fileSwitch()}${file.model.sheets.length>1?`<select id="sheet" aria-label="プレビューするシート">${file.model.sheets.map((s,k)=>opt(k,s.name,state.sheet===k)).join('')}</select>`:''}</div>
 <div class="row filters">
 <button id="flag" data-a="flag" class="toggle ${flags?'flag':''}" aria-pressed="${state.flag}" ${flags?'':'disabled'}>${icon(flags?'warn':'check',16)}要確認 ${flags}件</button>
 <button id="modified" data-a="modified" class="toggle" aria-pressed="${state.modified}">${icon('filter',17)}変更列のみ</button>
 <div class="seg" role="group" aria-label="プレビューの表示"><button id="before" data-a="before" aria-pressed="${before}">変更前</button><button id="after" data-a="after" aria-pressed="${!before}">変更後</button></div></div></div>
 <div class="tablebox" tabindex="0" id="tablebox" role="region" aria-label="置き換えのプレビュー">
 ${!rows.length||!visible.length?`<div class="inside center"><p>${!rows.length?'このシートには表示できるデータ行がありません。':'変更された列はありません。'}</p></div>`:
 `<table><thead><tr><th class="idx" scope="col">行</th>${visible.map(j=>{
 const c=cols[j],header=c.header||c.letter+'列';
 return `<th scope="col">${esc(header)}<select id="col${j}" data-column="${j}" class="${c.action!=='keep'?'active':''}" aria-label="${esc(header)}の置き換え方">${columnActions(c).map(([x,t])=>opt(x,t,x===c.action)).join('')}</select></th>`
 }).join('')}</tr></thead><tbody>${slice.map(r=>`<tr><th scope="row">${r.r}</th>${visible.map(j=>{
 const c=r.cells[j],v=before?c.before:c.after,desc=`${r.r}行 ${cols[j].header||cols[j].letter} ${c.warn?'要確認 ':c.changed?'変更あり ':''}${v||'空欄'} 詳細を開く`;
 return `<td class="${c.warn?'issue':c.changed?'modified':''}"><button id="cell${c.id}" data-a="cell" data-idx="${r.r},${j}" aria-label="${esc(desc)}">${c.warn?icon('warn',16):''}<span class="${!v?'empty':''}">${esc(v||'（空欄）')}</span></button></td>`
 }).join('')}</tr>`).join('')}</tbody></table>`}
 </div><div class="between info"><div class="row"><span><strong>${filtered.length} 行</strong>${paging}</span><span class="inline"><i class="swatch"></i>変更 ${changed}件${headNote}</span><span class="inline"><i class="swatch amber"></i>要確認 ${flags}件</span></div><button class="link sub" style="min-height:22px;font-size:13px" id="headerBtn" data-a="header">${sh.headerRow?'見出し '+sh.headerRow+' 行目':'見出しなし'} ${icon('edit',14)}</button></div>`;
 $('tablebox').scrollLeft=scrollX;$('tablebox').scrollTop=scrollY;
 if(focus)($(focus)||$('tablebox')).focus({preventScroll:true});
 $('footnote').textContent=flags?'黄色のセルは自動で置き換えられませんでした。':state.custom?'列ごとに変更した設定を使用中です。':'表示中の範囲を確認してください。未検出の情報が残る場合があります。';
 $('live').textContent=`変更 ${changed}件${headNote}、要確認 ${flags}件。${filtered.length}行を表示中。`;
}
// 手直しの入力の誤りは、ブラウザーの吹き出しだけでなく、ダイアログの中にも文字で出す
function editError(msg){const t=$('edited');t.focus();t.setCustomValidity(msg);if($('editErr'))$('editErr').textContent=msg;t.reportValidity()}
function edit(btn){
 const [n,j]=btn.dataset.idx.split(',').map(Number),cell=state.stats.rows.find(row=>row.r===n).cells[j],col=activeSheet().columns[j];
 state.edit=cell;
 modal(n+'行目　'+(col.header||col.letter+'列'),`${cell.warn?tip('自動で置き換えられませんでした。変更後の値を入力するか、空欄にしてください。',true):''}
 <div><h3>変更前</h3><p class="read">${esc(cell.before||'（空欄）')}</p></div>
 <label><b>変更後</b><textarea style="width:100%;margin-top:6px;resize:vertical" id="edited" spellcheck="false" autocomplete="off" rows="2" aria-describedby="editErr">${esc(cell.after)}</textarea></label>
 <p id="editErr" class="fielderr" role="alert"></p>
 <div class="between wrap"><button class="link" data-a="empty">空欄にする</button>${state.changes.has(cell.id)?'<button class="link" data-a="undo">手入力を取り消す</button>':''}</div>
 <p class="sub">このセルだけに反映します。氏名と読みも確認してください。</p>${end('apply','変更を反映','キャンセル')}`)
}
const PASTE_NOTE='自動検出には見落としがあります。コピー前に内容を確認してください。';
function textPage(doc=false,reprocess=true){
 page(doc?2:4,`<section class="work screen"><div class="headline"><h1>${doc?'置き換え方を選ぶ':'文章を貼り付ける'}</h1>
 ${doc?fileSwitch():'<button class="link" data-a="example">サンプルの文章を使う</button>'}</div>
 <div id="pick">${picks()}</div><div class="panel grow"><div class="splitt">
 <div class="textside"><div class="between"><label for="original"><b>元の文章</b></label>${doc?'<span class="sub">本文・ヘッダーなど</span>':'<button class="link" data-a="clearText">クリア</button>'}</div>
 <textarea id="original" spellcheck="false" autocomplete="off" ${doc?'readonly':''} placeholder="ここに文章を貼り付けてください。">${esc(doc?state.file.txt:state.txt)}</textarea></div>
 <div class="textside"><div class="between"><b>変更後のプレビュー</b><span id="textCount" class="sub"></span></div>
 <div class="copytext" id="converted" tabindex="0"></div></div>
 </div>${doc?`<details class="cands" id="cands"><summary id="candSum">名前の候補</summary><div class="candbody"><p class="sub">チェックを外した名前は、このWordファイルでだけ置き換えません。手で追加した名前は、読み込んだすべてのファイルで置き換えます。</p><ul class="candlist" id="candList"></ul>
 <div class="row addrow"><input type="text" id="addName" autocomplete="off" spellcheck="false" maxlength="13" placeholder="例：山田 太郎" aria-label="見落とした名前"><button class="btn" data-a="addName">${icon('plus',17)}名前を追加</button></div></div></details>`:''}</div></section>
 ${doc?backbar('図形や画像、リンク先などはプレビューの対象外です。'):`<div class="actions"><button class="btn" data-a="home">${icon('back')}戻る</button><span class="sub" id="pasteNote" role="status">${PASTE_NOTE}</span><button class="btn primary" id="copy" data-a="copy">${icon('copy')}変更後をコピー</button></div>`}`);
 if(!doc)textUpdate();else if(reprocess||state.files.some(f=>!f.output))update();else draw()
}
const exOf=f=>f.exclude||(f.exclude=new Set());
const CAND_SRC={known:'名簿',clue:'敬称など',dict:'よくある名前',manual:'手入力'};
function drawDoc(){
 const f=state.file,result=f.output;
 let html='',last=0;
 for(const r of result.ranges){
   html+=esc(result.after.slice(last,r.from))+'<mark>'+esc(result.after.slice(r.from,r.to))+'</mark>';last=r.to;
 }
 $('converted').innerHTML=html+esc(result.after.slice(last));
 $('textCount').textContent='変更 '+result.count+'件';
 const cands=f.cands,ex=exOf(f),off=cands.filter(c=>ex.has(c.key)).length;
 $('candSum').textContent=`名前の候補 ${cands.length}件`+(off?`（${off}件を置き換えない）`:'')+(PZ.textKindsFor(preset()).name==='keep'?'・この置き換え方では名前を残します':'・追加と除外');
 $('candList').innerHTML=cands.length?cands.map(c=>{
   const name=c.sei+(c.mei?' '+c.mei:'');
   return `<li><label class="check"><input type="checkbox" data-cand="${esc(c.key)}" ${ex.has(c.key)?'':'checked'}><span>${esc(name)}</span></label><small>${CAND_SRC[c.kind]||''}${c.count?'・'+c.count+'か所':''}</small>${c.kind==='manual'?`<button class="link" data-a="unadd" data-key="${esc(c.key)}" aria-label="${esc(name)}の追加を取り消す">取り消す</button>`:''}</li>`
 }).join(''):'<li class="sub">名前の候補は見つかりませんでした。見落とした名前は下で追加できます。</li>';
 $('live').textContent=`変更 ${result.count}件。名前の候補 ${cands.length}件。`
}
function textUpdate(){
 const s=state.txt=$('original').value,session=state.session;
 session.nameStyle=nameStyle();
 $('copy').disabled=true;state.result='';$('converted').textContent='';
 const match=new Map(PZ.groupCandidates(PZ.findCandidates(s,session,{honorOnly:true})).map(g=>[g.key,g]));
 const kinds=PZ.textKindsFor(preset());
 const reps=PZ.findReplacements(s,kinds.name==='keep'?null:PZ.buildMatcher(match,{honorOnly:true}),session,{kinds});
 state.result=PZ.applyReps(s,reps);state.textCount=reps.length;
 let pos=0,out='';
 for(const r of reps){out+=esc(s.slice(pos,r.from))+'<mark>'+esc(r.rep)+'</mark>';pos=r.to}
 $('converted').innerHTML=s?out+esc(s.slice(pos)):'<span class="sub">入力すると、ここに結果が表示されます。</span>';
 $('textCount').textContent=s?`変更 ${reps.length}件`:'';
 // 敬称の前などに残った名前らしい文字があれば、コピーの前に知らせる
 const left=kinds.name==='keep'?[]:[...new Set(PZ.makeLeftNameFinder(session)(state.result))];
 if($('pasteNote'))$('pasteNote').textContent=left.length?`名前らしい文字が残っています：${left.slice(0,3).join('、')}${left.length>3?` ほか${left.length-3}件`:''}。コピー前に確認してください。`:PASTE_NOTE;
 if($('copy'))$('copy').disabled=!s.trim();
 refreshMap()
}
// 注意は3段階に分ける。fix＝置き換えられていない（修正が必要）、check＝自動では処理しきれない（確認が必要）、info＝処理内容のお知らせ
const SEV={fix:'修正が必要',check:'確認が必要',info:'処理内容のお知らせ'};
function warnBox(){
 const items=[],seen=new Set();
 return {items,add(sev,text,extra={}){const k=sev+'\u0000'+text+'\u0000'+(extra.group||'')+(extra.sheet||'');if(seen.has(k))return;seen.add(k);items.push({sev,text,...extra})}};
}
// 決まった文面のお知らせ。それ以外の部品からの注意は「確認が必要」とする
const ROUTINE=/^(シート名に名前が入っていれば|自動検出には見落とし|作成者・タイトル|外部ハイパーリンクの参照先)/;
const sevOf=t=>ROUTINE.test(t)?'info':'check';
// 画面に出すシート名・見出し。電話番号などが入っているときは「3枚目のシート」「D列」のように出す
const sheetTag=(sh,i)=>PZ.riskyText(sh.name,state.session)?`${i+1}枚目のシート`:`「${sh.name}」`;
const fileTag=(f,i)=>PZ.riskyText(f.name,state.session)?`${i+1}件目のファイル`:f.name;
const colTag=c=>c.header&&!PZ.riskyText(c.header,state.session)?'「'+c.header+'」':c.letter+'列';
function keepWarnings(file,out){
 const W=warnBox(),k=PZ.textKindsFor(preset());
 for(const w of out.warnings||[])W.add(sevOf(w),w);
 if(['phone','email','address','birth'].some(x=>k[x]==='keep'))W.add('info','この設定では電話・メール・住所・生年月日などが残ります。');
 if(k.name==='keep')W.add('info','この置き換え方では、文章の中の名前を残します。');
 if(k.address==='city'||k.birth==='age')W.add('check','地域・年代・所属など、組み合わせると個人が分かる情報にご注意ください。');
 if(!file.doc){
  const left=[];
  file.model.sheets.forEach((sh,i)=>{
    const tag=sheetTag(sh,i),o=out.sheets[i];
    if(o.formulas)W.add('check','',{group:'formula',sheet:tag,n:o.formulas});
    if(sh.noTable||!o.rows.length)W.add('check','',{group:'noTable',sheet:tag});
    if(sh.headerRow>1)W.add('info','',{group:'header',sheet:tag,n:sh.headerRow});
    for(const c of sh.columns)if(c.action==='keep'&&c.count>0&&c.detected&&!['org','position','date','gender'].includes(c.role))left.push(tag+'の'+colTag(c));
  });
  if(left.length)W.add('check','そのまま残す列があります（'+[...new Set(left)].slice(0,8).join('、')+(left.length>8?` ほか${left.length-8}列`:'')+'）。残してよいか確認してください。');
 }else if(file.cands.some(c=>exOf(file).has(c.key))){
  const kept=file.cands.filter(c=>exOf(file).has(c.key)).map(c=>c.mei?c.sei+' '+c.mei:c.sei);
  W.add('check',`置き換えないことにした名前の候補があります（${kept.slice(0,5).join('、')}${kept.length>5?` ほか${kept.length-5}件`:''}）。残してよい名前か確認してください。`)
 }
 if(!out.changed&&!out.heads)W.add('check','表のデータまたは本文の変更が0件です。見出しや処理対象を確認してください。');
 return W
}
// 同じ種類のシートごとの注意は1行にまとめ、シートの一覧は開いて見られるようにする
const GROUP_TEXT={
 header:(g,n)=>(g.length>1?`${g.length} シート`:g[0].sheet)+`で先頭 ${n.size===1?[...n][0]+' 行':'数行'}を見出しとして扱いました。見出しの行は列ごとの置き換えの対象外です。`,
 formula:g=>(g.length>1?`${g.length} シート`:g[0].sheet)+`に数式があります（${g.reduce((a,x)=>a+x.n,0)} 件）。式の中や再計算後の値も確認してください。`,
 noTable:g=>(g.length>1?`${g.length} シート`:g[0].sheet)+'は表として十分に判定できていません。見出しの行を確認してください。'
};
const lineCount=a=>a.filter(w=>!w.group).length+new Set(a.filter(w=>w.group).map(w=>w.group)).size;
function warnLines(items){
 const out=[],groups=new Map();
 for(const w of items){if(!w.group){out.push(w);continue}if(!groups.has(w.group)){groups.set(w.group,[]);out.push({group:w.group})}groups.get(w.group).push(w)}
 return out.map(w=>{
   if(!w.group)return `<li>${esc(w.text)}</li>`;
   const g=groups.get(w.group),n=new Set(g.map(x=>x.n));
   const text=GROUP_TEXT[w.group](g,n);
   if(g.length<2)return `<li>${esc(text)}</li>`;
   return `<li>${esc(text)}<details class="more"><summary>シートを表示</summary><p class="sub">${g.map(x=>esc(x.sheet)+(x.n&&w.group!=='noTable'&&(w.group!=='header'||n.size>1)?`（${x.n}${w.group==='header'?' 行':' 件'}）`:'')).join('、')}</p></details></li>`
 }).join('');
}
// 置き換えたはずの元の値が出力に残っていないか。残っていれば、どこに何があるかを返す
const KIND_LABEL={name:'名前',phone:'電話番号',email:'メール',address:'住所',postal:'郵便番号',birth:'生年月日',id:'番号',mynumber:'マイナンバー',card:'カード番号',bank:'口座',secret:'パスワードなど',manual:'手で直した値'};
// 番号の列で分かっている短い番号（soft）は、金額や日付と重なることがあるので「確認が必要」に分ける
function recheck(entries,session,W,ignore,model){
 const hits=PZ.leakScan(entries,session,ignore,{model,honor:PZ.textKindsFor(preset()).name!=='keep'}),hard=hits.filter(h=>!h.soft),soft=hits.filter(h=>h.soft);
 if(hard.length)W.add('fix',`置き換えたはずの元の値が、まだ ${hard.length} か所に残っています。下の一覧で場所を確認し、直してください。`);
 const honor=soft.filter(h=>h.honor).length,names=soft.filter(h=>h.kind==='name'&&!h.honor).length,manual=soft.filter(h=>h.kind==='manual').length,nums=soft.length-names-manual-honor;
 if(honor)W.add('check',`敬称（さん・様など）の前や「担当者：」などの後ろに、名前らしい文字が ${honor} か所残っています。辞書にない名前は自動で置き換えられません。人の名前なら、下の一覧から直してください。`);
 if(names)W.add('check',`名簿にある名字や読みと同じ文字が、ほかの場所に ${names} か所あります。地名や会社名のこともあるので、下の一覧で確認してください。`);
 if(manual)W.add('check',`手で直したセルの元の値と同じ文字が、ほかの場所に ${manual} か所あります。同じように直す必要があるか、下の一覧で確認してください。`);
 if(nums)W.add('check',`番号の列の元の番号と同じ数字が、ほかの場所に ${nums} か所あります。金額や日付などの一部のこともあるので、下の一覧で確認してください。`);
 return {hard,soft};
}
// 自動では直せない場所の確かめ方
function howKey(h){
 if(h.comment)return 'comment';if(h.phon)return 'phon';
 if(h.area==='名前の定義')return 'defname';if(h.area==='シート名')return 'sheetname';
 if(h.para)return 'word';
 return ({'ヘッダー・フッター':'hf','フィルターの条件':'filter','入力規則（ドロップダウンのリストなど）':'validation','条件付き書式':'cond','リンク':'link','ピボットテーブルの控え':'pivot','ピボットテーブル':'pivot','グラフ':'chart','図形・テキストボックス':'drawing'})[h.area]||'other';
}
const HOW={
 comment:['メモ・コメントの確かめ方','Excelで［校閲］→［メモ］（または［コメント］）→［すべてのメモを表示］を選び、{where}を開いて名前などを直すか、削除してください。'],
 phon:['ふりがなの確かめ方','セルのふりがな（読み）に元の値が残っています。Excelでセルを選び、［ホーム］→［ふりがなの表示/非表示］の▼→［ふりがなの編集］で直すか、値だけを貼り付け直してふりがなを消してください。'],
 defname:['名前の定義の確かめ方','Excelで［数式］→［名前の管理］を開き、一覧から人名や番号を含む名前・コメントを探して、変更または削除してください（ファイルの中では{n}件目の定義です。一覧の並び順とは異なる場合があります）。'],
 sheetname:['シート名の確かめ方','シートの見出しを右クリック→［名前の変更］で直してください。非表示のシートは、右クリック→［再表示］で表示してから確認してください。'],
 hf:['ヘッダー・フッターの確かめ方','［ページレイアウト］→［ページ設定］の右下の矢印→［ヘッダー/フッター］タブで、{sheet}のヘッダー・フッターを確認して直してください。'],
 filter:['フィルターの確かめ方','{sheet}のフィルターの条件に値が残っています。［データ］→［クリア］でフィルターの条件を解除してください。'],
 validation:['入力規則の確かめ方','［データ］→［データの入力規則］で、ドロップダウンのリストなどに残っている値を確認して直してください。'],
 cond:['条件付き書式の確かめ方','［ホーム］→［条件付き書式］→［ルールの管理］で、条件の中の値を確認して直してください。'],
 link:['リンクの確かめ方','セルのハイパーリンクの表示や参照先を確認し、不要なら右クリック→［ハイパーリンクの削除］をしてください。'],
 pivot:['ピボットテーブルの確かめ方','ピボットテーブルの元データの控えに値が残っています。ピボットテーブルを選び［ピボットテーブル分析］→［更新］をするか、不要ならピボットテーブルを削除してください。'],
 chart:['グラフの確かめ方','グラフのタイトル・凡例・データラベルなどの文字を確認して直してください。'],
 drawing:['図形の確かめ方','図形やテキストボックスの文字を確認して直してください。'],
 word:['Wordの確かめ方','Wordで{where}を確認してください。名前のときは、手順2の「名前の候補」に追加すると置き換えられます。'],
 other:['確かめ方','自動では直せない場所です。元のファイルでその部分を直すか削除してから、もう一度読み込んでください。']
};
// 残っている場所の一覧。名前はこの画面だけで見せ、電話などは種類だけを出す。セルなら「このセルを確認」で手順2の該当セルへ移る
function leaksHtml(hits,fi,title='残っている場所'){
 if(!hits||!hits.length)return '';
 const kept=[...new Set(hits.filter(h=>h.kept).map(h=>h.sheet+'の'+(/列$/.test(h.col)?h.col:'「'+h.col.replace(/（.*$/,'')+'」列')))];
 const line=h=>{
   const what=h.kind==='name'?esc(h.name)+'（名前）':esc(KIND_LABEL[h.kind]||'置き換えた値');
   const cell=h.sheetPath&&h.cell&&!h.comment&&!h.phon&&!h.area;
   const act=cell?`<button class="link" data-a="jump" data-file="${fi}" data-path="${esc(h.sheetPath)}" data-row="${h.row}" data-col="${h.colNo}" data-ref="${esc(h.cell)}" data-label="${esc(h.sheet)}">このセルを確認</button>`
     :`<button class="link" data-a="how" data-file="${fi}" data-how="${howKey(h)}" data-where="${esc(h.where)}" data-sheet="${esc(h.sheet||'')}" data-n="${h.defIndex||''}">確認方法を見る</button>`;
   return `<li>${esc(h.where)}：${what}${h.count>1?`（${h.count}回）`:''} ${act}</li>`
 };
 const top=hits.slice(0,12),rest=hits.slice(12);
 return `<details class="leaks" open><summary><b>${title}（${hits.length}か所）</b></summary>
 ${kept.length?`<p class="sub">「そのまま」にした列（${kept.slice(0,5).map(esc).join('、')}${kept.length>5?' ほか':''}）に同じ値があります。残してよいか、列の扱いを見直してください。</p>`:''}
 <ul class="leaklist">${top.map(line).join('')}</ul>
 ${rest.length?`<details><summary>ほか ${rest.length} か所を表示</summary><ul class="leaklist">${rest.map(line).join('')}</ul></details>`:''}</details>`;
}
function showHow(b){
 const [title,body]=HOW[b.dataset.how]||HOW.other,fi=Number(b.dataset.file);
 const text=body.replace('{where}',b.dataset.where||'').replace('{sheet}',b.dataset.sheet||'該当のシート').replace('{n}',b.dataset.n||'');
 const f=state.files[fi];
 modal(title,`<p><b>${esc(b.dataset.where||'')}</b></p><p>${esc(text)}</p><p class="sub">直したファイルを保存し、もう一度読み込むと、改めて確認できます。</p>${f&&f.doc&&b.dataset.how==='word'?end('jumpdoc','名前の候補を開く','閉じる').replace('data-a="jumpdoc"',`data-a="jumpdoc" data-file="${fi}"`):end('close','閉じる')}`)
}
// 手順2に戻り、該当するファイル・シート・ページのセルを選んで目立たせる（設定と手入力はそのまま）
function jumpTo(b){
 const fi=Number(b.dataset.file),f=state.files[fi],path=b.dataset.path,row=Number(b.dataset.row),col=Number(b.dataset.col),ref=b.dataset.ref,label=b.dataset.label;
 const si=f?f.model.sheets.findIndex(s=>s.path===path):-1;
 if(si<0)return modal('このセルは表示できません',`<p>${esc(label)} ${esc(ref)} を元のファイルで確認して直し、もう一度読み込んでください。</p>${end('close','閉じる')}`);
 const sh=f.model.sheets[si],j=sh.columns.findIndex(c=>c.col===col),rows=f.output.sheets[si].rows,idx=rows.findIndex(r=>r.r===row);
 state.cur=fi;state.sheet=si;state.flag=false;state.modified=false;state.before=false;state.part=idx<0?0:Math.floor(idx/50);
 review(false);
 const btn=j<0||idx<0?null:$(`cell${fi}/${si}/${row}/${j}`);
 if(!btn)return modal('このセルはプレビューの表に出ていません',`<p>${esc(label)} ${esc(ref)} は、${row<=sh.headerRow?'見出しとして扱った行':'表の列として扱っていない場所'}にあります。Excelで元のファイルのこのセルを確認して直し、保存してからもう一度読み込んでください。</p><p class="sub">見出しの行は、表の右下の「見出し」から指定し直せます。</p>${end('close','閉じる')}`);
 document.querySelectorAll('td.target').forEach(x=>x.classList.remove('target'));
 btn.closest('td').classList.add('target');btn.scrollIntoView?.({block:'center',inline:'center'});btn.focus({preventScroll:true});
 showToast(`${ref} を表示しました。セルを選ぶと内容を直せます。`)
}
// 元の文字コードで書けない文字があるときは、UTF-8（BOM付き）で保存するかを選べるようにする
class EncodingError extends Error{}
async function prepareDownload(file,out,session){
 const warnings=keepWarnings(file,out),notes=[];
 let bytes,leaks=[],soft=[];
 if(file.model.csv){
   const csv=file.utf8?{...file.model.csv,encoding:'utf-8',bom:true}:file.model.csv;
   const w=PZ.writeCsv(out.entries,{...file.model,csv});
   if(w.unencodable)throw new EncodingError(`元の文字コード（${PZ.CSV_ENCODING_LABEL[csv.encoding]||csv.encoding}）で書けない文字が ${w.unencodable} 個あります。`);
   bytes=w.bytes;
   const {encoding,delim,bom}=csv;
   const text=new TextDecoder(encoding,{fatal:true}).decode(bytes);
   const parsed=PZ.parseCsv(text,delim);
   if(parsed.length!==file.model.csv.rows.length)throw Error('CSVの行数が変化したため保存を中止しました。');
   const sheet=file.model.sheets[0],xml=PZ.dec(out.entries.find(e=>e.name===sheet.path).data),rows=PZ.parseSheet(xml);
   for(const row of rows){
     const fields=parsed[row.r-1]?.fields;
     if(!fields||row.cells.some(c=>(fields[c.col-1]?.v??'')!==PZ.cellText(c,file.model.shared)))throw Error('CSVの書き出し結果が一致しません。文字コードと区切りを確認してください。');
   }
   notes.push(`${PZ.CSV_ENCODING_LABEL[encoding]||encoding}${bom?'（BOM付き）':''}・${delim==='\t'?'タブ':'カンマ'}区切り。変更した行は ${w.changedRows} 行です。${file.utf8?'元の文字コードから変更しています。':''}`);
   if(parsed.some(r=>r.fields.some(f=>/^\s*[=+@-]/.test(f.v))))warnings.add('check','表計算ソフトが数式と解釈する可能性のある値があります。読み込み方法にご注意ください。');
   // CSV もセルの位置が分かるように、シートの形にして確かめる
   const sh0=file.model.sheets[0],colName=i=>{let s='';for(i++;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s};
   const sheetXml='<worksheet><sheetData>'+parsed.map((r,ri)=>`<row r="${ri+1}">`+r.fields.map((f,ci)=>`<c r="${colName(ci)}${ri+1}" t="inlineStr"><is><t>${esc(f.v)}</t></is></c>`).join('')+'</row>').join('')+'</sheetData></worksheet>';
   ({hard:leaks,soft}=recheck([{name:'xl/workbook.xml',data:PZ.enc(`<workbook><sheets><sheet name="CSV" r:id="rId1"/></sheets></workbook>`)},{name:'xl/_rels/workbook.xml.rels',data:PZ.enc(`<Relationships><Relationship Id="rId1" Target="${sh0.path.replace(/^xl\//,'')}"/></Relationships>`)},{name:sh0.path,data:PZ.enc(sheetXml)}],session,warnings,null,file.model))
 }else{
   // Excel は色付きで作ってあるので、色を付けないときはここで塗りだけ外す
   const entries=file.doc||state.mark?out.entries:PZ.unmarkXlsx(out.entries,file.entries,out.report);
   const cleaned=PZ.cleanOfficeParts(entries);
   for(const w of cleaned.warnings)warnings.add(sevOf(w),w);
   notes.push(...cleaned.notes);
   bytes=await PZ.zip(cleaned.entries);
   const check=await PZ.unzip(bytes);
   if(check.length!==cleaned.entries.length)throw Error('出力の内部データが一致しません。');
   for(const [i,e] of check.entries()){
     if(e.name!==cleaned.entries[i].name||PZ.crc32(e.data)!==PZ.crc32(cleaned.entries[i].data))throw Error('出力の検証に失敗しました。');
     if(/\.(xml|rels)$/i.test(e.name)){
       const raw=PZ.dec(e.data);
       if(/<!DOCTYPE/i.test(raw)||new DOMParser().parseFromString(raw,'application/xml').getElementsByTagNameNS('*','parsererror').length)throw Error('出力の内部形式を確認できないため保存を中止しました。');
     }
   }
   if(file.doc){
      if(PZ.docxPlainText(PZ.loadDocx(check))!==out.after)throw Error('Wordの出力とプレビューが一致しないため保存を中止しました。');
   }else{
      const result=await PZ.loadXlsx(check);checkSheets(result,check);
      if(result.sheets.length!==file.model.sheets.length)throw Error('シート数が一致しません。');
      for(let i=0;i<result.sheets.length;i++){
        const sh=result.sheets[i],origin=file.model.sheets[i],cells=new Map(sh.rows.map(r=>[r.r,new Map(r.cells.map(c=>[c.col,c]))]));
        for(const r of out.sheets[i].rows)if(r.cells.some((cell,j)=>pretty(cells.get(r.r)?.get(origin.columns[j].col),result)!==cell.after))throw Error('Excelの出力とプレビューが一致しないため保存を中止しました。');
      }
      if(state.mark&&out.report.marked)notes.push(`変更した ${out.report.marked} セルに色を付けました（名前は黄、連絡先は水色など）。`);
   }
   if(file.doc&&state.mark&&out.marked)notes.push(`置き換えた ${out.marked} か所に蛍光ペンを付けました。`);
   ({hard:leaks,soft}=recheck(check,session,warnings,file.doc?exOf(file):null,file.doc?null:file.model))
 }
 return {bytes,warnings:warnings.items,notes,leaks,soft}
}
const list=a=>`<ul style="margin:0;padding-left:1.4em">${a.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`;
const summaryOf=f=>f.doc?`本文・ヘッダーなどで ${f.output.changed} か所を変更`:`${f.output.sheets.length} シート・全 ${f.output.sheets.reduce((n,s)=>n+s.rows.length,0)} 行${f.output.heads?`・見出しなど ${f.output.heads} セル、データ行 `:'のうち '}${f.output.changed} セルを変更`;
function checksHtml(f,i,data){
 const by=v=>data.warnings.filter(w=>w.sev===v),fix=by('fix'),check=by('check'),info=by('info');
 const infoN=lineCount(info)+data.notes.length;
 return `${fix.length?`<div class="notice bad">${icon('warn')}<div><b>${SEV.fix}</b><ul class="warnlist">${warnLines(fix)}</ul>${leaksHtml(data.leaks,i)}
 <label class="check ack"><input type="checkbox" data-ack="${i}" ${f.ack?'checked':''}><span>残っている場所を確認しました。直さずに確認用として保存します（ファイル名の先頭に「要修正_」を付けます。このまま共有しないでください）。</span></label></div></div>`:''}
 ${check.length?`<div class="notice warn">${icon('warn')}<div><b>${SEV.check}</b><ul class="warnlist">${warnLines(check)}</ul>${leaksHtml(data.soft,i,'確認する場所')}</div></div>`:''}
 ${infoN?`<details class="infos" ${fix.length||check.length?'':'open'}><summary>${SEV.info}（${infoN}件）</summary><ul class="warnlist">${data.notes.map(t=>`<li>${esc(t)}</li>`).join('')}${warnLines(info)}</ul></details>`:''}`
}
async function finish(){
 const {files,session}=state;
 if(!files.length||files.some(f=>!f.output))return;
 const one=files.length===1,csvOnly=files.every(f=>f.model.csv),hasCsv=files.some(f=>f.model.csv);
 const issues=[];files.forEach((f,fi)=>{if(!f.doc)f.output.sheets.forEach((s,i)=>{if(s.flags)issues.push({n:s.flags,fi,i})})});
 const how=`${esc(state.pattern?(state.pattern.builtin?state.pattern.name:'自分のパターン「'+state.pattern.name+'」'):modes.find(x=>x[0]===state.mode)[1])}${state.custom||state.changes.size?'（個別設定あり）':''}`;
 const nameInput=(f,i)=>`<input type="text" autocomplete="off" spellcheck="false" id="filename${i}" data-fname="${i}" aria-label="${esc(f.name)}を保存するファイル名" value="${esc(f.filename)}" maxlength="120">`;
 const markOpt=`<label class="check"><input type="checkbox" id="markOpt" ${state.mark&&!csvOnly?'checked':''} ${csvOnly?'disabled':''}><span>変更した箇所に色を付ける${hasCsv?'<small class="sub">（CSVには色を付けられません）</small>':''}</span></label>`;
 page(3,`<section class="work narrow"><div class="headline"><h1>確認して保存</h1><span class="tag">元のファイルは変更しません</span></div>
 ${one?`<div class="panel stack">${fileLabel(files[0])}
 <dl class="summary"><dt>置き換え方</dt><dd>${how}</dd>
 <dt>変更内容</dt><dd>${esc(summaryOf(files[0]))}</dd>
 <dt>保存する名前</dt><dd><label>${nameInput(files[0],0)}</label></dd></dl>${markOpt}</div>`:
 `<div class="panel stack"><dl class="summary"><dt>置き換え方</dt><dd>${how}</dd><dt>ファイル</dt><dd>${files.length} 件（同じ人はどのファイルでも同じ偽名）</dd></dl>${markOpt}</div>
 <p class="sub">ファイルごとの内容は、各行を開くと確認できます。注意が必要なファイルは開いた状態で表示します。</p>
 <div class="filecards" id="fileCards">${files.map((f,i)=>`<details class="panel filecard" id="card${i}"><summary>${fileLabel(f)}<span class="sub cardsum" id="cardSum${i}">${esc(summaryOf(f))}・未チェック</span></summary>
 <div class="stack cardbody"><label class="fname"><span class="sub">保存する名前</span>${nameInput(f,i)}</label><div id="checks${i}" class="stack sub">まだ確認していません。</div>
 <div class="end"><button class="btn" id="save${i}" data-a="save1" data-i="${i}" disabled>${icon('save')}このファイルを保存</button></div></div></details>`).join('')}</div>`}
 <div id="checks" role="status" class="stack">出力内容をチェックしています…</div>${state.session.shortage?`<div class="notice warn">${icon('warn')}<div><b>${SEV.check}</b><p>番号・電話番号の置き換え先の候補が足りず、元の番号と同じ並びになった可能性があるものが ${state.session.shortage} 件あります。桁数の少ない番号の列は「空欄にする」も検討してください。</p></div></div>`:''}
 ${state.session.nameShortage.size?`<div class="notice warn">${icon('warn')}<div><b>${SEV.check}</b><p>偽名の候補が足りず、ほかの人と同じ偽名になった人が ${state.session.nameShortage.size} 人います。人を区別したいときは「名前を番号にする」を選んでください。</p></div></div>`:''}
 <div class="actions"><button class="btn" data-a="go2">${icon('back')}設定に戻る</button><span class="sub savehint" id="saveHint">保存するには内容の確認が必要です。</span><button class="btn primary" id="save" data-a="${one?'save1':'saveAll'}" data-i="0" disabled>${icon('save')}${one?'別名で保存':'まとめて保存（zip）'}</button></div></section>`);
 const tick=epoch;
 if(issues.length){
   $('checks').innerHTML=`<div class="notice warn">${icon('warn')}<div><b>自動で置き換えられなかったセルがあります</b><p>黄色のセルを選び、内容を修正するか空欄にしてください。</p>
   ${issues.map(({n,fi,i})=>`<div><button class="link" data-a="resolve" data-file="${fi}" data-sheet="${i}">${one?'':esc(fileTag(files[fi],fi))+' の '}${esc(sheetTag(files[fi].model.sheets[i],i))} の ${n}件を確認する${icon('right',15)}</button></div>`).join('')}</div></div>`;
   files.forEach((f,i)=>{if($('checks'+i))$('checks'+i).textContent='';const sum=$('cardSum'+i);if(!sum)return;const bad=issues.some(x=>x.fi===i);sum.textContent=summaryOf(f)+(bad?'・置き換えられなかったセルがあります':'・未チェック（上のセルを直すと確認します）');if(bad){sum.classList.add('warnsum');$('card'+i).open=true}});
   return
 }
 let ok=0;
 for(const [i,f] of files.entries()){
   const box=one?null:$('checks'+i);
   if(box){box.textContent='チェックしています…';const sum=$('cardSum'+i);if(sum)sum.textContent=summaryOf(f)+'・チェック中…'}
   await new Promise(r=>setTimeout(r,0));if(tick!==epoch)return;
   try{
     f.ack=false;
     const data=await prepareDownload(f,f.output,session);
     if(tick!==epoch)return;
     f.prepared=data;ok++;
     if(box){box.innerHTML=checksHtml(f,i,data);cardState(i,f,data)}else $('checks').innerHTML=stateLine(data)+checksHtml(f,i,data);
   }catch(e){
     if(tick!==epoch)return;
     const html=tip(e.message,true)+(e instanceof EncodingError?`<div class="row wrap"><button class="btn" data-a="utf8" data-i="${i}">UTF-8（BOM付き）で保存する</button><span class="sub">文字を直すか、UTF-8で保存できます。</span></div>`:'');
     if(box){box.innerHTML=html;cardState(i,f,null)}else $('checks').innerHTML=html;
   }
 }
 const confirmBox=`<label class="check"><input type="checkbox" id="confirmed"><span>自動検出には見落としがあります。注意点を確認し、共有前に保存したファイルを開いて内容を確認します。</span></label>`;
 if(one){if(ok)$('checks').insertAdjacentHTML('beforeend',confirmBox)}
 else $('checks').innerHTML=(ok<files.length?`<p class="sub">${files.length} 件のうち ${ok} 件を保存できます。保存できないファイルは、上の内容を確認してください。</p>`:'')+(ok?confirmBox:'');
 syncSave();
}
// チェックの結果：修正が必要／確認が必要／チェック完了（お知らせだけなら完了）
function resultOf(data){
 if(!data)return {cls:'bad',text:'保存できません。開いて確認してください'};
 const lines=v=>lineCount(data.warnings.filter(w=>w.sev===v));
 const fix=data.leaks.length,check=lines('check');
 if(data.warnings.some(w=>w.sev==='fix'))return {cls:'bad',text:`${SEV.fix}（${fix}か所）`};
 if(check)return {cls:'warnsum',text:`${SEV.check}（${check}件）`};
 return {cls:'ok',text:'チェック完了'};
}
const stateLine=data=>{const r=resultOf(data);if(r.cls!=='ok')return '';return `<p class="checkstate ${r.cls}"><b>${r.cls==='ok'?icon('check',17):icon('warn',17)}${esc(r.text)}</b></p>`};
// 複数ファイルの保存画面：1行の要約を書き、修正や確認が必要なファイルだけ開いておく
function cardState(i,f,data){
 const sum=$('cardSum'+i),card=$('card'+i);if(!sum)return;
 const r=resultOf(data);
 sum.textContent=(data?summaryOf(f)+'・':'')+r.text;
 sum.classList.remove('bad','warnsum','ok');sum.classList.add(r.cls);
 if(r.cls!=='ok')card.open=true;
}
// 保存するファイル名を確かめる（元のファイルと同じ名前・使えない文字は不可）
function checkName(i){
 const input=$('filename'+i),f=state.files[i],ext=f.ext;
 let name=input.value.trim();
 if(!name||name[0]==='.'||/[\\/:*?"<>|\x00-\x1F]/.test(name)||/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(name)){
   input.setCustomValidity('使えるファイル名を入力してください。');input.reportValidity();return null
 }
 if(!name.toLowerCase().endsWith('.'+ext))name+='.'+ext;
 if(state.files.some(x=>x.name.toLowerCase()===name.toLowerCase())){
   input.setCustomValidity('元のファイルと異なる名前を指定してください。');input.reportValidity();return null
 }
 input.value=f.filename=name;
 return name
}
const MIME={csv:'text/csv',tsv:'text/tab-separated-values',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',zip:'application/zip'};
function download(name,bytes,ext){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([bytes],{type:MIME[ext]}));
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function saved(name,fix=''){
 modal('ダウンロードを開始しました',`<p>${esc(name)}</p>${fix?`<div class="notice bad">${icon('warn')}<div><p>${esc(fix)}</p></div></div>`:''}<p>保存したファイルを開き、元の情報が残っていないか確認してください。</p><div class="end"><button class="btn" data-a="close">結果に戻る</button><button class="btn primary" data-a="reset">最初に戻る</button></div>`)
}
// 「修正が必要」が残るファイルは、直すか、残っている場所を確認したうえで確認用として保存する欄にチェックするまで保存しない（1件ずつ・まとめてとも）
const needsFix=f=>!!f.prepared&&f.prepared.warnings.some(w=>w.sev==='fix');
const canSave=f=>!!f.prepared&&(!needsFix(f)||!!f.ack);
const outName=(f,name)=>needsFix(f)&&!name.startsWith('要修正_')?'要修正_'+name:name;
// 接頭辞・拡張子・番号を付けたあとの最終的な名前が、読み込んだファイルの名前と同じでないか
const sameAsOriginal=name=>state.files.some(x=>x.name.toLowerCase()===name.toLowerCase());
const FIX_FILE='このファイルには修正が必要な場所が残っています。内容を確認し、修正が終わるまで共有しないでください。';
const FIX_ZIP='このZIPには、修正が必要なファイルが含まれています。内容を確認し、修正が終わるまで共有しないでください。';
function syncSave(){
 const ok=!!$('confirmed')?.checked,files=state.files,one=files.length===1;
 if($('save'))$('save').disabled=!ok||(one?!canSave(files[0]):!files.some(canSave));
 files.forEach((f,i)=>{if($('save'+i))$('save'+i).disabled=!ok||!canSave(f)});
 const blocked=files.filter(f=>needsFix(f)&&!f.ack).length,hint=$('saveHint');
 if(!hint)return;
 // 確認欄が画面の下に隠れていることがあるので、移動するボタンを添える（チェックは自分で入れる）
 const ackAt=files.findIndex(f=>needsFix(f)&&!f.ack);
 const go=(t,label)=>` <button class="link" data-a="toCheck" data-t="${t}">${label}</button>`;
 hint.innerHTML=!ok?'保存するには内容の確認が必要です。'+($('confirmed')?go('confirmed','確認欄へ移動'):''):!blocked?'':(one?'修正が必要な場所を直すか、確認用として保存する欄にチェックすると保存できます。':`修正が必要なファイル（${blocked}件）は、まとめて保存に含めません。`)+go('ack'+ackAt,'確認用の欄へ移動');
}
function save1(i){
 const f=state.files[i];
 if(!f||!canSave(f)||!$('confirmed')?.checked)return;
 let name=checkName(i);if(!name)return;
 name=outName(f,name);
 if(sameAsOriginal(name)){const el=$('filename'+i);el.setCustomValidity(`保存するときの名前（${name}）が元のファイルと同じになります。別の名前にしてください。`);el.reportValidity();return}
 download(name,f.prepared.bytes,f.ext);saved(name,needsFix(f)?FIX_FILE:'')
}
async function saveAll(){
 if(!$('confirmed')?.checked)return;
 const ready=state.files.map((f,i)=>[f,i]).filter(([f])=>canSave(f)),used=new Set(),items=[];
 for(const [f,i] of ready){
   let name=checkName(i);if(!name)return;
   name=outName(f,name);
   // zip の中で名前が重なるときは番号を足す
   for(let k=2;used.has(name.toLowerCase())||sameAsOriginal(name);k++)name=outName(f,f.filename.replace(/(\.[^.]+)$/,`(${k})$1`));
   used.add(name.toLowerCase());items.push({name,data:f.prepared.bytes});
 }
 if(!items.length)return;
 // 修正が必要なファイルが1件でも入るときは、ZIPの名前にも「要修正_」を付ける
 const fix=ready.some(([f])=>needsFix(f));
 let zipName=fix?'要修正_まとめて.zip':'置換済み_まとめて.zip';
 for(let k=2;sameAsOriginal(zipName);k++)zipName=zipName.replace(/(?:\(\d+\))?\.zip$/,`(${k}).zip`);
 download(zipName,await PZ.zip(items),'zip');saved(zipName+`（${items.length} 件）`,fix?FIX_ZIP:'')
}
function chooseMode(k){
 if(state.mode===k&&!state.pattern&&!state.custom&&!state.changes.size)return;
 if((state.custom||state.changes.size)&&!confirm('列とセルの個別の変更を取り消し、選んだ設定に切り替えますか？'))return;
 state.mode=k;state.pattern=null;applyChoice()
}
// 置き換え方を全ファイルに当て直す
function applyChoice(){
 state.part=0;state.flag=false;state.custom=false;state.modified=false;state.changes.clear();
 if($('pick'))$('pick').innerHTML=picks();
 document.querySelector('.selected')?.focus({preventScroll:true});
 if($('original')&&!state.file?.doc){textUpdate();return}
 for(const f of state.files)if(!f.doc){
   for(const sh of f.model.sheets)for(const c of sh.columns)if(c.previous){Object.assign(c,c.previous);delete c.previous}
   PZ.applyPreset(f.model,preset())
 }
 if(state.page===2)update('',true)
}
function reset(){if(dlg.open)dlg.close();home()}
function askHome(){
 if(state.files.length||state.txt)modal('最初に戻りますか？','<p>読み込んだデータ・置き換え設定・名前の対応表をこの画面から消します。</p>'+end('reset','最初に戻る','キャンセル'));else reset()
}

// ---------- 名前の対応表（画面に出すだけ。保存・ダウンロード・元に戻す機能はありません） ----------
function showMap(){
 const {session}=state,code=session.nameStyle==='code';
 const realOf=key=>{const p=session.known.get(key);return key.startsWith('カナ:')?key.slice(3):p&&p.mei?p.sei+' '+p.mei:key};
 const rows=code?[...session.codes].map(([k,c])=>[realOf(k.replace(/^姓:/,'')),c,'']):
  [...session.persons].filter(([k,f])=>!k.startsWith('L:')).map(([k,f])=>[realOf(k),f.mei?f.sei+' '+f.mei:f.sei,f.mei?(f.seiR||'')+' '+(f.meiR||''):f.seiR||'']);
 rows.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
 modal('名前の対応表',`<p class="sub">この画面で確認するためだけの表です。保存やダウンロードはできません。「最初に戻る」で消えます。</p>
 <div class="mapbox" tabindex="0" role="region" aria-label="名前の対応表"><table><thead><tr><th scope="col">元の名前</th><th scope="col">${code?'番号':'偽名'}</th>${code?'':'<th scope="col">読み</th>'}</tr></thead>
 <tbody>${rows.map(r=>`<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td>${code?'':`<td>${esc(r[2])}</td>`}</tr>`).join('')}</tbody></table></div>${end('close','閉じる')}`);
 dlg.classList.add('wide')
}

// ---------- 設定（見出しのキーワード・自分のパターン。保存するのは設定だけ） ----------
const STORE='pz-settings-v1';
const EXTRA=['publish','test','contact','secrets'];
let patterns=[];
function settingsObj(){return {app:'pii-replacer',version:1,rules:PZ.getRules(),presets:patterns}}
function persist(){try{localStorage.setItem(STORE,JSON.stringify(settingsObj()));return true}catch{return false}}
function applySettings(j){
 if(!j||typeof j!=='object'||Array.isArray(j))throw Error('設定の形式が正しくありません。');
 if(j.rules)PZ.setRules(j.rules);
 if(Array.isArray(j.presets))for(const raw of j.presets.slice(0,50)){
   try{const p=PZ.sanitizePreset(raw),i=patterns.findIndex(x=>x.name===p.name);if(i>=0)patterns[i]=p;else patterns.push(p)}catch{/* 読めないパターンは飛ばす */}
 }
}
try{const j=JSON.parse(localStorage.getItem(STORE)||'null');if(j)applySettings(j)}catch{/* 保存できない環境では初めの設定で動く */}
// キーワードを変えたら、読み込み済みのファイルの列も判定し直す
function reanalyzeAll(){
 for(const f of state.files)if(!f.doc){for(const sh of f.model.sheets)PZ.reanalyzeSheet(sh,f.model.shared);PZ.applyPreset(f.model,preset())}
 state.changes.clear();state.custom=false;state.part=0;state.flag=false;
 if(state.page===2)update('',true)
}
function settings(msg='',warn=false){
 const rules=PZ.getRules(),canSave=state.page===2&&state.files.length||state.page===4;
 modal('設定',`${msg?tip(msg,warn):''}<p class="sub">保存するのは設定だけです。読み込んだデータや名前の対応は保存しません。</p>
 <details class="rulebox"><summary>ほかの置き換え方</summary><ul class="patlist">${EXTRA.map(k=>`<li class="between"><span><b>${esc(PZ.PRESETS[k].label)}</b><br><small class="sub">${esc(PZ.PRESETS[k].desc)}</small></span><button class="link" data-a="useBuiltin" data-k="${k}" ${canSave?'':'disabled'}>使う</button></li>`).join('')}</ul></details>
 <section class="stack"><h3>自分のパターン</h3>
 ${patterns.length?`<ul class="patlist">${patterns.map((p,i)=>`<li class="between"><b>${esc(p.name)}</b><span class="row"><button class="link" data-a="usePattern" data-i="${i}" ${canSave?'':'disabled'}>使う</button><button class="link" data-a="delPattern" data-i="${i}" aria-label="パターン「${esc(p.name)}」を削除">削除</button></span></li>`).join('')}</ul>`:'<p class="sub">まだありません。</p>'}
 <div class="row addrow"><input type="text" id="patName" maxlength="40" autocomplete="off" placeholder="パターンの名前" aria-label="保存するパターンの名前" ${canSave?'':'disabled'}><button class="btn" data-a="savePattern" ${canSave?'':'disabled'}>今の設定を保存</button></div>
 <p class="sub">${canSave?'今の置き換え方と、列ごとに変えた設定を保存します。':'パターンの保存と切り替えは、置き換え方を選ぶ画面で使えます。'}</p></section>
 <details class="rulebox"><summary>見出しのキーワード（列の判定に使う言葉）</summary>
 <p class="sub">1行に1つ。「=姓」は見出しが「姓」だけのとき、「^姓」は「姓」で始まるとき、「課$」は「課」で終わるときに当てはまります。</p>
 <div class="rules">${PZ.RULE_KEYS.map(k=>`<label><b>${esc(PZ.RULE_LABEL[k])}</b><textarea id="rule-${k}" rows="3" spellcheck="false">${esc(rules[k].join('\n'))}</textarea></label>`).join('')}</div>
 <div class="end"><button class="btn primary" data-a="saveRules">保存して判定し直す</button></div></details>
 <div class="row wrap"><button class="btn" data-a="exportSettings">${icon('save',17)}設定を書き出す</button><button class="btn" data-a="importSettings">${icon('upload',17)}設定を読み込む</button><button class="link" data-a="resetSettings">初めの設定に戻す</button>
 <input type="file" id="settingsFile" accept=".json,application/json" hidden></div>${end('close','閉じる')}`);
 dlg.classList.add('wide')
}
function collectRules(){const o={};for(const k of PZ.RULE_KEYS)o[k]=$('rule-'+k).value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);return o}
function savePattern(){
 const input=$('patName'),name=input.value.trim();
 if(!name){input.setCustomValidity('パターンの名前を入力してください。');input.reportValidity();return}
 const models=state.files.filter(f=>!f.doc).map(f=>f.model),base=presetObj();
 const extra={nameStyle:nameStyle(),otherCells:base.otherCells!==false,kinds:PZ.textKindsFor(preset())};
 const p=models.length?PZ.presetFromModels(models,name,extra):PZ.sanitizePreset({name,map:base.map,other:base.other,...extra});
 const i=patterns.findIndex(x=>x.name===p.name);
 if(i>=0){if(!confirm(`パターン「${p.name}」を上書きしますか？`))return;patterns[i]=p}else patterns.push(p);
 settings(persist()?`パターン「${p.name}」を保存しました。`:'このブラウザでは保存できませんでした。設定を書き出しておいてください。',!persist())
}
// 読み込みは画面のファイル選択からだけ受け付ける（中身は設定として確かめてから使う）
async function importSettings(file){
 try{
   if(file.size>1024*1024)throw Error('設定のファイルが大きすぎます。');
   applySettings(JSON.parse(await file.text()));persist();reanalyzeAll();settings('設定を読み込みました。読み込み済みのファイルも判定し直しました。')
 }catch(e){settings('読み込めませんでした：'+(e.message||e),true)}
}

document.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-a]');if(!b||b.disabled)return;
 const act=b.dataset.a;
 switch(act){
 case 'help':modal('使い方',`<p><b>1　データを読み込む</b><br>ファイルを選ぶか、文章を貼り付けます。ファイルは複数まとめて読み込めます。サンプルの名簿なら、すぐに設定画面を試せます。</p>
 <p><b>2　置き換え方を選ぶ</b><br>基本の設定を選び、表では列ごとに調整します。黄色のセルを選ぶと、変更後の内容を入力できます。Wordでは「名前の候補」から、置き換える名前を選んだり追加したりできます。</p>
 <p><b>3　結果を確認する</b><br>「変更前」と「変更後」を切り替えて見比べます。表は50行ずつ表示します。「見出し」からデータの開始行を変更できます。</p>
 ${tip('ファイルは端末内で処理します。同じ人には、どのファイルでも同じ偽名を使います。どの設定でも検出したパスワード・口座・個人番号・カード番号は削除します。名前の対応表は画面で見るだけで、保存しません。画像や図形なども含め、共有前に必ず結果を確認してください。',true)}${end('close','閉じる')}`);break;
 case 'close':dlg.close();break;
 case 'home':askHome();break;
 case 'reset':reset();break;
 case 'go1':upload();break;
 case 'go2':review(false);break;
 case 'go3':finish();break;
 case 'paste':state=fresh();textPage();$('original').focus();break;
 case 'choose':$('file').click();break;
 case 'remove':{
   const i=Number(b.dataset.i);state.files.splice(i,1);state.cur=0;state.sheet=0;
   state.changes=PZ.editsWithoutFile(state.changes,i);
   // 残ったファイルも作り直して、取り消したファイルの名前や番号を検査・対応表に残さない
   for(const f of state.files){f.output=null;f.prepared=null}
   renumber();upload();break}
 case 'sample':await loadFiles([null]);break;
 case 'mode':chooseMode(b.dataset.mode);break;
 case 'before':case 'after':state.before=act==='before';drawTable(act);break;
 case 'modified':case 'flag':state.part=0;state[act]=!state[act];drawTable(act,true);break;
 case 'cell':edit(b);break;
 case 'empty':$('edited').value='';$('edited').focus();break;
 case 'undo':case 'apply':{
 const c=state.edit;
 if(act==='apply'&&c.warn&&$('edited').value===c.before){$('edited').focus();editError('元の値のままでは保存できません。変更後の値を入力するか、「空欄にする」を選んでください。');break}
 if(act==='apply'&&(/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test($('edited').value)||$('edited').value.length>32767)){editError('制御文字を除き、32,767文字以内にしてください。');break}
 if(act==='undo')state.changes.delete(c.id);else state.changes.set(c.id,$('edited').value);
 dlg.close();state.before=false;await update('cell'+c.id);showToast(act==='undo'?'手入力を取り消しました':'変更を反映しました');break}
 case 'header':showHeader();break;
 case 'reheader':reheader();break;
 case 'more':case 'prev':state.part+=act==='more'?1:-1;drawTable(act,true);break;
 case 'jump':if(dlg.open)dlg.close();jumpTo(b);break;
 case 'how':showHow(b);break;
 case 'jumpdoc':dlg.close();state.cur=Number(b.dataset.file);review(false);setTimeout(()=>{const c=$('cands');if(c){c.open=true;$('addName')?.focus()}},0);break;
 case 'toCheck':{const t=b.dataset.t,el=t==='confirmed'?$('confirmed'):document.querySelector(`[data-ack="${t.slice(3)}"]`);if(!el)break;const box=el.closest('label')||el;
   const card=el.closest('details');if(card)card.open=true;
   box.scrollIntoView?.({block:'center',behavior:'smooth'});el.focus({preventScroll:true});box.classList.remove('flash');void box.offsetWidth;box.classList.add('flash');setTimeout(()=>box.classList.remove('flash'),2400);break}
 case 'resolve':state.cur=Number(b.dataset.file);state.sheet=Number(b.dataset.sheet);state.part=0;state.flag=true;state.before=false;state.modified=false;review(false);break;
 case 'save1':save1(Number(b.dataset.i));break;
 case 'saveAll':await saveAll();break;
 case 'utf8':state.files[Number(b.dataset.i)].utf8=true;finish();break;
 case 'addName':{
   const input=$('addName'),p=PZ.parseName(input.value);
   if(!p||!p.sei){input.setCustomValidity('姓と名を入力してください（例：山田 太郎）。');input.reportValidity();break}
   state.names.set(p.key,{sei:p.sei,mei:p.mei});for(const f of state.files)if(f.doc)exOf(f).delete(p.key);input.value='';
   await update();showToast(`「${p.sei}${p.mei?' '+p.mei:''}」を追加しました`);$('addName')?.focus();break}
 case 'unadd':state.names.delete(b.dataset.key);await update();break;
 case 'map':showMap();break;
 case 'settings':settings();break;
 case 'usePattern':{const p=patterns[Number(b.dataset.i)];if(!p)break;
   if((state.custom||state.changes.size)&&!confirm('列とセルの個別の変更を取り消し、このパターンに切り替えますか？'))break;
   state.pattern=p;dlg.close();applyChoice();showToast(`パターン「${p.name}」を使います`);break}
 case 'useBuiltin':{const k=b.dataset.k;if(!EXTRA.includes(k))break;
   if((state.custom||state.changes.size)&&!confirm('列とセルの個別の変更を取り消し、この置き換え方に切り替えますか？'))break;
   state.pattern={...PZ.PRESETS[k],name:PZ.PRESETS[k].label,builtin:true};dlg.close();applyChoice();showToast(`「${PZ.PRESETS[k].label}」で置き換えます`);break}
 case 'delPattern':{const p=patterns[Number(b.dataset.i)];if(!p||!confirm(`パターン「${p.name}」を削除しますか？`))break;
   patterns.splice(Number(b.dataset.i),1);persist();settings('削除しました。');break}
 case 'savePattern':savePattern();break;
 case 'saveRules':
   try{PZ.setRules(collectRules());const ok=persist();reanalyzeAll();settings(ok?'保存しました。読み込み済みのファイルも判定し直しました。':'判定し直しました（このブラウザでは保存できないため、設定を書き出しておいてください）。',!ok)}
   catch(err){settings(err.message||String(err),true)}
   break;
 case 'exportSettings':download('個人情報置き換えツール_設定.json',new TextEncoder().encode(JSON.stringify(settingsObj(),null,2)),'json');break;
 case 'importSettings':$('settingsFile').click();break;
 case 'resetSettings':
   if(!confirm('見出しのキーワードを初めの設定に戻します。自分のパターンは残ります。よろしいですか？'))break;
   PZ.setRules(null);persist();reanalyzeAll();settings('初めの設定に戻しました。');break;
 case 'clearText':case 'example':
 if(state.txt&&act==='example'&&!confirm('入力中の文章をサンプルに置き換えますか？'))break;
 $('original').value=act==='example'?sampleText:'';state.session=new PZ.Session();textUpdate();$('original').focus();break;
 case 'copy':
 try{await navigator.clipboard.writeText(state.result);showToast('変更後の文章をコピーしました')}catch{
 const range=document.createRange();range.selectNodeContents($('converted'));const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);showToast('選択した文章をコピーしてください。')}
 }
});
document.addEventListener('input',e=>{
 const t=e.target;
 if(t.dataset.fname!==undefined){state.files[Number(t.dataset.fname)].filename=t.value;state.files[Number(t.dataset.fname)].named=true;t.setCustomValidity('')}
 if(t.id==='edited'||t.id==='addName'||t.id==='patName')t.setCustomValidity('');if(t.id==='edited'&&$('editErr'))$('editErr').textContent='';
 if(t.id==='original'&&!state.file?.doc)textUpdate();
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='addName'){e.preventDefault();document.querySelector('[data-a="addName"]').click()}});
document.addEventListener('change',e=>{
 const t=e.target;
 if(t.dataset.ack!==undefined){const f=state.files[Number(t.dataset.ack)];if(f)f.ack=t.checked;syncSave()}
 if(t.id==='confirmed')syncSave();
 if(t.id==='markOpt'){state.mark=t.checked;(async()=>{await update('',false,false);finish()})()}
 if(t.id==='file'){const list=[...t.files];t.value='';if(list.length)loadFiles(list)}
 if(t.id==='settingsFile'){const file=t.files[0];t.value='';if(file)importSettings(file)}
 if(t.id==='fileSel'){state.cur=Number(t.value);state.sheet=0;state.part=0;state.flag=state.modified=state.before=false;review(false);$('fileSel')?.focus()}
 if(t.dataset.cand!==undefined){const ex=exOf(state.file);if(t.checked)ex.delete(t.dataset.cand);else ex.add(t.dataset.cand);update()}
 if(t.id==='sheet'){state.sheet=Number(t.value);state.stats=state.file.output.sheets[state.sheet];state.part=0;state.flag=state.modified=false;drawTable('sheet',true)}
 if(t.dataset.column!==undefined){
 const j=Number(t.dataset.column),c=activeSheet().columns[j];
 if(['full','phone','email','id','birth','address'].includes(t.value)){
 c.previous={role:c.role,detected:c.detected};c.role=t.value;c.detected=true;c.action=c.role==='full'?'fake':c.role==='birth'?'age':c.role==='address'?'city':'dummy'
 }else c.action=t.value;
 const suffix='/'+j,prefix=state.cur+'/'+state.sheet+'/';
 for(const id of state.changes.keys())if(id.startsWith(prefix)&&id.endsWith(suffix))state.changes.delete(id);
 state.custom=true;state.flag=state.modified=state.before=false;state.part=0;update(t.id)
 }
});
document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();$('drop')?.classList.add('drag')}});
document.addEventListener('dragleave',()=>{$('drop')?.classList.remove('drag')});
document.addEventListener('drop',e=>{
 e.preventDefault();$('drop')?.classList.remove('drag');
 if(dlg.open||!e.dataTransfer.files.length)return;
 if(state.page>1){showToast('ファイルを追加するには、読み込みの画面に戻ってください。');return}
 loadFiles([...e.dataTransfer.files])
});
dlg.addEventListener('close',()=>{dlg.replaceChildren();dlg.classList.remove('wide')});
home();
