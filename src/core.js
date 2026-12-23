// ===== 個人情報置き換えツール コア（画面に依存しない処理） =====
const PZ = (() => {
  'use strict';

  // ---------- 辞書 ----------
  function parseDict(raw) {
    const seen = new Set(), out = [];
    for (const s of raw.split(',')) {
      const [k, r] = s.split(':').map(x => (x || '').trim());
      if (!k || !r || seen.has(k)) continue;
      seen.add(k); out.push({ k, r });
    }
    return out;
  }
  const SURNAMES = parseDict(PZ_DICT.SURNAMES);
  const MALE = parseDict(PZ_DICT.MALE);
  const FEMALE = parseDict(PZ_DICT.FEMALE);
  const SURNAME_SET = new Set(SURNAMES.map(x => x.k));
  const GIVEN_SET = new Set([...MALE, ...FEMALE].map(x => x.k));
  const SURNAME_READ = new Map(SURNAMES.map(x => [x.k, x.r]));
  const GIVEN_READ = new Map([...MALE, ...FEMALE].map(x => [x.k, x.r]));

  // ---------- 文字種 ----------
  const K = '\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF々〆ヶヵ';      // 漢字
  const KANA = 'ぁ-ゖァ-ヺー';
  const NAME_CH_RE = new RegExp(`^[${K}${KANA}]+$`);
  const KANJI_START_RE = new RegExp(`^[${K}]`);
  const KANA_ONLY_RE = /^[ぁ-ゖァ-ヺーｦ-ﾟ･・ 　]+$/;
  // 名前の中に出てこない字（課名・役職などの誤検出よけ）
  const NOT_NAME_CH = /[者課係所会社局室員職県町庁省団体様殿位等的性用年時分件号階]/;
  // 「〇〇市在住」「〇〇区出身」など、地名＋居住を表す語を含むものは名前ではない
  const NOT_NAME_WORD = /(?:在住|在勤|出身|居住)/;
  // 氏名の欄に書かれる、人の名前ではない語（合計の行、空席、部門名など）。名前として扱うと、備考の同じ語まで偽名に変わってしまう
  const NOT_PERSON = new Set(('合計,小計,総計,累計,平均,件数,人数,総数,未定,不明,不在,未記入,未登録,未設定,未入力,未確認,未選択,確認中,調整中,選考中,募集中,採用予定,' +
    '欠員,欠番,空席,空欄,空白,同上,同左,同右,上記,下記,別紙,別記,省略,匿名,該当,該当無,無記名,全員,各自,各位,一同,複数,複数名,有志,新任,後任,前任,退職,退職済,休職,休職中,' +
    '総務,人事,経理,営業,広報,企画,法務,財務,事務,事務局,受付,窓口,本社,支社,本部,本店,支店').split(','));
  const isNotPerson = v => NOT_PERSON.has(String(v == null ? '' : v).replace(/[ \u3000]+/g, ''));
  // 「山田 太郎さん」のように敬称が付いたものは、名前だけのセルではない（文章として扱い、敬称を残して置き換える）
  const HONOR_END = /.(?:さん|さま|様|氏|殿|くん|ちゃん)$/;
  const HONOR = '(?:さん|様|さま|氏|殿|君|くん|ちゃん|先生|課長|部長|係長|班長|室長|局長|所長|次長|参事|主査|主幹|主任|主事|技師|補佐|専門員|委員|会長|社長|副)';

  function hiraToKata(s) { return s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60)); }
  function kataToHira(s) { return s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)); }
  const HALF_BASE = 'ｧｱｨｲｩｳｪｴｫｵｶｷｸｹｺｻｼｽｾｿﾀﾁｯﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓｬﾔｭﾕｮﾖﾗﾘﾙﾚﾛﾜｦﾝｰ';
  const FULL_BASE = 'ァアィイゥウェエォオカキクケコサシスセソタチッツテトナニヌネノハヒフヘホマミムメモャヤュユョヨラリルレロワヲンー';
  const F2H = new Map();
  [...FULL_BASE].forEach((c, i) => F2H.set(c, HALF_BASE[i]));
  for (const c of 'カキクケコサシスセソタチツテトハヒフヘホ') F2H.set(String.fromCharCode(c.charCodeAt(0) + 1), F2H.get(c) + 'ﾞ');
  for (const c of 'ハヒフヘホ') F2H.set(String.fromCharCode(c.charCodeAt(0) + 2), F2H.get(c) + 'ﾟ');
  F2H.set('ヴ', 'ｳﾞ');
  function kataToHalf(s) { return [...s].map(c => F2H.get(c) || c).join(''); }
  function kanaStyle(s) {
    if (/[ｦ-ﾟ]/.test(s)) return 'half';
    if (/[ァ-ヺ]/.test(s)) return 'kata';
    if (/[ぁ-ゖ]/.test(s)) return 'hira';
    return 'kata';
  }
  function renderKana(hira, style) {
    if (style === 'hira') return hira;
    const k = hiraToKata(hira);
    return style === 'half' ? kataToHalf(k) : k;
  }
  function sepOf(s) { return /\u3000/.test(s) ? '\u3000' : / /.test(s) ? ' ' : ''; }
  const stripSp = s => s.replace(/[ \u3000]+/g, '');
  // 番号を比べるときだけ、全角の数字・ハイフン・かっこ・空白を半角にそろえる（1文字は1文字のままなので、場所はずれない）。
  // 表示や保存する文字は変えない。英字を含むパスワードなどには使わない
  const FOLD_N = { '－': '-', '‐': '-', '−': '-', 'ー': '-', '（': '(', '）': ')', '\u3000': ' ', '＋': '+' };
  const foldNum = s => String(s).replace(/[０-９－‐−ー（）\u3000＋]/g, c => FOLD_N[c] || String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  const HAS_DIGIT = /[0-9０-９]/;
  const isNumeric = v => /[0-9０-９]/.test(v) && /^[0-9０-９\s\-‐－−ー()（）+＋]+$/.test(v);
  // 番号の列の値（社員番号など）の照合専用。表示・保存には使わない。
  // 英数字の全角・半角と大文字・小文字をそろえる（foldWide）。照合の鍵（idKey）はハイフンと空白も除く。先頭の0は区別する
  // 原文上の位置を使うため、小文字化は英字だけに限る。
  const foldWide = s => foldNum(s).replace(/[Ａ-Ｚａ-ｚ＿]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[A-Z]/g, c => c.toLowerCase());
  const idKey = s => foldWide(s).replace(/[- ]/g, '');
  const isId = v => HAS_DIGIT.test(v) && /^[a-z0-9_ -]+$/.test(foldWide(v));

  // 登録番号を先頭から1文字ずつたどる。区切りを消さずに読むので、数字の隣接と
  // ダミーの位置を元の文字列上で判定できる。表記をそろえた後の番号だけを登録する。
  function makeIdMatcher(keys) {
    const root = Object.create(null);
    for (const key of keys) {
      let node = root;
      for (const ch of key) node = (node[ch] ||= Object.create(null));
      node.key = key;
    }
    const digit = ch => ch >= '0' && ch <= '9';
    return (text, found) => {
      let covered = 0;
      for (let start = 0; start < text.length; start++) {
        let node = root[text[start]];
        if (!node || digit(text[start - 1])) continue;
        // 「482610 12件」では 4826101 の直後に 2 が続く。先に見つけた
        // 482610 の境界は有効なので、より長い一致が確定するまで覚えておく。
        let key = null, end = start;
        for (let i = start + 1; i < text.length; i++) {
          const ch = text[i];
          if (ch === ' ' || ch === '-') continue;
          node = node[ch];
          if (!node) break;
          if (node.key && !digit(text[i + 1])) { key = node.key; end = i + 1; }
        }
        // 同じ範囲の内側だけで再度一致したものを二重に数えない。
        if (key && end > covered) { found(key, start, end); covered = end; }
      }
    };
  }

  // ---------- 名前の分解・判定 ----------
  function longestPrefix(s, set, lens) {
    for (const n of lens) if (s.length >= n && set.has(s.slice(0, n))) return s.slice(0, n);
    return '';
  }
  function splitBySurname(v) {
    const sei = longestPrefix(v, SURNAME_SET, [3, 2, 1]);
    if (sei && v.length > sei.length) return { sei, mei: v.slice(sei.length), dict: true };
    if (sei && v.length === sei.length) return { sei, mei: '', dict: true };
    if (v.length >= 3) return { sei: v.slice(0, 2), mei: v.slice(2), dict: false };
    return { sei: v.slice(0, 1), mei: v.slice(1), dict: false };
  }
  // セルの値が「名前だけ」なら {sei, mei, sep, key, dict} を返す
  function parseName(v) {
    v = String(v == null ? '' : v).trim();
    if (!v || v.length > 13 || isNotPerson(v) || NOT_NAME_WORD.test(v) || HONOR_END.test(v.replace(/^\S+[ \u3000]+/, ''))) return null;
    const m = /^(\S+)([ \u3000]+)(\S+)$/.exec(v);
    if (m) {
      if (!NAME_CH_RE.test(m[1]) || !NAME_CH_RE.test(m[3]) || !KANJI_START_RE.test(m[1])) return null;
      if (m[1].length > 4 || m[3].length > 5 || NOT_NAME_CH.test(m[1] + m[3])) return null;
      return { sei: m[1], mei: m[3], sep: m[2].includes('\u3000') ? '\u3000' : ' ', key: m[1] + m[3], dict: SURNAME_SET.has(m[1]) };
    }
    if (!NAME_CH_RE.test(v) || !KANJI_START_RE.test(v) || v.length < 2 || v.length > 6 || NOT_NAME_CH.test(v)) return null;
    const sp = splitBySurname(v);
    return { sei: sp.sei, mei: sp.mei, sep: '', key: v, dict: sp.dict };
  }
  // 名前らしさ（列の中身判定用）：辞書にある姓で始まる
  function looksLikeName(v) { const p = parseName(v); return !!(p && p.dict); }
  function parseKana(v) {
    v = String(v || '').trim();
    if (!v || !KANA_ONLY_RE.test(v)) return null;
    return { style: kanaStyle(v), sep: sepOf(v) };
  }

  // ---------- 対応表（ページを開いている間だけ） ----------
  const HIGH_RISK = new Set(['secret', 'bank', 'mynumber', 'card']);
  class Session {
    constructor(rng) { this.rng = rng || Math.random; this.nameStyle = 'fake'; this.reset(); }
    reset() {
      this.persons = new Map();   // 元の名前(空白なし) -> 偽名
      this.seiMap = new Map();    // 元の姓 -> 偽の姓
      this.meiMap = new Map();    // 名だけの列用
      this.usedSei = new Set(); this.usedFull = new Set();
      this.seiLoad = new Map();   // 偽の姓 -> その姓を使っている人数（かたよらないように選ぶ）
      this.extraSei = new Set();  // 偽の姓が足りないときに使う、元のデータにもある姓
      this.nameShortage = new Set(); // ほかの人と同じ偽名になった人
      this.kana = new Map();      // フリガナの列の元の読み（空白なしのカタカナ）-> 表示用（残っていないかの確認だけに使う）
      this.readings = new Map();  // 元の名前・姓 -> 元の読み（偽名の読みが偶然同じにならないように避ける）
      this.realKeys = new Set(); this.realSei = new Set();
      this.known = new Map();     // 確定した元の名前 key -> {sei, mei, gender}
      this.dummy = new Map();     // 種類:元の値 -> ダミー
      this.dummyUsed = new Set(); this.emailN = 0; this.idN = 0;
      this.reserved = new Set(); this.shortage = 0;
      this.codes = new Map();     // 元の名前 -> 人物0001
      this.removed = new Map();   // 消した・置き換えた元の値 -> 種類（残っていないかの確認だけに使う）
      this.nameLeft = new Map();  // 手で直した・消した氏名（短いものも含む）-> {kind, role}。残っていないかの確認だけに使う
      this.shortIds = new Set();  // 番号の列で置き換えた4〜5文字の番号（残っていないかの確認だけに使う。「確認が必要」として知らせる）
      this.codeN = 0; this.riskyKeys = null;
      this.touched = new Set();   // この回の処理で使った対応（endRun で使わなかったものを捨てる）
    }
    // 処理の回の始め：今のファイルから集め直す値（元の名前・消した値・短い番号・元の番号）を空にする。
    // 偽名・ダミーの対応は、続けて使うファイルの結果が変わらないよう残し、endRun で今回使わなかったものだけ捨てる
    beginRun() {
      this.known.clear(); this.removed.clear(); this.nameLeft.clear(); this.shortIds.clear(); this.reserved.clear();
      this.realKeys.clear(); this.realSei.clear(); this.touched.clear(); this.kana.clear(); this.readings.clear(); this.gen = (this.gen || 0) + 1;
    }
    // 処理の回の終わり：取り消したファイルや、置き換えなくなった列の元の値を、対応表やメモリに残さない
    endRun() {
      const t = this.touched;
      this.countSharedFakes();
      for (const [m, pre] of [[this.persons, 'n:'], [this.seiMap, 's:'], [this.meiMap, 'm:'], [this.codes, 'c:'], [this.dummy, 'd:']]) for (const k of [...m.keys()]) if (!t.has(pre + k)) m.delete(k);
      t.clear();
      // 捨てた偽名は、また使えるようにする
      this.usedFull.clear(); this.seiLoad.clear(); this.usedSei = new Set([...this.seiMap.values()].map(f => f.k));
      for (const f of this.persons.values()) if (f.mei) { this.usedFull.add(f.sei + f.mei); this.seiLoad.set(f.sei, (this.seiLoad.get(f.sei) || 0) + 1); }
    }
    // 今回使った人のうち、ほかの人と同じ偽名になった人を数え直す（前の回の偽名をそのまま使うときも、毎回同じ数になる）
    countSharedFakes() {
      this.nameShortage.clear();
      const seen = new Set();
      for (const [k, f] of this.persons) {
        if (!f.mei || !this.touched.has('n:' + k)) continue;
        const id = f.sei + ' ' + f.mei;
        if (seen.has(id)) this.nameShortage.add(k); else seen.add(id);
      }
    }
    // 氏名の列の値は、短くても（「ジョン」など）覚える。前後の文字を見て調べるので、ほかの言葉の一部とは区別できる
    noteName(v, kind, role) {
      for (const line of splitLines(v)) for (const part of line.split(/[、,，;；/／]/)) {
        const t = part.replace(/[（(][^（）()]*[)）]/g, '').trim().replace(NAME_TITLE_END, '').trim();
        if (/\p{L}/u.test(t) && !isNotPerson(t) && !BLANK_WORD.test(t) && !NOT_NAME_WORD.test(t) && !NAME_BLANK.test(t.normalize('NFKC')) && !this.nameLeft.has(t)) this.nameLeft.set(t, { kind, role });
      }
    }
    // 6文字未満は誤検知が多いので覚えない（氏名の列の短い値は noteName）。ただし暗証番号などの列で消した値は4文字から覚える（前後が英数字でない一致だけを探す）
    noteRemoved(v, kind) { v = String(v == null ? '' : v).trim(); if (v.length >= (HIGH_RISK.has(kind) ? 4 : 6) && (!this.removed.has(v) || (this.removed.get(v) === 'note' && kind !== 'note'))) this.removed.set(v, kind); }
    // 番号の列で分かっている短い番号（4〜5文字。間の空白やハイフンを含む）は別に覚える。金額や日付と重なることがあるので、自動では消さず「確認が必要」として知らせる
    noteShortId(v) { v = String(v == null ? '' : v).trim(); if (v.length >= 4 && v.length < 6 && isId(v) && idKey(v).length >= 4) this.shortIds.add(v); }
    codeFor(key) {
      this.touched.add('c:' + key);
      let c = this.codes.get(key);
      if (!c) { c = '人物' + String(++this.codeN).padStart(4, '0'); this.codes.set(key, c); }
      return c;
    }
    // 元の番号として出てくる数字の並び（どのファイル・シートにあっても、ダミーがこれと同じにならないようにする）
    reserve(v) { const d = String(v == null ? '' : v).normalize('NFKC').replace(/\D/g, ''); if (d.length >= 2) this.reserved.add(d); }
    // ダミーの数字を選ぶ：使用済み・元の番号と重ならないものを探す。足りなければ数え、画面で知らせる（無限に探さない）
    pickDigits(len, gen, ns, orig, shape) {
      const free = dd => !this.dummyUsed.has(ns + dd), ok = dd => dd !== orig && free(dd) && !this.reserved.has(dd);
      let dd = gen();
      for (let i = 0; i < 200 && !ok(dd); i++) dd = gen();
      if (!ok(dd) && len <= 6) {
        for (let n = 0, max = 10 ** len; n < max; n++) { const c = String(n).padStart(len, '0'); if (shape(c) && ok(c)) { dd = c; break; } }
      }
      if (!ok(dd)) {
        this.shortage++;
        if (!free(dd) || dd === orig) for (let n = 0, max = Math.min(10 ** len, 1e6); n < max; n++) { const c = String(n).padStart(len, '0'); if (shape(c) && free(c) && c !== orig) { dd = c; break; } }
      }
      this.dummyUsed.add(ns + dd); return dd;
    }
    // 電話番号のダミー：並び（ハイフン・全角半角）はそのまま、先頭を「00」にして実在しない番号にする
    dummyPhone(v) {
      const raw = String(v); const n = raw.normalize('NFKC');
      const pre = /^\s*\+81[- ]?/.exec(n); const skip = pre ? (/^\s*[+＋][8８][1１][ -]?/.exec(raw) || [''])[0].length : 0;
      const digits = n.slice(pre ? pre[0].length : 0).replace(/\D/g, '');
      this.noteRemoved(raw,'phone');
      const key = 'p:' + (pre ? '0' + digits.replace(/^0/, '') : digits); this.touched.add('d:' + key);
      let d = this.dummy.get(key);
      if (!d) {
        d = this.pickDigits(digits.length, () => '00' + Array.from({ length: Math.max(0, digits.length - 2) }, () => randDigit(this.rng)).join(''), '', digits, c => c.startsWith('00'));
        this.dummy.set(key, d);
      }
      return renderDigits(raw, d, skip);
    }
    dummyEmail(v) {
      this.noteRemoved(v,'email');
      const key = 'e:' + String(v).trim().toLowerCase(); this.touched.add('d:' + key);
      let d = this.dummy.get(key);
      if (!d) { d = `user${String(++this.emailN).padStart(4, '0')}@example.jp`; this.dummy.set(key, d); }
      return d;
    }
    // 番号のダミー：英字3文字までの頭文字と並びは残し、数字だけ入れ替える（同じ番号は同じダミー）
    dummyId(v) {
      const t = String(v).trim(); this.noteRemoved(t, 'id'); const key = 'i:' + t; this.touched.add('d:' + key);
      let d = this.dummy.get(key);
      if (d) return d;
      if (/^[A-Za-zＡ-Ｚａ-ｚ]{0,3}[-_]?[0-9０-９]+(?:[-_ ][0-9０-９]+)*$/.test(t)) {
        const digits = t.normalize('NFKC').replace(/\D/g, '');
        const zero = digits[0] === '0';
        const dd = this.pickDigits(digits.length, () => [...digits].map((c, k) => k === 0 ? (zero ? '0' : randDigit(this.rng, 1)) : randDigit(this.rng)).join(''), 'i', digits, c => (c[0] === '0') === zero);
        d = renderDigits(t, dd, 0);
      } else {
        // 決まった形でない番号は「ID00001」のような連番にする。元の番号（どのファイルでも）や作った番号と同じ数字の並びは使わない
        let dd;
        for (let i = 0; i < 1e6; i++) { dd = String(++this.idN).padStart(5, '0'); if (!this.reserved.has(dd) && !this.dummyUsed.has('i' + dd)) break; }
        this.dummyUsed.add('i' + dd); d = 'ID' + dd;
      }
      this.dummy.set(key, d);
      return d;
    }
    pick(a) { return a[Math.floor(this.rng() * a.length)]; }
    addReal(sei, mei) { if (sei || mei) this.realKeys.add(sei + mei); if (sei) this.realSei.add(sei); }
    addKnown(p, gender) {
      if (!p || !p.key) return;
      const cur = this.known.get(p.key);
      if (cur) { if (gender && !cur.gender) cur.gender = gender; return; }
      this.known.set(p.key, { sei: p.sei, mei: p.mei, gender: gender || '' });
      this.addReal(p.sei, p.mei);
    }
    // 元のデータのフリガナを覚える（全角・半角・ひらがなの違いはそろえる）
    noteKana(v, keys) {
      const hira = kataToHira(String(v == null ? '' : v).normalize('NFKC')).trim(); if (!hira) return;
      const flat = hiraToKata(stripSp(hira));
      if (flat.length >= 4 && KANA_ONLY_RE.test(flat)) this.kana.set(flat, hiraToKata(hira));
      for (const k of keys || []) { if (!this.readings.has(k)) this.readings.set(k, new Set()); for (const p of hira.split(/ +/)) this.readings.get(k).add(p); }
    }
    // 偽の姓の候補：元のデータにない姓を使う。人数に対して足りないときだけ、元のデータにもある姓を足す
    // （姓と名をそろえた偽名が、元のデータにある名前と同じにならないことは fakeFor で確かめる）
    seiPool() {
      const free = SURNAMES.filter(s => !this.realSei.has(s.k));
      const need = Math.min(SURNAMES.length, Math.max(2, Math.ceil(Math.max(this.known.size, this.persons.size) / 60)));
      const extra = () => SURNAMES.filter(s => this.realSei.has(s.k) && this.extraSei.has(s.k));
      while (free.length + extra().length < need) this.extraSei.add(this.pick(SURNAMES.filter(s => this.realSei.has(s.k) && !this.extraSei.has(s.k))).k);
      return free.concat(extra());
    }
    fakeSei(realSei) {
      this.touched.add('s:' + realSei);
      if (this.seiMap.has(realSei)) return this.seiMap.get(realSei);
      const kana = realSei.replace(/^カナ:/, ''), reads = this.readings.get('s:' + realSei), own = SURNAME_READ.get(realSei);
      const differs = s => s.k !== realSei && s.r !== kana && s.r !== own && !(reads && reads.has(s.r));
      const pool = this.seiPool();
      let c = pool.filter(differs); if (!c.length) c = SURNAMES.filter(differs);
      const unused = c.filter(s => !this.usedSei.has(s.k));
      if (unused.length) c = unused;
      else { const load = s => this.seiLoad.get(s.k) || 0, min = Math.min(...c.map(load)); c = c.filter(s => load(s) === min); }
      const f = this.pick(c);
      this.usedSei.add(f.k); this.seiMap.set(realSei, f);
      return f;
    }
    pool(gender) { return gender === 'm' ? MALE : gender === 'f' ? FEMALE : (this.rng() < 0.5 ? MALE : FEMALE); }
    fakeMeiOnly(realMei, gender) {
      this.touched.add('m:' + realMei);
      if (this.meiMap.has(realMei)) return this.meiMap.get(realMei);
      const own = GIVEN_READ.get(realMei), g = this.pick(this.pool(gender).filter(x => x.k !== realMei && x.r !== own)); this.meiMap.set(realMei, g); return g;
    }
    fakeFor(sei, mei, gender) {
      const key = sei + mei; this.touched.add('n:' + key);
      let f = this.persons.get(key);
      if (f) { if (sei) this.touched.add('s:' + sei); return f; }
      const fs = this.fakeSei(sei);
      if (!mei) {
        f = { sei: fs.k, seiR: fs.r, mei: '', meiR: '', real: key };
      } else {
        let pool = this.pool(gender);
        const reads = this.readings.get('n:' + key), own = GIVEN_READ.get(mei);
        const differs = x => x.k !== mei && x.r !== mei && x.r !== own && !(reads && reads.has(x.r));
        const ok = x => differs(x) && !this.realKeys.has(fs.k + x.k) && !this.usedFull.has(fs.k + x.k);
        let g = null;
        for (let i = 0; i < 80 && !g; i++) { const x = this.pick(pool); if (ok(x)) g = x; }
        // 見つからなければ残りをすべて調べる。それでも空きがなければ重なりを許し、人数は countSharedFakes で数えて画面で知らせる
        if (!g) {
          for (const p of gender ? [pool] : [pool, pool === MALE ? FEMALE : MALE]) { const c = p.filter(ok); if (c.length) { pool = p; g = this.pick(c); break; } }
        }
        if (!g) { const c = pool.filter(x => differs(x) && !this.realKeys.has(fs.k + x.k)); g = this.pick(c.length ? c : pool); }
        f = { sei: fs.k, seiR: fs.r, mei: g.k, meiR: g.r, real: key, gender: pool === MALE ? 'm' : 'f' };
        this.usedFull.add(fs.k + g.k); this.seiLoad.set(fs.k, (this.seiLoad.get(fs.k) || 0) + 1);
      }
      this.persons.set(key, f);
      return f;
    }
  }

  // ---------- 文章の中の名前 ----------
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // names: Map key -> {sei, mei, gender}
  function buildMatcher(names, opts) {
    opts = opts || {};
    const lits = new Map(); // 文字列 -> 正規表現片
    const full = new Map(), seiOnly = new Set();
    for (const [key, p] of names) {
      if (p.mei) {
        full.set(key, p);
        lits.set(p.sei + p.mei, p.sei ? escRe(p.sei) + '[ \\u3000]*' + escRe(p.mei) : escRe(p.mei)); // 間の空白はいくつあってもよい
        if (opts.surnames !== false && p.sei) seiOnly.add(p.sei);
      } else if (p.sei) seiOnly.add(p.sei);
    }
    for (const s of seiOnly) {
      if (lits.has(s)) continue;
      lits.set(s, (s.length === 1 || opts.honorOnly) ? escRe(s) + `(?=${HONOR})` : escRe(s));
    }
    if (!lits.size) return null;
    const alts = [...lits.entries()].sort((a, b) => b[0].length - a[0].length).map(x => x[1]);
    return { re: new RegExp(alts.join('|'), 'g'), full, seiOnly };
  }
  function replacementFor(m, matcher, session) {
    const key = stripSp(m);
    const p = matcher.full.get(key);
    if (session.nameStyle === 'code') return session.codeFor(p ? key : '姓:' + m);
    if (p) {
      const f = session.fakeFor(p.sei, p.mei, p.gender);
      return f.sei + (/[ \u3000]+/.exec(m) || [''])[0] + f.mei; // 元の空白をそのまま残す
    }
    return session.fakeSei(m).k;
  }
  // 返り値: [{from, to, rep, real}]。opts.scrub があれば電話・メール・パスワードなども対象にする
  function findReplacements(S, matcher, session, opts) {
    if (!S) return [];
    const out = [];
    if (matcher) {
      matcher.re.lastIndex = 0;
      let m;
      while ((m = matcher.re.exec(S))) {
        if (!m[0]) { matcher.re.lastIndex++; continue; }
        out.push({ from: m.index, to: m.index + m[0].length, real: m[0], rep: replacementFor(m[0], matcher, session), kind: 'name' });
      }
    }
    const kinds = opts && (opts.kinds || opts.scrub);
    if (!kinds) return out;
    return mergeReps(out.concat(scrubReps(S, session, kinds, opts)));
  }
  function applyReps(S, reps) {
    if (!reps.length) return S;
    let o = '', i = 0;
    for (const r of reps) { o += S.slice(i, r.from) + r.rep; i = r.to; }
    return o + S.slice(i);
  }
  function replaceText(S, matcher, session, opts) { return applyReps(S, findReplacements(S, matcher, session, opts)); }
  // 書式などで分かれた文字列（parts）をつなげて置き換え、結果を元の区切りに戻す。
  // 区切りをまたぐ置き換えは、最初の区切りに新しい値を入れ、残りの区切りからは元の文字を取り除く
  // even：区切りをまたぐ置き換えの文字を、元の文字数の割合で各区切りに配る（印刷のヘッダーの &B などの書式の位置を保つ）
  function spreadReps(parts, reps, even) {
    const starts = []; let p = 0;
    for (const s of parts) { starts.push(p); p += s.length; }
    const out = parts.slice();
    const find = (pos, end) => { for (let k = 0; k < parts.length; k++) { const a = starts[k], b = a + parts[k].length; if (end ? pos > a && pos <= b : pos >= a && pos < b) return k; } return -1; };
    for (const r of [...reps].sort((a, b) => b.from - a.from)) {
      if (r.to <= r.from) continue;
      const i = find(r.from, false), j = find(r.to, true);
      if (i < 0 || j < 0) continue;
      if (i === j) out[i] = out[i].slice(0, r.from - starts[i]) + r.rep + out[i].slice(r.to - starts[i]);
      else if (even) {
        const total = r.to - r.from, rep = String(r.rep); let done = 0;
        for (let k = i; k <= j; k++) {
          const a = Math.max(r.from, starts[k]), b = Math.min(r.to, starts[k] + parts[k].length);
          const from = Math.round(done / total * rep.length); done += b - a;
          const piece = k === j ? rep.slice(from) : rep.slice(from, Math.round(done / total * rep.length));
          out[k] = (k === i ? out[k].slice(0, r.from - starts[k]) : '') + piece + (k === j ? out[k].slice(r.to - starts[k]) : '');
        }
      } else {
        out[i] = out[i].slice(0, r.from - starts[i]) + r.rep;
        for (let k = i + 1; k < j; k++) out[k] = '';
        out[j] = out[j].slice(r.to - starts[j]);
      }
    }
    return out;
  }

  // 名前の候補を探す（既知・手がかり・辞書）
  function refineName(T) {
    // T の先頭から 姓(+名) を読み取る。読めなければ null
    const sp = /^(\S+)([ \u3000])(\S+)$/.exec(T);
    if (sp) {
      if (!KANJI_START_RE.test(sp[1]) || sp[1].length > 4 || sp[3].length > 4) return null;
      if (NOT_NAME_CH.test(sp[1] + sp[3])) return null;
      if (!SURNAME_SET.has(sp[1]) && !GIVEN_SET.has(sp[3])) return null;
      return { sei: sp[1], mei: sp[3], sep: sp[2], text: T };
    }
    const sei = longestPrefix(T, SURNAME_SET, [3, 2, 1]);
    if (!sei) return null;
    const rest = T.slice(sei.length);
    if (!rest) return { sei, mei: '', sep: '', text: sei };
    const g = longestPrefix(rest, GIVEN_SET, [3, 2, 1]);
    if (g) return { sei, mei: g, sep: '', text: sei + g };
    if (rest.length <= 2 && !NOT_NAME_CH.test(rest) && new RegExp(`^[${K}]+$`).test(rest)) return { sei, mei: rest, sep: '', text: T };
    return { sei, mei: '', sep: '', text: sei, partial: true };
  }
  const CLUE_BEFORE_RE = new RegExp(`([${K}]{1,8}(?:[ \\u3000][${K}${KANA}]{1,4})?)(?=${HONOR})`, 'g');
  const CLUE_AFTER_RE = new RegExp(`(?:担当者?|氏名|作成者|申請者|報告者|起案者|承認者|記入者|責任者|連絡者|名前)\\s*[：:]\\s*([${K}]{1,4}(?:[ \\u3000]?[${K}${KANA}]{1,4})?)`, 'g');

  function findCandidates(S, session, opts) {
    opts = opts || {};
    const cands = [];
    const taken = []; // [from,to]
    const overlaps = (a, b) => taken.some(([x, y]) => a < y && b > x);
    const add = (from, text, sei, mei, kind) => {
      const to = from + text.length;
      if (overlaps(from, to)) return;
      taken.push([from, to]);
      cands.push({ from, to, text, key: sei + mei, sei, mei, kind });
    };
    // 1) すでに分かっている名前
    const known = buildMatcher(session.known, { surnames: opts.surnames, honorOnly: opts.honorOnly });
    if (known) {
      known.re.lastIndex = 0; let m;
      while ((m = known.re.exec(S))) {
        const key = stripSp(m[0]); const p = known.full.get(key);
        if (p) add(m.index, m[0], p.sei, p.mei, 'known');
        else add(m.index, m[0], m[0], '', 'known');
      }
    }
    // 2) 手がかり（敬称・役職の前）
    CLUE_BEFORE_RE.lastIndex = 0; let m;
    while ((m = CLUE_BEFORE_RE.exec(S))) {
      const T = m[1];
      for (let i = 0; i < T.length; i++) {
        const sub = T.slice(i);
        if (/^[ \u3000]/.test(sub)) continue;
        const r = refineName(sub);
        if (r && !r.partial && r.text === sub) { add(m.index + i, sub, r.sei, r.mei, 'clue'); break; }
      }
    }
    // 2') 手がかり（「担当：」などの後）
    CLUE_AFTER_RE.lastIndex = 0;
    while ((m = CLUE_AFTER_RE.exec(S))) {
      const T = m[1]; const r = refineName(T);
      if (!r) continue;
      const start = m.index + m[0].length - T.length;
      add(start, r.text, r.sei, r.mei, 'clue');
    }
    // 3) 辞書（よくある姓＋よくある名）
    if (opts.dict !== false) {
      const isK = c => !!c && new RegExp(`[${K}]`).test(c);
      for (let i = 0; i < S.length; i++) {
        if (!isK(S[i])) continue;
        const sei = longestPrefix(S.slice(i, i + 3), SURNAME_SET, [3, 2]);
        if (!sei) continue;
        let j = i + sei.length, sep = '';
        if (S[j] === ' ' || S[j] === '\u3000') { sep = S[j]; j++; }
        const rest = S.slice(j, j + 4);
        let g = longestPrefix(rest, GIVEN_SET, [3, 2, 1]);
        if (g && g.length === 1 && isK(S[j + 1]) && !sep) g = '';
        if (!g && sep) { const mm = new RegExp(`^[${K}]{1,3}`).exec(rest); if (mm && !NOT_NAME_CH.test(mm[0])) g = mm[0]; }
        if (!g) continue;
        add(i, sei + sep + g, sei, g, 'dict');
      }
    }
    cands.sort((a, b) => a.from - b.from);
    return cands;
  }
  // ---------- 置き換えたあとに残った、名前らしい文字 ----------
  // 名字も名前も辞書にない人は、敬称が付いていても自動では置き換えない。出力に残った「東雲 千鶴さん」「担当者：綾小路 隼」などを
  // 「確認が必要」で知らせるために探す。「お客様」「患者さん」「仕様」のような普通の言葉は除く
  const LEFT_WORDS = new Set(('皆,客,奥,娘,息子,嫁,孫,母,父,兄,姉,弟,妹,夫,妻,叔父,叔母,伯父,伯母,祖父,祖母,坊,爺,婆,赤,子,親,旦那,女将,大家,神,仏,王,王子,王女,姫,殿,若,上,何,外,別,他,隣,某,諸,両,彼,各,貴,左,' +
    '同,多,一,異,有,模,空模,雨模,宮,沈,拝,本,御,正,湯,主,暴,細,摂,華,源,平,世間,全員,一同,有志,先方,相手,相手方,親御,巡査,警官,医者,大工,看板,銀行,警察,消防,役場,学校,病院').split(','));
  const LEFT_TAIL = new RegExp('(?:^(?:株式|有限|合同)会社.*|[者員師客社店課係局署庁校会先位仕同神]|.{2,}[室所市県院館省団組]|模|' +
    '(?:総務|営業|経理|人事|企画|開発|製造|技術|業務|管理|広報|事業|本|支)部|(?:幼稚|保育|学|公|動物)園|[社課部係院会所局室班店校園館場町市村隊船組団次事駅]長|' +
    '(?:本|主|婦|夫|友|知|隣|職|芸|新|成|老|住|役|商|管理|世話|料理)人|(?:学|先|新入|卒業|受講|研修|実習)生|(?:運転|助|選|歌|騎|相|若)手|(?:八百|花|本|酒|肉|魚|薬|床|質|不動産|電気|水道|料理|菓子|問|植木)屋|' +
    '主任|主査|主幹|主事|教授|補佐|担当|代表|大臣|秘書|監督|店主|家族|両親|夫妻|夫婦|親子|子供|息子|旦那|企業|工業|商業|産業|興業|建設|商事|銀行|組合|支所)$');
  const LEFT_NOTE = /参照|確認|記入|記載|以下|未定|不在|不明|予定|調整|担当|募集|当番|全員|事務|受付|窓口|一覧|必要|省略/;
  const LEFT_KANA = /(?:みな|たく|おく|おば|おじ|とう|かあ|にい|ねえ|じい|ばあ|むすこ|むすめ)$/;
  const LEFT_HONOR_RE = new RegExp(`([${K}]{1,8}(?:[ \\u3000]+[${K}${KANA}]{1,5})?)[ \\u3000]*(?:さん|さま|くん|ちゃん|様(?![子式々相態変])|氏(?![名族神子])|殿(?![堂下様])|君(?![主臨]))`, 'g');
  const LEFT_LABEL_RE = new RegExp(`(?:担当者?|氏名|作成者|申請者|報告者|起案者|承認者|記入者|責任者|連絡者|名前)[ \\u3000\\t]*[：:][ \\u3000\\t]*([${K}]{2,8}(?:[ \\u3000]+[${K}${KANA}]{1,5})?|[${K}][ \\u3000]+[${K}${KANA}]{1,5})`, 'g');
  const notLeftName = v => LEFT_WORDS.has(v) || LEFT_TAIL.test(v) || isNotPerson(v) || NOT_NAME_WORD.test(v);
  // session で作った偽名と、名簿などで分かっている名前（別の確認で数える）は除く。返り値：文字列 -> 名前らしい文字の配列
  function makeLeftNameFinder(session, ignore) {
    const full = new Set(), sei = new Set(), known = new Set();
    for (const f of session.persons.values()) { if (f.mei) { full.add(f.sei + f.mei); known.add(f.mei); } if (f.sei) sei.add(f.sei); }
    for (const f of session.seiMap.values()) if (f.k) sei.add(f.k);
    for (const [k, p] of session.known) { known.add(k); if (p.sei) known.add(p.sei); }
    const isFake = v => {
      for (let n = 1; n <= v.length; n++) {
        const end = v.slice(-n), rest = v.slice(0, -n);
        if (full.has(end) || (sei.has(end) && (n > 1 || !rest || notLeftName(rest)))) return true;
      }
      return false;
    };
    // 返り値：名前らしい文字。'' は偽名・分かっている名前・普通の言葉、null は判断できないもの
    const judge = (raw, before) => {
      const parts = raw.split(/[ \u3000]+/);
      if (parts.length > 1 && notLeftName(parts[0])) parts.shift(); // 「総務課 東雲さん」
      const last = parts[parts.length - 1], key = parts.join('');
      if (/^[おご]$/.test(before) && key.length <= 2) return null; // 「お客様」「ご主人様」
      if (LEFT_KANA.test(last)) return null;
      if (notLeftName(last) || notLeftName(key)) return '';
      if (parts.length === 1 && !KANJI_START_RE.test(last)) return null;
      if (known.has(key) || (ignore && ignore.has(key)) || isFake(key)) return '';
      return parts.join(' ');
    };
    return text => {
      const out = [], seen = [], done = [];
      const put = (m, at, name) => { if (name && !seen.some(([a, b]) => at < b && at + m.length > a)) { seen.push([at, at + m.length]); out.push(name); } };
      for (const m of text.matchAll(LEFT_HONOR_RE)) {
        const name = judge(m[1], text[m.index - 1] || ''), end = m.index + m[0].length;
        put(m[1], m.index, name);
        // 「担当：（偽名）様」を、見出しの後ろの名前「（偽名）様」として数え直さない。「君江」のように名前が続く「君」は敬称とみなさない
        if (name === '' && !(m[0].endsWith('君') && KANJI_START_RE.test(text.slice(end, end + 1)))) done.push([m.index, end]);
      }
      for (const m of text.matchAll(LEFT_LABEL_RE)) {
        const end = m.index + m[0].length, at = end - m[1].length;
        if (m[1].endsWith('人物') && /^\d{4}/.test(text.slice(end))) continue; // 名前の代わりに付けた記号「人物0001」
        if (!LEFT_NOTE.test(m[1]) && !done.some(([a, b]) => at < b && end > a)) put(m[1], at, judge(m[1], ''));
      }
      return out;
    };
  }
  function groupCandidates(cands) {
    const map = new Map();
    const rank = { known: 0, clue: 1, dict: 2, manual: 3 };
    for (const c of cands) {
      let g = map.get(c.key);
      if (!g) { g = { key: c.key, sei: c.sei, mei: c.mei, kind: c.kind, count: 0, forms: new Set() }; map.set(c.key, g); }
      g.count++; g.forms.add(c.text);
      if (rank[c.kind] < rank[g.kind]) g.kind = c.kind;
    }
    return [...map.values()].sort((a, b) => rank[a.kind] - rank[b.kind] || b.count - a.count);
  }

  // ---------- ZIP（xlsx/docx の入れ物） ----------
  async function streamToU8(stream) { return new Uint8Array(await new Response(stream).arrayBuffer()); }
  async function inflateRaw(u8) { return streamToU8(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))); }
  async function deflateRaw(u8) { return streamToU8(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw'))); }
  async function unzip(buf) {
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Officeファイル（zip形式）として読めませんでした');
    let expanded=0;const seenNames=new Set();
    const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
    const td = new TextDecoder();
    const entries = [];
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('zipの目次が壊れています');
      const size = dv.getUint32(p + 24,true), method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
      const lho = dv.getUint32(p + 42, true);
      const name = td.decode(u8.subarray(p + 46, p + 46 + nlen));
      p += 46 + nlen + xlen + clen;
      if (seenNames.has(name)) throw Error('同じ名前の部品が複数あります。');
      seenNames.add(name);
      expanded+=size;
      if (expanded>128*1024*1024) throw Error('展開後の合計が128MBを超えます。ファイルを分割してください。');
      const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
      const comp = u8.subarray(start, start + csize);
      let data;
      if (method === 0) data = comp.slice();
      else if (method === 8) data = await inflateRaw(comp);
      else throw new Error('対応していない圧縮形式です: ' + name);
      if(size!==data.length) throw Error("部品サイズが一致しません。");
      entries.push({ name, data });
    }
    return entries;
  }
  const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  async function zip(entries) {
    const te = new TextEncoder();
    const chunks = [], central = []; let off = 0;
    const d = new Date();
    const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const e of entries) {
      const name = te.encode(e.name), data = e.data, crc = crc32(data);
      let comp = data, method = 0;
      if (typeof CompressionStream !== 'undefined' && data.length > 128) {
        try { const c = await deflateRaw(data); if (c.length < data.length) { comp = c; method = 8; } } catch (_) { /* 無圧縮で保存 */ }
      }
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, method, true);
      lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true);
      lh.setUint32(18, comp.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, method, true);
      ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true);
      ch.setUint32(20, comp.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
      ch.setUint32(42, off, true);
      chunks.push(new Uint8Array(lh.buffer), name, comp);
      central.push(new Uint8Array(ch.buffer), name);
      off += 30 + name.length + comp.length;
    }
    const cdSize = central.reduce((s, c) => s + c.length, 0);
    const eo = new DataView(new ArrayBuffer(22));
    eo.setUint32(0, 0x06054b50, true); eo.setUint16(8, entries.length, true); eo.setUint16(10, entries.length, true);
    eo.setUint32(12, cdSize, true); eo.setUint32(16, off, true);
    const all = [...chunks, ...central, new Uint8Array(eo.buffer)];
    const out = new Uint8Array(all.reduce((s, c) => s + c.length, 0));
    let q = 0; for (const c of all) { out.set(c, q); q += c.length; }
    return out;
  }

  // ---------- XML 小道具 ----------
  const td = new TextDecoder(), te = new TextEncoder();
  const dec = u8 => td.decode(u8);
  const enc = s => te.encode(s);
  function unesc(s) {
    return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (m, e) =>
      e === 'amp' ? '&' : e === 'lt' ? '<' : e === 'gt' ? '>' : e === 'quot' ? '"' : e === 'apos' ? "'" :
        e[1] === 'x' ? String.fromCodePoint(parseInt(e.slice(2), 16)) : String.fromCodePoint(parseInt(e.slice(1), 10)));
  }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escAttr = s => esc(s).replace(/"/g, '&quot;');
  function attrs(s) { const o = {}; s.replace(/([\w:]+)="([^"]*)"/g, (m, k, v) => { o[k] = v; return m; }); return o; }
  function colToNum(c) { let n = 0; for (const ch of c) n = n * 26 + ch.charCodeAt(0) - 64; return n; }
  function numToCol(n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
  function textOfT(inner) {
    inner = inner.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
    let s = ''; inner.replace(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g, (m, t) => { s += unesc(t); return m; });
    // Excel は改行の CR などを「_x000D_」の形で書く
    return s.replace(/_x([0-9A-Fa-f]{4})_/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
  }
  function cleanDocProps(map) {
    for (const path of ['docProps/core.xml', 'docProps/app.xml']) {
      if (!map.has(path)) continue;
      let x = dec(map.get(path));
      x = x.replace(/<(dc:creator|cp:lastModifiedBy|Company|Manager)(\s[^>]*)?>[\s\S]*?<\/\1>/g, '<$1$2></$1>');
      map.set(path, enc(x));
    }
  }
  function entriesToMap(entries) { return new Map(entries.map(e => [e.name, e.data])); }
  function mapToEntries(entries, map) { return entries.map(e => ({ name: e.name, data: map.get(e.name) })); }
  function relsTarget(baseDir, target) {
    if (target.startsWith('/')) return target.slice(1);
    const parts = (baseDir + target).split('/'); const out = [];
    for (const p of parts) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); }
    return out.join('/');
  }

  // ---------- Excel ----------
  function parseShared(xml) {
    const list = [];
    if (!xml) return list;
    xml.replace(/<si>([\s\S]*?)<\/si>|<si\/>/g, (m, inner) => {
      const o = { text: inner ? textOfT(inner) : '' };
      if (inner && /<rPh\b/.test(inner)) { const ph = []; inner.replace(/<rPh\b[^>]*>([\s\S]*?)<\/rPh>/g, (x, r) => { ph.push(textOfT(r)); return x; }); o.phon = ph.join('\n'); }
      list.push(o); return m;
    });
    return list;
  }
  function parseSheet(xml) {
    const rows = [];
    const re = /<row\b([^>]*?)(\/>|>([\s\S]*?)<\/row>)/g;
    let m, lastR = 0;
    while ((m = re.exec(xml))) {
      const a = attrs(m[1]);
      const r = a.r ? +a.r : lastR + 1; lastR = r;
      const row = { r, start: m.index, end: m.index + m[0].length, open: m[1], cells: [], dirty: false };
      const inner = m[3] || '';
      const cre = /<c\b([^>]*?)(\/>|>([\s\S]*?)<\/c>)/g; let c, lastC = 0;
      while ((c = cre.exec(inner))) {
        const ca = attrs(c[1]);
        const col = ca.r ? colToNum(ca.r.replace(/\d+/g, '')) : lastC + 1; lastC = col;
        row.cells.push({ col, ref: numToCol(col) + r, attrStr: c[1], t: ca.t || '', s: ca.s, inner: c[3] || '', raw: c[0], newRaw: null });
      }
      rows.push(row);
    }
    return rows;
  }
  // 結合セル（<mergeCell ref="B2:C2"/>）
  function parseMerges(xml) {
    const out = [];
    String(xml || '').replace(/<mergeCell\b[^>]*\bref="([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?"/g, (m, a, b, c, d) => {
      const c1 = colToNum(a), r1 = +b, c2 = c ? colToNum(c) : c1, r2 = d ? +d : r1;
      out.push({ c1: Math.min(c1, c2), r1: Math.min(r1, r2), c2: Math.max(c1, c2), r2: Math.max(r1, r2) });
      return m;
    });
    return out;
  }
  function cellText(cell, shared) {
    if (!cell) return '';
    const inner = cell.inner;
    if (cell.t === 's') { const m = /<v>([^<]*)<\/v>/.exec(inner); return m ? ((shared[+m[1]] || {}).text || '') : ''; }
    if (cell.t === 'inlineStr') return textOfT(inner);
    const m = /<v>([^<]*)<\/v>/.exec(inner);
    return m ? unesc(m[1]) : '';
  }
  async function loadXlsx(entries) {
    const map = entriesToMap(entries);
    const wb = map.get('xl/workbook.xml');
    if (!wb) throw new Error('Excel（xlsx）として読めませんでした');
    const wbXml = dec(wb);
    const rels = {}; const relXml = map.has('xl/_rels/workbook.xml.rels') ? dec(map.get('xl/_rels/workbook.xml.rels')) : '';
    let sharedPath = 'xl/sharedStrings.xml';
    relXml.replace(/<Relationship\b([^>]*)\/?>/g, (m, a) => { const o = attrs(a); rels[o.Id] = relsTarget('xl/', o.Target); if (/sharedStrings$/.test(o.Type || '')) sharedPath = relsTarget('xl/', o.Target); return m; });
    const shared = parseShared(map.has(sharedPath) ? dec(map.get(sharedPath)) : '');
    const sheets = [];
    wbXml.replace(/<sheet\b([^>]*)\/?>/g, (m, a) => {
      const o = attrs(a); const path = rels[o['r:id']];
      if (path && map.has(path)) sheets.push({ name: unesc(o.name || ''), path });
      return m;
    });
    for (const sh of sheets) { const x = dec(map.get(sh.path)); sh.rows = parseSheet(x); sh.merges = parseMerges(x); analyzeSheet(sh, shared); }
    const warnings = [];
    if (entries.some(e => /pivotCache/i.test(e.name))) warnings.push('ピボットテーブルのキャッシュがあります。中に元の名前が残る場合があります。');
    if (entries.some(e => /charts\/chart/i.test(e.name))) warnings.push('グラフがあります。グラフ内の文字の控えに元の名前が残る場合があります。');
    if (entries.some(e => /externalLink/i.test(e.name))) warnings.push('他ファイルへのリンクがあります。リンク先の値の控えに元の名前が残る場合があります。');
    const date1904 = /<workbookPr\b[^>]*date1904="(1|true)"/.test(wbXml);
    const dateStyles = dateStyleSet(map.has('xl/styles.xml') ? dec(map.get('xl/styles.xml')) : '');
    return { type: 'xlsx', sharedPath, shared, sheets, warnings, date1904, dateStyles };
  }
  // 日付の表示形式になっているセルのスタイル番号（プレビューで日付として見せるため）
  function dateStyleSet(stylesXml) {
    const set = new Set();
    if (!stylesXml) return set;
    const custom = {};
    stylesXml.replace(/<numFmt\b([^>]*)\/?>/g, (m, a) => { const o = attrs(a); custom[o.numFmtId] = unesc(o.formatCode || ''); return m; });
    const isDateFmt = id => {
      id = +id;
      if ((id >= 14 && id <= 17) || id === 22 || (id >= 27 && id <= 36) || (id >= 50 && id <= 58)) return true;
      const code = custom[id];
      if (!code) return false;
      const bare = code.replace(/"[^"]*"|\\.|\[[^\]]*\]/g, '');
      return /[yegd]/i.test(bare) || /m{1,4}/i.test(bare) && !/[0#?]/.test(bare);
    };
    const xfsM = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(stylesXml);
    const xfs = xfsM ? xfsM[1].match(/<xf\b[^>]*\/>|<xf\b[^>]*>[\s\S]*?<\/xf>/g) || [] : [];
    xfs.forEach((xf, i) => { const m = /\bnumFmtId="(\d+)"/.exec(xf); if (m && isDateFmt(m[1])) set.add(String(i)); });
    return set;
  }

  // ---------- 見出しのキーワード（利用者が追加・変更できる） ----------
  // 書き方：ふつうは「含む」。=で始めると完全一致、^で始めると前方一致、$で終わると後方一致。
  // 英字だけのキーワードは大文字小文字を区別せず、単語として一致したときだけ当てはまる。
  const RULE_KEYS = ['name', 'sei', 'mei', 'kana', 'notName', 'gender', 'phone', 'email', 'postal', 'address', 'birth', 'id', 'mynumber', 'bank', 'card', 'secret', 'org', 'position', 'date'];
  const DEFAULT_RULES = {
    name: ['氏名', '名前', '職員名', '社員名', '担当者', '担当', '作成者', '申請者', '承認者', '起案者', '報告者', '責任者', '入力者', '記入者', '代表者', '利用者', '対象者', '受付者', '確認者', '決裁者', '依頼者', '相談者', '講師', '参加者', '受講者', '患者名', '児童名', '生徒名', '保護者', 'name', 'full name', 'staff name', 'employee name', 'author', 'applicant', 'participant', 'contact person'],
    sei: ['=姓', '=氏', '=苗字', '=名字', '^姓(', '^姓 ', 'last name', 'family name', 'surname', 'lastname'],
    mei: ['=名', '^名(', 'first name', 'given name', 'firstname'],
    kana: ['フリガナ', 'ふりがな', 'カナ', 'かな', 'ヨミ', 'よみ', '読み', '^セイ', '^メイ', 'kana', 'furigana', 'reading'],
    notName: ['所属', '課名', '部署', '会社', '施設', '業者', '事業者名', '団体', '件名', 'ファイル', '品名', '名称', 'システム', '事業名', '店名', '学校名', '市町村', '地区', '機関', '商品', '課$', '班$', '係$', '番号', 'コード', 'ID', '日', '時', '数', '額', 'company', 'file', 'product', 'department', 'organization', 'project', 'school', 'city', 'facility', 'vendor', 'item', 'system', 'title'],
    gender: ['性別', 'gender', 'sex'],
    phone: ['電話', 'TEL', '携帯', 'FAX', 'ファクス', 'ファックス', 'phone', 'telephone', 'mobile', 'cell', 'fax'],
    email: ['メール', 'メアド', 'e-mail', 'email', 'mail'],
    postal: ['郵便番号', '〒', 'zip', 'zipcode', 'postal', 'postcode'],
    address: ['住所', '現住所', '居所', 'address', 'street'],
    birth: ['生年月日', '誕生日', '生年', 'birth', 'birthday', 'birthdate', 'date of birth', 'dob'],
    id: ['職員番号', '社員番号', '会員番号', '利用者番号', '受給者番号', '被保険者番号', '学籍番号', '生徒番号', '児童番号', '患者番号', '顧客番号', '受験番号', '証番号', '個人ID', '職員ID', '社員ID', 'ユーザーID', 'ユーザID', 'ログインID', 'アカウント', 'employee id', 'staff id', 'student id', 'user id', 'userid', 'member id', 'customer id', 'patient id', 'login', 'username', 'user name', 'account'],
    mynumber: ['マイナンバー', '個人番号', 'my number', 'mynumber'],
    bank: ['口座', '銀行', '支店名', '金融機関', 'bank', 'account number', 'account no', 'iban'],
    card: ['クレジットカード', 'カード番号', 'credit card', 'card number', 'card no'],
    org: ['所属', '部署', '部局', '課名', '担当課', '部名', '部・課', '課・係', '課・班', '=部', '=課', '=係', '=班', '事業所', '勤務先', 'department', 'dept', 'division', 'section', 'organization', 'affiliation'],
    position: ['役職', '職名', '職位', '職種', '職階', '等級', 'position', 'job title', 'role', 'rank'],
    date: ['日付', '年月日', '日時', '月日', '日$', 'date', 'day'],
    secret: ['パスワード', '暗証番号', 'PW', 'password', 'passwd', 'pwd', 'passcode', 'PIN', 'APIキー', 'API key', 'apikey', 'token', 'トークン', 'シークレット', 'secret', '秘密鍵', 'private key', 'アクセスキー', 'access key'],
  };
  const RULE_LABEL = {
    name: '氏名の列', sei: '姓だけの列', mei: '名だけの列', kana: 'フリガナの列', notName: '名前の列から外す見出し',
    gender: '性別', phone: '電話・FAX', email: 'メールアドレス', postal: '郵便番号', address: '住所', birth: '生年月日',
    id: '社員番号・IDなど', mynumber: 'マイナンバー', bank: '口座', card: 'クレジットカード番号', secret: 'パスワード・APIキーなど',
    org: '所属・部署', position: '役職・職名', date: '日付',
  };
  let rules = cloneRules(DEFAULT_RULES);
  function cloneRules(r) { const o = {}; for (const k of RULE_KEYS) o[k] = (r && Array.isArray(r[k]) ? r[k] : DEFAULT_RULES[k]).map(String); return o; }
  // 読み込んだJSONなどを確かめて使える形にする（知らない項目は無視）
  function sanitizeRules(r) {
    if (!r || typeof r !== 'object') throw new Error('設定の形式が正しくありません');
    const src = r.rules && typeof r.rules === 'object' ? r.rules : r;
    const o = {};
    for (const k of RULE_KEYS) {
      const v = src[k];
      if (v == null) { o[k] = DEFAULT_RULES[k].slice(); continue; }
      if (!Array.isArray(v)) throw new Error(`「${RULE_LABEL[k]}」の形式が正しくありません`);
      o[k] = [...new Set(v.filter(x => typeof x === 'string').map(x => x.trim()).filter(x => x && x.length <= 50))].slice(0, 300);
    }
    return o;
  }
  function setRules(r) { rules = r ? sanitizeRules(r) : cloneRules(DEFAULT_RULES); return getRules(); }
  function getRules() { return cloneRules(rules); }
  function normHeader(s) {
    return String(s || '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
      .replace(/ (?=[^\x00-\x7f])|(?<=[^\x00-\x7f]) /g, '');
  }
  function kwTest(h, kw) {
    kw = String(kw || '').trim(); if (!kw) return false;
    let mode = 'in';
    if (kw[0] === '=') { mode = 'eq'; kw = kw.slice(1); } else if (kw[0] === '^') { mode = 'start'; kw = kw.slice(1); }
    if (kw.length > 1 && kw.endsWith('$')) { mode = mode === 'start' || mode === 'eq' ? 'eq' : 'end'; kw = kw.slice(0, -1); }
    const H = normHeader(h), Kw = normHeader(kw);
    if (!Kw || !H) return false;
    if (mode === 'eq') return H === Kw;
    if (mode === 'start') return H.startsWith(Kw);
    if (mode === 'end') return H.endsWith(Kw);
    if (/^[\x20-\x7e]+$/.test(Kw)) return new RegExp('(^|[^a-z0-9])' + escRe(Kw) + '($|[^a-z0-9])').test(H);
    return H.includes(Kw);
  }
  const hasKw = (h, k) => rules[k].some(kw => kwTest(h, kw));

  function headerRole(h) {
    h = (h || '').trim();
    if (!h) return null;
    if (hasKw(h, 'gender')) return 'gender';
    if (hasKw(h, 'secret')) return 'secret';
    if (hasKw(h, 'card')) return 'card';
    if (hasKw(h, 'mynumber')) return 'mynumber';
    if (hasKw(h, 'bank')) return 'bank';
    if (hasKw(h, 'kana')) {
      const n = normHeader(h);
      if (/セイ|姓|苗字|名字|last|family|surname/.test(n)) return 'kanaSei';
      if ((/メイ|\(名\)|名$|first|given/.test(n)) && !/氏名|名前/.test(n)) return 'kanaMei';
      return 'kanaFull';
    }
    if (hasKw(h, 'sei')) return 'sei';
    if (hasKw(h, 'mei')) return 'mei';
    if (hasKw(h, 'email')) return 'email';
    if (hasKw(h, 'phone')) return 'phone';
    if (hasKw(h, 'postal')) return 'postal';
    if (hasKw(h, 'address')) return 'address';
    if (hasKw(h, 'birth')) return 'birth';
    if (hasKw(h, 'id')) return 'id';
    // 「氏名（4月1日現在）」「氏名（五十音順）」のような日付や並び順のかっこ書きは、名前以外の見出しの判定に使わない
    const bare = h.replace(/[（(][^（()）]*(?:[0-9０-９]|現在|時点|順)[^（()）]*[)）]/g, '').trim();
    if (hasKw(bare, 'name') && !hasKw(bare, 'notName')) return 'full';
    if (hasKw(h, 'org')) return 'org';
    if (hasKw(h, 'position')) return 'position';
    if (hasKw(h, 'date')) return 'date';
    return null;
  }

  // ---------- 値の形で見分ける ----------
  const nk = v => String(v == null ? '' : v).normalize('NFKC').trim();
  const digitsOf = v => nk(v).replace(/\D/g, '');
  function isEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nk(v)); }
  function phoneDigits(v) {
    const s = nk(v);
    if (!/^(\+81[- ]?\(?0?\)?|0)\d{1,4}[-()\s]{0,2}\d{1,4}[-()\s]{0,2}\d{3,4}$/.test(s)) return '';
    const d = s.replace(/^\+81[- ]?\(?0?\)?/, '0').replace(/\D/g, '');
    return d.length === 10 || d.length === 11 ? d : '';
  }
  const isPhone = v => !!phoneDigits(v);
  function isPostal(v) { return /^〒?\s*\d{3}-\d{4}$/.test(nk(v)); }
  const PREF_RE = /^(北海道|東京都|京都府|大阪府|[^\s\d]{2,3}県)/;
  function isAddress(v) {
    const s = nk(v);
    if (s.length < 5) return false;
    if (!PREF_RE.test(s) && !/^[^\s\d]{1,5}[市区郡]/.test(s)) return false;
    return /\d|丁目|番地|[一二三四五六七八九十]+番/.test(s);
  }
  function luhnOk(d) {
    let sum = 0;
    for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; }
    return sum % 10 === 0;
  }
  function isCard(v) { const s = nk(v); if (!/^[\d -]+$/.test(s)) return false; const d = s.replace(/\D/g, ''); return d.length >= 13 && d.length <= 19 && !/^(\d)\1+$/.test(d) && luhnOk(d); }
  function myNumberOk(d) {
    if (!/^\d{12}$/.test(d) || /^(\d)\1{11}$/.test(d)) return false;
    let s = 0;
    for (let n = 1; n <= 11; n++) s += (+d[11 - n]) * (n <= 6 ? n + 1 : n - 5);
    const r = s % 11;
    return (r <= 1 ? 0 : 11 - r) === +d[11];
  }
  function isMyNumber(v) { const s = nk(v); return /^\d{4}[ -]?\d{4}[ -]?\d{4}$/.test(s) && myNumberOk(s.replace(/\D/g, '')); }
  const TOKEN_RE = /\b(?:sk-(?:ant-)?[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|xox[abprs]-[A-Za-z0-9-]{10,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})/;
  function looksSecret(s) { return /^[A-Za-z0-9_\-+/=.]{24,}$/.test(s) && /[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s); }
  function isSecretValue(v) {
    const s = String(v || '').trim();
    return /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(s) || new RegExp('^' + TOKEN_RE.source.replace('\\b', '') + '$').test(s) || looksSecret(s);
  }

  // ---------- 文章の中の個人情報（電話・メール・カード番号など） ----------
  // kinds：種類ごとの扱い（{ phone: 'dummy', address: 'city', ... }）。'keep' または未指定は変えない
  const TEXT_KINDS = ['name', 'phone', 'email', 'postal', 'address', 'birth', 'id', 'mynumber', 'card', 'bank', 'secret'];
  const TEXT_ACTIONS = {
    name: ['fake', 'code', 'keep'], phone: ['dummy', 'clear', 'keep'], email: ['dummy', 'clear', 'keep'], postal: ['clear', 'keep'],
    address: ['city', 'clear', 'keep'], birth: ['age', 'clear', 'keep'], id: ['dummy', 'clear', 'keep'],
    mynumber: ['clear', 'keep'], card: ['clear', 'keep'], bank: ['clear', 'keep'], secret: ['clear', 'keep'],
  };
  const TEXT_KIND_LABEL = {
    name: '名前', phone: '電話・FAX', email: 'メール', postal: '郵便番号', address: '住所', birth: '生年月日（「生年月日：」の後）',
    id: '社員番号など（「〇〇番号：」の後）', mynumber: 'マイナンバー', card: 'カード番号', bank: '口座番号（「口座番号：」の後）', secret: 'パスワード・APIキー・秘密鍵',
  };
  // 以前の段階指定（1〜3）を種類ごとの扱いに直す
  function kindsForLevel(level) {
    const k = {};
    if (level >= 1) k.secret = 'clear';
    if (level >= 2) Object.assign(k, { card: 'clear', mynumber: 'clear', bank: 'clear' });
    if (level >= 3) Object.assign(k, { email: 'dummy', phone: 'dummy' });
    return k;
  }
  function sanitizeKinds(k) {
    const o = {};
    for (const kind of TEXT_KINDS) { const a = k && k[kind]; o[kind] = TEXT_ACTIONS[kind].includes(a) ? a : 'keep'; }
    return o;
  }
  const D = '[0-9０-９]', ND = '(?<![0-9０-９])', NDA = '(?![0-9０-９])', SEP = '[-‐－―ー−()（） 　]';
  const KJ = '[\\u4E00-\\u9FFF\\u30A0-\\u30FF々ヶ]';
  const DEL = '（削除）';
  // 住所の後ろの建物名・部屋番号（「夢ビル501号室」「ハイツ青空203」「 501号室」）。消し残すより消しすぎる側に倒す
  const BLDG_WORD = '(?:ビル|マンション|ハイツ|アパート|コーポ|レジデンス|メゾン|パレス|ヒルズ|タワー|ハウス|荘|棟|館|寮)';
  const BLDG_CH = '[^\\s、。,，「」『』()（）]';
  const BLDG = `(?:[ 　]?(?:${BLDG_CH}{0,20}?${BLDG_WORD}(?:[^\\s\\d０-９、。,，「」『』()（）]{0,10}${D}{1,5}(?:号室|号)?)?|${D}{1,5}(?:号室|階|[FＦ])))?`;
  const SCRUB_PATTERNS = [
    // 「社員番号：12345」「生年月日：1985年4月2日」のように見出しの後ろに書かれた値（見出しの判定キーワードを使う）
    { kind: 'label', re: /([^\s:：=＝、。,，「」『』()（）]{1,14})\s*[:：=＝]\s*([^\s、。,，」』)）]{1,40})/g, group: 2 },
    { kind: 'secret', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, rep: () => '（秘密鍵を削除）' },
    { kind: 'secret', re: /((?:password|passwd|pwd|pass ?code|パスワード|暗証番号|api[_ -]?key|apiキー|secret|token|トークン|アクセスキー|PW|PIN)\s*[:：=＝]\s*)([^\r\n、。,，\t]+?)(?=[ \u3000]+[^\s:：=＝]{1,16}[:：=＝]|[\r\n、。,，\t]|$)/gi, group: 2 },
    { kind: 'secret', re: new RegExp(TOKEN_RE.source, 'g') },
    { kind: 'secret', re: /(?<![A-Za-z0-9_\-+/=.])[A-Za-z0-9_\-+/=.]{24,}(?![A-Za-z0-9_\-+/=.])/g, test: looksSecret },
    { kind: 'email', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g },
    { kind: 'card', re: new RegExp(`${ND}(?:${D}[ -－]?){12,18}${D}${NDA}`, 'g'), test: m => { const d = digitsOf(m); return d.length >= 13 && d.length <= 19 && luhnOk(d) && !/^(\d)\1+$/.test(d); } },
    { kind: 'mynumber', re: new RegExp(`${ND}${D}{4}[ -－]?${D}{4}[ -－]?${D}{4}${NDA}`, 'g'), test: m => myNumberOk(digitsOf(m)) },
    { kind: 'address', re: new RegExp(`(?:〒?\\s?${D}{3}[-－‐−]${D}{4}\\s?)?(?:(?:北海道|東京都|京都府|大阪府|${KJ}{2,3}県)\\s?)?${KJ}{1,6}?[市区町村郡][^\\s、。,，「」『』()（）]{0,25}?(?:${D}+|[一二三四五六七八九十]+)(?:丁目|番地?|号|[-－‐−ーの]?${D}+)*${BLDG}`, 'g'), test: m => isAddress(m.replace(/^〒?\s?[0-9０-９]{3}[-－‐−][0-9０-９]{4}\s?/, '')) },
    { kind: 'postal', re: new RegExp(`(?:〒\\s?)?${ND}${D}{3}[-－‐−]${D}{4}${NDA}`, 'g') },
    { kind: 'phone', re: new RegExp(`${ND}(?:[+＋][8８][1１][ -]?|[0０])${D}{1,4}${SEP}{0,2}${D}{1,4}${SEP}{0,2}${D}{3,4}${NDA}`, 'g'), test: m => { const d = nk(m).replace(/^\+81[- ]?/, '0').replace(/\D/g, ''); return d.length === 10 || d.length === 11; } },
  ];
  // 見出しの後ろの値をどう扱うか（ほかの種類は下の個別パターンに任せる）
  function labelKind(label, value) {
    const r = headerRole(label);
    if (r === 'id') return /[0-9０-９]/.test(value) ? 'id' : null;
    if (r === 'birth') return parseDateValue(value) ? 'birth' : null;
    if (r === 'bank') return digitsOf(value).length >= 5 ? 'bank' : null;
    if (r === 'secret') return 'secret';
    if (r === 'mynumber') return digitsOf(value).length === 12 ? 'mynumber' : null;
    return null;
  }
  function scrubRep(kind, action, real, session, opts) {
    if (action === 'clear') return /PRIVATE KEY/.test(real) ? '（秘密鍵を削除）' : DEL;
    if (kind === 'email') return session.dummyEmail(real);
    if (kind === 'phone') return session.dummyPhone(real);
    if (kind === 'id') return session.dummyId(real);
    if (kind === 'address') return cityOf(real) || DEL;
    if (kind === 'birth') return ageBand(real, false, false, opts && opts.today) || DEL;
    return DEL;
  }
  function scrubReps(S, session, kinds, opts) {
    const out = [];
    if (typeof kinds === 'number') kinds = kindsForLevel(kinds);
    if (!kinds) return out;
    for (const p of SCRUB_PATTERNS) {
      if (p.kind !== 'label' && (!kinds[p.kind] || kinds[p.kind] === 'keep')) continue;
      p.re.lastIndex = 0; let m;
      while ((m = p.re.exec(S))) {
        if (!m[0]) { p.re.lastIndex++; continue; }
        const real = p.group ? m[p.group] : m[0];
        let kind = p.kind;
        if (kind === 'label') { kind = labelKind(m[1], real); if (!kind || !kinds[kind] || kinds[kind] === 'keep') continue; }
        if (p.test && !p.test(real)) continue;
        const action = kinds[kind];
        const st = p.group ? m.index + m[0].length - real.length : m.index;
        if (!(action === 'dummy' && (kind === 'email' || kind === 'phone' || kind === 'id'))) session.noteRemoved(real, kind);
        out.push({ from: st, to: st + real.length, real, rep: scrubRep(kind, action, real, session, opts), kind });
      }
    }
    return out;
  }
  function mergeReps(list) {
    list.sort((a, b) => a.from - b.from || (b.to - b.from) - (a.to - a.from));
    const out = []; let end = -1;
    for (const r of list) { if (r.from < end) continue; out.push(r); end = r.to; }
    return out;
  }
  function scrubText(S, session, kinds, opts) { return applyReps(S, mergeReps(scrubReps(S, session, kinds == null ? 3 : kinds, opts))); }

  // ---------- ダミー値など ----------
  const FW0 = '０'.charCodeAt(0);
  function randDigit(rng, min) { return String((min || 0) + Math.floor(rng() * (10 - (min || 0)))); }
  // v の中の数字を d の数字で順に置き換える（全角・半角はそのまま）
  function renderDigits(v, d, skip) {
    let k = 0, o = '';
    for (let i = 0; i < v.length; i++) {
      const c = v[i];
      if (i < skip) { o += c; continue; }
      if (/[0-9]/.test(c) && k < d.length) o += d[k++];
      else if (/[０-９]/.test(c) && k < d.length) o += String.fromCharCode(FW0 + +d[k++]);
      else o += c;
    }
    return o;
  }
  // 住所を市区町村までにする（読めなければ空）
  function cityOf(v) {
    const s = nk(v).replace(/^〒?\s*\d{3}-?\d{4}\s*/, '');
    const m = /^((?:北海道|東京都|京都府|大阪府|[^\s\d]{2,3}県)?\s*(?:[^\s\d]{1,5}?郡\s*)?[^\s\d]{1,6}?(?:市(?:[^\s\d]{1,4}?区)?|区|町|村))/.exec(s);
    return m ? m[1].replace(/\s+/g, '') : '';
  }
  const ERA = { '明治': 1868, '大正': 1912, '昭和': 1926, '平成': 1989, '令和': 2019, M: 1868, T: 1912, S: 1926, H: 1989, R: 2019 };
  function parseDateValue(v, isNum, date1904) {
    const s = nk(v);
    if (isNum && !/^\d{8}$/.test(s) && /^\d+(\.\d+)?$/.test(s)) {
      const n = Math.floor(+s);
      if (n <= 0 || n > 80000) return null;
      const base = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
      const dt = new Date(base + n * 864e5);
      return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
    }
    let m = /^(\d{4})\s*[年/.-]\s*(\d{1,2})\s*[月/.-]\s*(\d{1,2})/.exec(s) || /^(\d{4})(\d{2})(\d{2})$/.exec(s);
    if (m) return { y: +m[1], m: +m[2], d: +m[3] };
    m = /^(明治|大正|昭和|平成|令和|[MTSHR])\s*(\d{1,2}|元)\s*[年/.-]\s*(\d{1,2})\s*[月/.-]\s*(\d{1,2})/i.exec(s);
    if (m) { const base = ERA[m[1].length === 1 ? m[1].toUpperCase() : m[1]]; return { y: base + (m[2] === '元' ? 1 : +m[2]) - 1, m: +m[3], d: +m[4] }; }
    return null;
  }
  // 生年月日を年代（30代など）にする。読めなければ空
  function ageBand(v, isNum, date1904, today) {
    const b = parseDateValue(v, isNum, date1904);
    if (!b || b.m < 1 || b.m > 12 || b.d < 1 || b.d > 31) return '';
    const t = today || new Date();
    let age = t.getFullYear() - b.y;
    if (t.getMonth() + 1 < b.m || (t.getMonth() + 1 === b.m && t.getDate() < b.d)) age--;
    if (age < 0 || age > 130) return '';
    return age < 10 ? '10歳未満' : `${Math.floor(age / 10) * 10}代`;
  }

  // ---------- ローマ字の名前 ----------
  const ROMA = (() => {
    const m = new Map();
    'あa いi うu えe おo かka きki くku けke こko さsa しshi すsu せse そso たta ちchi つtsu てte とto なna にni ぬnu ねne のno はha ひhi ふfu へhe ほho まma みmi むmu めme もmo やya ゆyu よyo らra りri るru れre ろro わwa をo んn がga ぎgi ぐgu げge ごgo ざza じji ずzu ぜze ぞzo だda ぢji づzu でde どdo ばba びbi ぶbu べbe ぼbo ぱpa ぴpi ぷpu ぺpe ぽpo ゔvu ぁa ぃi ぅu ぇe ぉo'
      .split(' ').forEach(x => m.set(x[0], x.slice(1)));
    return m;
  })();
  function toRomaji(hira) {
    const s = kataToHira(hira || ''); let o = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i], n = s[i + 1];
      if (c === 'っ') { const r = ROMA.get(n) || ''; o += r.startsWith('ch') ? 't' : (r[0] || ''); continue; }
      if (c === 'ー') continue;
      let r = ROMA.get(c); if (r == null) { o += c; continue; }
      if (n && 'ゃゅょ'.includes(n) && r.endsWith('i')) {
        const v = { 'ゃ': 'a', 'ゅ': 'u', 'ょ': 'o' }[n]; const base = r.slice(0, -1);
        r = /(sh|ch|j)$/.test(base) ? base + v : base + 'y' + v; i++;
      }
      o += r;
    }
    return o;
  }
  const LATIN_NAME_RE = /^([A-Za-z][A-Za-z'.-]*)(\s*,\s*|[ \u3000]+)([A-Za-z][A-Za-z'.-]*)$/;
  function caseLike(src, r) {
    if (src === src.toUpperCase() && /[A-Z]/.test(src)) return r.toUpperCase();
    if (src === src.toLowerCase()) return r.toLowerCase();
    return r.charAt(0).toUpperCase() + r.slice(1).toLowerCase();
  }
  // 「Taro Yamada」「YAMADA Taro」「Yamada, Taro」をローマ字の偽名にする
  function latinFake(v, session, gender) {
    const t = String(v).trim(); const m = LATIN_NAME_RE.exec(t);
    if (!m) return null;
    const [, a, sep, b] = m;
    const familyFirst = /,/.test(sep) || (a === a.toUpperCase() && b !== b.toUpperCase());
    const fam = familyFirst ? a : b, giv = familyFirst ? b : a;
    const key = 'L:' + fam.toLowerCase() + ' ' + giv.toLowerCase();
    const f = session.fakeFor(key, '_', gender);
    f.label = t; session.noteRemoved(t, 'name'); if (t.length < 6) session.noteName(t, 'name', 'full');
    const F = caseLike(fam, toRomaji(f.seiR)), G = caseLike(giv, toRomaji(f.meiR));
    const lead = String(v).match(/^\s*/)[0], trail = String(v).match(/\s*$/)[0];
    return lead + (familyFirst ? F + sep + G : G + sep + F) + trail;
  }

  // ---------- まとめて変えるパターン ----------
  // map：列の中身 → 扱い。other：判定できなかった列の扱い。nameStyle：'code' なら名前を「人物0001」にする
  // 文章（備考欄・Word・貼り付け）の中の扱いは map から決める（textKindsFor）
  const NAME_ROLES = ['full', 'sei', 'mei', 'kanaFull', 'kanaSei', 'kanaMei'];
  const ALWAYS_CLEAR = { mynumber: 'clear', card: 'clear', bank: 'clear', secret: 'clear' };
  const NAMES_MAP = Object.assign(Object.fromEntries(NAME_ROLES.map(r => [r, 'fake'])), ALWAYS_CLEAR);
  const PRESETS = {
    names: { main: true, label: '名前だけ偽名にする', desc: '名前を架空の名前に変えます。パスワード・マイナンバー・カード番号は消します。ほかの列はそのままです。', map: NAMES_MAP },
    code: { main: true, label: '名前を記号にする（人物0001）', desc: '名前を「人物0001」のような記号にします。フリガナは消します。ほかは「名前だけ」と同じです。', nameStyle: 'code', map: Object.assign({}, NAMES_MAP, { kanaFull: 'clear', kanaSei: 'clear', kanaMei: 'clear' }) },
    all: { main: true, label: '個人情報をまとめて置き換える', desc: '名前に加えて、電話・メール・社員番号などをダミーに、住所・郵便番号・生年月日を空にします。', map: Object.assign({}, NAMES_MAP, { phone: 'dummy', email: 'dummy', id: 'dummy', postal: 'clear', address: 'clear', birth: 'clear' }) },
    ai: { main: true, label: 'AIで分析する用', desc: '個人を特定できる情報は置き換え、住所は市区町村まで、生年月日は年代（30代など）にして残します。所属・役職・日付はそのままです。', map: Object.assign({}, NAMES_MAP, { phone: 'dummy', email: 'dummy', id: 'dummy', postal: 'clear', address: 'city', birth: 'age' }) },
    publish: { label: '外部公開向け（いちばん強く）', desc: '個人の情報はすべて消すかダミーにし、所属・役職は行を入れ替え、日付は年月までにします。', map: Object.assign({}, NAMES_MAP, { phone: 'clear', email: 'clear', id: 'clear', postal: 'clear', address: 'clear', birth: 'clear', gender: 'clear', org: 'shuffle', position: 'shuffle', date: 'month' }) },
    test: { label: 'テストデータを作る', desc: '名前・連絡先・番号をダミーにし、そのほかの列は列ごとに行を入れ替えます。本物の行は残りません。', other: 'shuffle', map: Object.assign({}, NAMES_MAP, { phone: 'dummy', email: 'dummy', id: 'dummy', postal: 'shuffle', address: 'city', birth: 'shuffle', gender: 'shuffle', org: 'shuffle', position: 'shuffle', date: 'shuffle' }) },
    contact: { label: '連絡先だけ伏せる', desc: '名前は残し、電話・メール・住所・郵便番号を消します。パスワードなども消します。', map: Object.assign({}, ALWAYS_CLEAR, { phone: 'clear', email: 'clear', postal: 'clear', address: 'clear' }) },
    secrets: { label: '秘密情報だけ消す', desc: 'パスワード・APIキー・秘密鍵などだけを消します。名前や連絡先はそのままです。', map: { secret: 'clear' } },
  };
  const NAME_ACTIONS = ['keep', 'fake', 'shuffle', 'clear'];
  const ROLE_ACTIONS = {
    full: NAME_ACTIONS, sei: NAME_ACTIONS, mei: NAME_ACTIONS, kanaFull: NAME_ACTIONS, kanaSei: NAME_ACTIONS, kanaMei: NAME_ACTIONS,
    text: NAME_ACTIONS, none: NAME_ACTIONS, gender: ['keep', 'shuffle', 'clear'],
    phone: ['keep', 'dummy', 'shuffle', 'clear'], email: ['keep', 'dummy', 'shuffle', 'clear'], id: ['keep', 'dummy', 'shuffle', 'clear'],
    postal: ['keep', 'shuffle', 'clear'], address: ['keep', 'city', 'shuffle', 'clear'], birth: ['keep', 'age', 'shuffle', 'clear'],
    mynumber: ['keep', 'clear'], bank: ['keep', 'clear'], card: ['keep', 'clear'], secret: ['keep', 'clear'],
    org: ['keep', 'shuffle', 'clear'], position: ['keep', 'shuffle', 'clear'], date: ['keep', 'month', 'shuffle', 'clear'],
  };
  // 利用者が作ったパターンを確かめる
  function sanitizePreset(p) {
    if (!p || typeof p !== 'object' || typeof p.name !== 'string' || !p.name.trim()) throw new Error('パターンの形式が正しくありません');
    const map = {};
    for (const [role, act] of Object.entries(p.map || {})) if (ROLE_ACTIONS[role] && ROLE_ACTIONS[role].includes(act)) map[role] = act;
    const other = ['keep', 'shuffle', 'clear'].includes(p.other) ? p.other : 'keep';
    return { name: p.name.trim().slice(0, 40), label: p.name.trim().slice(0, 40), desc: '自分で作ったパターン', map, other, kinds: p.kinds ? sanitizeKinds(p.kinds) : undefined, nameStyle: p.nameStyle === 'code' ? 'code' : 'fake', otherCells: p.otherCells !== false, custom: true };
  }
  // パターンから文章の中の扱いを決める（行の入れ替えなど文章でできない扱いは「消す」にする）
  function textKindsFor(preset) {
    const p = typeof preset === 'string' ? (PRESETS[preset] || PRESETS.names) : preset;
    const map = p.map || {}, k = {};
    k.name = map.full === 'fake' ? (p.nameStyle === 'code' ? 'code' : 'fake') : 'keep';
    for (const kind of TEXT_KINDS) {
      if (kind === 'name') continue;
      const a = map[kind];
      k[kind] = !a || a === 'keep' ? 'keep' : TEXT_ACTIONS[kind].includes(a) ? a : 'clear';
    }
    return sanitizeKinds(Object.assign(k, p.kinds || {}));
  }
  function presetAction(preset, c) {
    const p = typeof preset === 'string' ? (PRESETS[preset] || PRESETS.names) : preset;
    if (!c.detected) return (p.other && ROLE_ACTIONS.none.includes(p.other)) ? p.other : 'keep';
    const a = p.map[c.role] || 'keep';
    return (ROLE_ACTIONS[c.role] || NAME_ACTIONS).includes(a) ? a : 'keep';
  }
  function applyPreset(model, preset) {
    if (!model || !model.sheets) return;
    for (const sh of model.sheets) for (const c of sh.columns) { c.action = sh.noTable ? 'keep' : presetAction(preset, c); c.group = ''; }
  }
  // 今の列の設定からパターンを作る（列の中身ごとに一番多い扱い）
  function presetFromModels(models, name, extra) {
    const tally = {}, other = {};
    for (const m of models) for (const sh of (m.sheets || [])) if (!sh.noTable) for (const c of sh.columns) {
      const t = c.detected ? (tally[c.role] = tally[c.role] || {}) : other;
      t[c.action] = (t[c.action] || 0) + 1;
    }
    const top = o => Object.entries(o).sort((a, b) => b[1] - a[1])[0];
    const map = {};
    for (const [role, o] of Object.entries(tally)) { const t = top(o); if (t && t[0] !== 'keep') map[role] = t[0]; }
    const ot = top(other);
    return sanitizePreset(Object.assign({ name, map, other: ot ? ot[0] : 'keep' }, extra || {}));
  }

  const H_HINT = /氏名|名前|番号|所属|課|職|日|年|月|性別|フリガナ|カナ|住所|電話|備考|区分|No|NO|№|ID|コード|件名|金額|担当|name|mail|phone|address|date|id/i;

  // 見出し行を推測する。説明文や注意書きの行より「短い見出しが並び、下に同じ列でデータが続く行」を選ぶ
  function guessHeaderRow(rows, shared) {
    const texts = rows.map(r => ({ r: r.r, cells: r.cells.map(c => ({ col: c.col, t: cellText(c, shared).trim() })).filter(c => c.t) }));
    let best = 0, bestScore = 0;
    for (let i = 0; i < texts.length && texts[i].r <= 30; i++) {
      const row = texts[i];
      if (row.cells.length < 2) continue;
      let score = 0;
      for (const { t } of row.cells) {
        if (t.length > 20 || /^[※＊*]|[。．]$/.test(t)) score -= 2;
        else if (headerRole(t)) score += 3;
        else if (H_HINT.test(t) && t.length <= 15) score += 1;
        else if (/^[-+]?[\d,.]+$/.test(t)) score -= 1;
      }
      // 下の行が同じ列に値を持っているか（表らしさ）
      const colsSet = new Set(row.cells.map(c => c.col));
      let follow = 0;
      for (let j = i + 1; j < texts.length && j <= i + 30; j++) {
        const inCols = texts[j].cells.filter(c => colsSet.has(c.col)).length;
        if (inCols >= Math.min(2, colsSet.size)) follow++;
      }
      if (follow < 1) continue;
      score += Math.min(follow, 10) * 0.3 + Math.min(row.cells.length, 8) * 0.2;
      if (score > bestScore) { bestScore = score; best = row.r; }
    }
    if (!best) { const first = texts.find(r => r.cells.length); best = first ? first.r : 1; }
    return best;
  }

  // ---------- 見出し（セル内の改行・結合した2段の見出し） ----------
  const splitLines = t => String(t || '').split(/\r\n|\r|\n/).map(x => x.trim()).filter(Boolean);
  const ROLE_RANK = ['secret', 'card', 'mynumber', 'bank', 'full', 'sei', 'mei', 'kanaFull', 'kanaSei', 'kanaMei', 'email', 'phone', 'postal', 'address', 'birth', 'id', 'gender', 'org', 'position', 'date'];
  const roleRank = r => { const i = ROLE_RANK.indexOf(r); return i < 0 ? 99 : i; };
  // 1つのセルの見出しから役割を決める。セル内で改行していれば行ごとに見て、
  // 「氏名／（フリガナ）」のように名前とフリガナが同じセルなら名前（値も名前とフリガナが入っている）
  function cellHeaderRole(t) {
    const lines = splitLines(t);
    if (lines.length <= 1) return headerRole(lines[0] || '');
    if (lines.join('') === '氏名' || lines.join('') === '名前') return 'full';
    const roles = lines.map(l => headerRole(l)).filter(Boolean);
    if (!roles.length) return headerRole(lines.join(' '));
    return roles.sort((a, b) => roleRank(a) - roleRank(b))[0];
  }
  // 2段以上の見出し（上の段が結合されている等）の役割。下の段を優先し、上の段の「フリガナ」は下の姓・名にかかる
  function columnHeaderRole(parts) {
    if (!parts || !parts.length) return null;
    const low = cellHeaderRole(parts[parts.length - 1]);
    if (parts.length === 1) return low;
    const upper = parts.slice(0, -1);
    if (upper.some(t => /^kana/.test(cellHeaderRole(t) || '')) && (!low || ['full', 'sei', 'mei'].includes(low))) return low === 'sei' ? 'kanaSei' : low === 'mei' ? 'kanaMei' : 'kanaFull';
    if (low) return low;
    for (let i = upper.length - 1; i >= 0; i--) { const r = cellHeaderRole(upper[i]); if (r) return r; }
    return headerRole(parts.map(p => splitLines(p).join(' ')).join(' '));
  }
  // 画面に出す見出し：セル内の改行や段は「／」でつなぐ（かっこ書きはそのまま続ける）
  function headerLabel(parts) {
    return parts.map(p => splitLines(p).reduce((a, l) => !a ? l : /^[（(]/.test(l) ? a + l : a + '／' + l, '')).join('／');
  }
  // 見出しの範囲（何行目から何行目まで）と列ごとの見出しの文字。結合セルは左上の文字を全体に広げる
  function headerBand(sh, shared, headerRow, manual) {
    const merges = sh.merges || [];
    const rowMap = new Map(sh.rows.map(r => [r.r, r]));
    const raw = (r, c) => { const row = rowMap.get(r); const cell = row && row.cells.find(x => x.col === c); return cell ? cellText(cell, shared).trim() : ''; };
    const mergeAt = (r, c) => merges.find(m => r >= m.r1 && r <= m.r2 && c >= m.c1 && c <= m.c2);
    const valAt = (r, c) => { const t = raw(r, c); if (t) return t; const m = mergeAt(r, c); return m ? raw(m.r1, m.c1) : ''; };
    const colsOf = r => {
      const row = rowMap.get(r);
      const set = new Set(row ? row.cells.filter(c => cellText(c, shared).trim()).map(c => c.col) : []);
      for (const m of merges) if (r >= m.r1 && r <= m.r2 && raw(m.r1, m.c1)) for (let c = m.c1; c <= m.c2; c++) set.add(c);
      return set;
    };
    // 縦に結合して a 行目と b 行目にまたがるセルがある
    const crosses = (a, b) => merges.some(m => m.r1 <= a && m.r2 >= b && raw(m.r1, m.c1));
    const hc = [...colsOf(headerRow)];
    const minC = hc.length ? Math.min(...hc) : 1, maxC = hc.length ? Math.max(...hc) : 1;
    const headerish = t => t.length <= 15 && !/^[-+]?[\d,.\/:]+$/.test(t) && !/^[※＊*]|[。．]$/.test(t) && !!(cellHeaderRole(t) || H_HINT.test(t));
    let top = headerRow, bottom = headerRow;
    // 上の段：縦の結合がまたがっている、または下の見出しをまとめる横の結合（表全体にかかるタイトルは除く）
    while (top > 1 && headerRow - top < 2) {
      const up = top - 1;
      const group = merges.some(m => {
        if (m.r1 !== up || m.r2 !== up || m.c2 <= m.c1) return false;
        const t = raw(m.r1, m.c1);
        if (!t || t.length > 20 || (m.c1 <= minC && m.c2 >= maxC)) return false;
        let sub = 0; for (let c = m.c1; c <= m.c2; c++) if (raw(top, c)) sub++;
        return sub >= 2;
      });
      if (crosses(up, top) || group) top = up; else break;
    }
    // 下の段（自動のときだけ）：縦の結合がまたがっている、または横に結合した見出しの下に「姓」「名」のような小見出しが並ぶ
    if (!manual) while (bottom - top < 2) {
      const dn = bottom + 1, row = rowMap.get(dn);
      if (!row) break;
      const sub = merges.some(m => {
        if (m.r1 !== bottom || m.r2 !== bottom || m.c2 <= m.c1 || !raw(m.r1, m.c1)) return false;
        const ts = []; for (let c = m.c1; c <= m.c2; c++) { const t = raw(dn, c); if (t) ts.push(t); }
        return ts.length >= 2;
      });
      if (!crosses(bottom, dn) && !sub) break;
      const ts = row.cells.map(c => cellText(c, shared).trim()).filter(Boolean);
      if (!ts.length || !ts.every(headerish)) break;
      bottom = dn;
    }
    const headers = new Map();
    const allCols = new Set(); for (let r = top; r <= bottom; r++) for (const c of colsOf(r)) allCols.add(c);
    for (const c of allCols) {
      const parts = [];
      for (let r = top; r <= bottom; r++) { const t = valAt(r, c); if (t && parts[parts.length - 1] !== t) parts.push(t); }
      if (parts.length) headers.set(c, parts);
    }
    return { top, bottom, headers };
  }

  function analyzeSheet(sh, shared, headerRow) {
    const rows = sh.rows;
    const manual = headerRow != null;
    if (!manual) {
      headerRow = guessHeaderRow(rows, shared);
      const first=rows.find(r=>r.cells.some(c=>cellText(c,shared).trim()));
      if (first && first.r===headerRow) {
        const values=first.cells.map(c=>cellText(c,shared).trim()).filter(Boolean);
        if (!values.some(t=>cellHeaderRole(t)) && values.some(t=>looksLikeName(t)||isEmail(t)||isPhone(t))) headerRow=0;
      }
    }
    const band = headerRow===0 ? {top:0,bottom:0,headers:new Map()} : headerBand(sh, shared, headerRow, manual);
    headerRow = band.bottom;
    sh.headerRow = headerRow; sh.headerTop = band.top;
    const cols = new Map();
    const getCol = n => { if (!cols.has(n)) cols.set(n, { col: n, letter: numToCol(n), header: '', values: [] }); return cols.get(n); };
    for (const [n, parts] of band.headers) { const g = getCol(n); g.header = headerLabel(parts); g.headerParts = parts; }
    for (const row of rows) {
      if (row.r <= headerRow) continue;
      for (const c of row.cells) { const t = cellText(c, shared).trim(); if (t) getCol(c.col).values.push(t); else if(/<f\b/.test(c.inner))getCol(c.col); }
    }
    const list = [...cols.values()].sort((a, b) => a.col - b.col);
    for (const c of list) {
      c.samples = c.values.slice(0, 3);
      c.count = c.values.length;
      const role = columnHeaderRole(c.headerParts);
      const sample = c.values.slice(0, 60);
      const n = sample.length;
      const hits = fn => sample.filter(fn).length;
      const nameHits = hits(looksLikeName);
      c.role = 'none'; c.detected = false; c.group = ''; c.reason = ''; c.hint = '';
      const by = (r, why) => { c.role = r; c.detected = true; c.reason = why; };
      if (!role && !headerRow && n===1 && looksLikeName(sample[0])) by('full','名前の候補');
      else if (role) by(role, `見出し「${c.header}」`);
      else if (n >= 2) {
        const pct = (k, min) => k / n >= min;
        const e = hits(isEmail), ph = hits(isPhone), mn = hits(isMyNumber), cd = hits(isCard), pc = hits(isPostal), sc = hits(isSecretValue), ad = hits(isAddress);
        const kanaHits = hits(v => parseKana(v));
        if (pct(e, 0.8)) by('email', `中身がメールアドレス（${e}/${n}件）`);
        else if (pct(sc, 0.5)) by('secret', `中身がパスワードやキーのよう（${sc}/${n}件）`);
        else if (pct(cd, 0.8)) by('card', `中身がカード番号（${cd}/${n}件）`);
        else if (pct(mn, 0.8)) by('mynumber', `中身がマイナンバーの形（${mn}/${n}件）`);
        else if (pct(ph, 0.8)) by('phone', `中身が電話番号（${ph}/${n}件）`);
        else if (pct(pc, 0.8)) by('postal', `中身が郵便番号（${pc}/${n}件）`);
        else if (pct(ad, 0.6)) by('address', `中身が住所（${ad}/${n}件）`);
        else if (!hasKw(c.header,'notName') && pct(nameHits, 0.6)) by('full', `中身が名前らしい（${nameHits}/${n}件）`);
        else if (!hasKw(c.header,'notName') && pct(kanaHits, 0.8) && /[ァ-ヺｦ-ﾟ]/.test(sample.join(''))) by('kanaFull', `中身がカナ（${kanaHits}/${n}件）`);
        else {
          const pii = e + ph + mn + cd + sc;
          if (nameHits) c.hint = `名前らしい値があります（${nameHits}/${n}件）`;
          else if (pii) c.hint = `電話番号やメールなどらしい値があります（${pii}/${n}件）`;
          else if (sample.some(v => v.length >= 20)) c.hint = '長い文章が入っています（自由記述）';
        }
      }
      if (c.role === 'gender') c.reason += '（性別として使います）';
      c.action = presetAction('names', c);
      delete c.values;
    }
    // 横に結合した「氏名」の下に2列（姓と名に分けて入力）があるとき
    for (let i = 0; i + 1 < list.length; i++) {
      const a = list[i], b = list[i + 1];
      if (!sh.merges.some(m=>m.c1===a.col && m.c2===b.col && m.r1<=headerRow && m.r2>=band.top)) continue;
      if (b.col !== a.col + 1 || a.role !== 'full' || b.role !== 'full' || !a.headerParts || a.header !== b.header) continue;
      if (list[i + 2] && list[i + 2].col === b.col + 1 && list[i + 2].header === a.header) continue;
      const short = c => c.samples.length && c.samples.every(v => !/[\s\u3000]/.test(v) && v.length <= 4);
      if (!short(a) || !short(b)) continue;
      a.role = 'sei'; b.role = 'mei';
      a.reason = `結合した見出し「${a.header}」の左の列（姓）`; b.reason = `結合した見出し「${b.header}」の右の列（名）`;
      a.action = presetAction('names', a); b.action = presetAction('names', b);
      i++;
    }
    // 銀行や口座の列がない表の「支店名」は、口座の情報ではなく勤務先の支店とみなす
    const branch = c => c.role === 'bank' && /支店/.test(c.header) && !/口座|番号|名義|銀行|金融/.test(c.header);
    if (!list.some(c => c.role === 'bank' && !branch(c))) for (const c of list.filter(branch)) { c.role = 'org'; c.action = presetAction('names', c); }
    sh.columns = list;
    const filled = c => cellText(c, shared).trim() || /<f\b/.test(c.inner);
    const dataRows = rows.filter(r => r.r > headerRow && r.cells.filter(filled).length >= 2).length;
    // 2列以上そろった行が1行もなく、判定できた列もない＝説明文やメモだけのシート
    sh.noTable = dataRows === 0 && !list.some(c => c.detected && c.count >= 1);
    if (sh.noTable) for (const c of list) { c.action = 'keep'; }
    return sh;
  }
  function reanalyzeSheet(sh, shared, headerRow) { return analyzeSheet(sh, shared, headerRow); }

  // Excel の名前列から既知の名前を集める
  function collectXlsxNames(model, session, opts) {
    for (const sh of model.sheets) {
      const conf = new Map(sh.columns.map(c => [c.col, c]));
      const gcol = sh.columns.find(c => c.role === 'gender');
      // 「空欄にする」列の名前も、備考などに残らないように集める
      const hide = c => c.action === 'fake' || c.action === 'clear';
      const seiCols = sh.columns.filter(c => hide(c) && c.role === 'sei');
      const meiCols = sh.columns.filter(c => hide(c) && c.role === 'mei');
      const kanaCols = sh.columns.filter(c => hide(c) && /^kana/.test(c.role));
      for (const row of sh.rows) {
        if (row.r <= sh.headerRow) continue;
        const byCol = new Map(row.cells.map(c => [c.col, c]));
        const g = gcol ? genderOf(cellText(byCol.get(gcol.col), model.shared)) : '';
        const keys = [], kanas = [];
        for (const c of sh.columns) {
          if (!hide(c) || c.role !== 'full') continue;
          for (const line of splitLines(cellText(byCol.get(c.col), model.shared))) { const p = parseName(line); if (p) { session.addKnown(p, g); keys.push('n:' + p.key, 's:' + p.sei); } else if (parseKana(line)) kanas.push(line); }
        }
        for (const sc of seiCols) {
          const mc = nearest(meiCols, sc.col); if (!mc) continue;
          const sei = cellText(byCol.get(sc.col), model.shared).trim(), mei = cellText(byCol.get(mc.col), model.shared).trim();
          if (sei && mei) { session.addKnown({ sei, mei, key: sei + mei }, g); keys.push('n:' + sei + mei, 's:' + sei); }
        }
        const kanaOf = c => cellText(byCol.get(c.col), model.shared).trim();
        for (const c of kanaCols) if (c.role !== 'kanaMei') {
          const mc = c.role === 'kanaSei' ? nearest(kanaCols.filter(x => x.role === 'kanaMei'), c.col) : null;
          kanas.push(kanaOf(c) + (mc ? ' ' + kanaOf(mc) : ''));
        }
        for (const v of kanas) session.noteKana(v, keys);
      }
      void conf;
    }
    if (opts && opts.textNames) collectTextNames(model, session, opts.entries);
  }
  // 画面に出す名前（シート名・見出しなど）に、電話番号などの名前以外の個人情報が入っていないか
  // 判定のためだけの一時的な対応表を呼び出しごとに作り、見つけた値をあとに残さない
  function riskyText(s, session) {
    s = String(s || ''); if (!s) return false;
    const kinds = {}; for (const k of TEXT_KINDS) if (k !== 'name') kinds[k] = 'clear';
    if (scrubReps(s, new Session(() => 0.5), kinds, {}).length) return true;
    if (session) {
      // 比べる値の一覧は、値が増えたときか次の回になったときだけ作り直す（シート名ごとに呼ぶため）
      let c = session.riskyKeys;
      const sids = session.shortIds || new Set();
      if (!c || c.gen !== session.gen || c.rs !== session.removed.size || c.ss !== sids.size) {
        c = { gen: session.gen, rs: session.removed.size, ss: sids.size, plain: [], num: [], ids: [] };
        for (const [v, kind] of session.removed) if (kind !== 'name' && kind !== 'note' && v.length >= 4) {
          c.plain.push(v);
          if (kind === 'id' && isId(v)) c.ids.push(idKey(v));
          else if (isNumeric(v)) c.num.push(foldNum(stripSp(v)));
        }
        for (const v of sids) { const k = idKey(v); if (k.length >= 4) c.ids.push(k); }
        session.riskyKeys = c;
      }
      if (c.plain.some(v => s.includes(v))) return true;
      if (HAS_DIGIT.test(s)) {
        const fs = foldNum(stripSp(s)), id = idKey(s);
        if (c.num.some(v => fs.includes(v)) || c.ids.some(v => id.includes(v))) return true;
      }
    }
    return false;
  }
  // 元の番号を先に集める：別の人の番号や、あとで読むファイルの番号とダミーが同じにならないようにする
  const ID_LIKE = /^[A-Za-zＡ-Ｚａ-ｚ]{0,3}[-_]?[0-9０-９]+(?:[-_ ‐－ー()（）][0-9０-９]+)*[)）]?$/;
  const NUM_RUN = /[0-9０-９][0-9０-９\-‐－ー()（） ]{2,}[0-9０-９]/g;
  // 番号・電話の列は桁数によらず、ほかのセルや文章は5桁以上の数字の並びだけ集める（金額などで短い番号の候補を減らしすぎないため）
  const STRONG_ROLES = new Set(['id', 'phone', 'mynumber', 'card', 'bank', 'postal']);
  function reserveOriginals(input, session) {
    const digits = t => t.normalize('NFKC').replace(/\D/g, '').length;
    const add = (t, strong) => {
      t = String(t || '').trim(); if (!t) return;
      if (ID_LIKE.test(t.replace(/^[(（]/, ''))) { if (strong || digits(t) >= 5) session.reserve(t); }
      else for (const m of t.matchAll(NUM_RUN)) if (strong || digits(m[0]) >= 5) session.reserve(m[0]);
    };
    if (input && input.sheets) {
      for (const sh of input.sheets) {
        const strong = new Set(sh.columns.filter(c => STRONG_ROLES.has(c.role)).map(c => c.col));
        for (const row of sh.rows) for (const c of row.cells) add(cellText(c, input.shared), row.r > sh.headerRow && strong.has(c.col));
      }
    } else if (typeof input === 'string') add(input, false);
  }
  // ダミーを決めたあとで元の番号に加わった値と重なるダミーは、作り直す
  function dropReservedClashes(session) {
    for (const [k, d] of session.dummy) {
      if (!/^[pi]:/.test(k)) continue;
      const dd = String(d).normalize('NFKC').replace(/\D/g, '');
      if (session.reserved.has(dd)) { session.dummy.delete(k); session.dummyUsed.delete((k[0] === 'i' ? 'i' : '') + dd); }
    }
  }
  // 備考などの文章のセルにある名前（「鈴木 花子さん」「担当：高橋 二郎」など）も、名前の列の名前と同じく全ファイルで置き換える。
  // Word の名前の候補と同じ見つけ方で、姓と名がそろったものだけ使う（「田中さん」のような姓だけは名前の列から分かったときだけ）
  // 表より上の行・見出しと、entries があればコメント・ヘッダー・フッター・図形・グラフの文字も調べる
  function collectTextNames(model, session, entries) {
    const take = t => { if (t && t.length >= 3) for (const c of findCandidates(t, session, { honorOnly: true })) if (c.kind !== 'known' && c.mei) session.addKnown(c); };
    const joined = (x, name) => { let s = ''; x.replace(new RegExp('<' + name + '(?:\\s[^>]*)?>([^<]*)</' + name + '>', 'g'), (m, t) => { s += unesc(t); return m; }); return s; };
    const sheetPaths = new Set(model.sheets.map(sh => sh.path));
    for (const e of entries || []) {
      if (sheetPaths.has(e.name)) for (const m of dec(e.data).matchAll(/<(odd|even|first)(Header|Footer)(?:\s[^>]*)?>([\s\S]*?)<\/\1\2>/g)) hfText(unesc(m[3])).split('\n').forEach(take);
      else if (/^xl\/comments[^/]*\.xml$|^xl\/comments\/[^/]+\.xml$/.test(e.name)) for (const m of dec(e.data).match(/<comment\b[\s\S]*?<\/comment>/g) || []) take(joined(m, 't'));
      else if (/^xl\/threadedComments\/.*\.xml$/.test(e.name)) for (const m of dec(e.data).matchAll(/<text>([^<]*)<\/text>/g)) take(unesc(m[1]));
      else if (/^xl\/(?:charts\/chart|drawings\/drawing)[^/]*\.xml$/i.test(e.name)) for (const m of dec(e.data).match(/<a:p\b[\s\S]*?<\/a:p>/g) || []) take(joined(m, 'a:t'));
    }
    for (const sh of model.sheets) {
      const skip = new Set(sh.columns.filter(c => NAME_ROLES.includes(c.role) || (c.detected && c.action === 'keep')).map(c => c.col));
      for (const row of sh.rows) {
        const head = row.r <= sh.headerRow;
        for (const cell of row.cells) {
          if ((!head && skip.has(cell.col)) || !(cell.t === 's' || cell.t === 'inlineStr')) continue;
          take(cellText(cell, model.shared));
        }
      }
    }
  }
  function genderOf(v) { v = (v || '').trim(); if (/^(男|男性|M|m|1)$/.test(v)) return 'm'; if (/^(女|女性|F|f|2)$/.test(v)) return 'f'; return ''; }
  function nearest(cols, n, preferLeft) {
    let best = null, bd = 1e9;
    for (const c of cols) { let d = Math.abs(c.col - n); if (preferLeft && c.col > n) d += 0.5; if (d < bd) { bd = d; best = c; } }
    return best;
  }

  function inlineCell(ref, s, text) {
    // 「_x0041_」のような文字そのものは Excel の書き方で「_x005F_x0041_」にする
    const t = String(text).replace(/_x([0-9A-Fa-f]{4})_/g, '_x005F_x$1_');
    return `<c r="${ref}"${s != null ? ` s="${s}"` : ''} t="inlineStr"><is><t xml:space="preserve">${esc(t)}</t></is></c>`;
  }
  function emptyCell(ref, s) { return `<c r="${ref}"${s != null ? ` s="${s}"` : ''}/>`; }

  function numCell(ref, s, v) { return `<c r="${ref}"${s != null ? ` s="${s}"` : ''}><v>${v}</v></c>`; }
  const isNumCell = c => !!c && (!c.t || c.t === 'n') && /<v>/.test(c.inner);
  // 番号の列にあっても、数字も英字もない値（表の下の「合計」「総務課の人数」など）は番号として扱わない
  const notIdLike = v => !/[0-9A-Za-z]/.test(String(v == null ? '' : v).normalize('NFKC'));
  // 数字と記号だけの値（件数・金額などの計算結果）。名前の列にあっても名前ではない
  const numberOnly = v => /^[-+−△▲]?[\d.,\s]*\d[\d.,\s]*[%％]?$/.test(String(v == null ? '' : v).normalize('NFKC').trim());
  // 計算の順番の控え（calcChain）を外す。数式を値に変えたセルを指したままだと、Excel が開くときに「修復」を求める。
  // 外しておけば Excel が作り直す。関連付けと部品の一覧からも消す
  function dropCalcChain(map) {
    const gone = new Set();
    for (const [path, data] of map) {
      const m = /^(.*\/)?_rels\/[^/]*\.rels$/i.exec(path);
      if (!m) continue;
      const x0 = dec(data);
      const x = x0.replace(/<Relationship\b[^>]*?(?:\/>|>\s*<\/Relationship>)/g, tag => {
        const a = attrs(tag);
        if (!/\/calcChain$/i.test(a.Type || '') || /^external$/i.test(a.TargetMode || '')) return tag;
        gone.add(relsTarget(m[1] || '', a.Target || '')); return '';
      });
      if (x !== x0) map.set(path, enc(x));
    }
    for (const path of [...map.keys()]) if (/^xl\/calcChain\.xml$/i.test(path)) gone.add(path);
    if (!gone.size) return;
    for (const path of gone) map.delete(path);
    const ct = '[Content_Types].xml';
    if (map.has(ct)) {
      const x0 = dec(map.get(ct));
      const x = x0.replace(/<Override\b[^>]*?(?:\/>|>\s*<\/Override>)/g, tag => gone.has((attrs(tag).PartName || '').replace(/^\//, '')) ? '' : tag);
      if (x !== x0) map.set(ct, enc(x));
    }
  }
  // ブックに残る「最後に保存したフォルダ」（C:\Users\名前\… のようにユーザー名を含む）を消す
  function dropSavedPath(map) {
    for (const [path, data] of map) {
      if (!/^xl\/workbook\.xml$/i.test(path)) continue;
      const x0 = dec(data);
      const x = x0.replace(/<mc:AlternateContent\b[^>]*>\s*<mc:Choice\b[^>]*>\s*<x15ac:absPath\b[^>]*?(?:\/>|>\s*<\/x15ac:absPath>)\s*<\/mc:Choice>\s*<\/mc:AlternateContent>/g, '')
        .replace(/<x15ac:absPath\b[^>]*?(?:\/>|>\s*<\/x15ac:absPath>)/g, '');
      if (x !== x0) map.set(path, enc(x));
    }
  }
  // Excel の日付のシリアル値 ⇔ 年月日
  function serialOf(y, m, d, date1904) { return Math.round((Date.UTC(y, m - 1, d) - (date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30))) / 864e5); }
  function monthOnly(v, isNum, date1904) {
    const b = parseDateValue(v, isNum, date1904);
    if (!b) return null;
    return isNum ? { num: serialOf(b.y, b.m, 1, date1904) } : { text: `${b.y}年${b.m}月` };
  }

  // Excel の個人情報を置き換える。返り値 {entries, report}
  // opts: otherCells（名前の列以外の名前も置き換え）, kinds（文章の中の個人情報の扱い。textKindsFor の形）, surnames, honorOnly, today
  // ---------- 変更した箇所に色を付ける ----------
  // 種類ごとの色（Excel はセルの塗り、Word は蛍光ペン）
  const MARK_CATS = {
    name: { label: '名前', fill: 'FFFFF2CC', hl: 'yellow' },
    contact: { label: '連絡先・住所・生年月日', fill: 'FFDDEBF7', hl: 'cyan' },
    number: { label: '番号（社員番号・マイナンバーなど）', fill: 'FFE2EFDA', hl: 'green' },
    secret: { label: 'パスワード・キー', fill: 'FFFCE4D6', hl: 'magenta' },
    other: { label: '入れ替え・そのほか', fill: 'FFEDEDED', hl: 'lightGray' },
  };
  function markCatOf(kind) {
    if (!kind || kind === 'name' || /^kana|^(full|sei|mei|text)$/.test(kind)) return 'name';
    if (['phone', 'email', 'postal', 'address', 'birth'].includes(kind)) return 'contact';
    if (['id', 'mynumber', 'card', 'bank', 'number'].includes(kind)) return 'number';
    if (kind === 'secret') return 'secret';
    return 'other';
  }
  function repsCat(reps) {
    if (!reps.length) return null;
    if (reps.some(r => r.kind === 'name')) return 'name';
    return markCatOf(reps[0].kind);
  }
  // styles.xml にセルの塗りを足す。返り値：(元のスタイル番号, 種類) → 新しいスタイル番号 を返す関数と、書き戻し
  function makeStyler(stylesXml) {
    if (!stylesXml || !/<cellXfs\b/.test(stylesXml)) return null;
    const fillsM = /<fills\b[^>]*>([\s\S]*?)<\/fills>/.exec(stylesXml);
    const xfsM = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(stylesXml);
    if (!fillsM || !xfsM) return null;
    const fills = fillsM[1].match(/<fill\b[^>]*\/>|<fill\b[^>]*>[\s\S]*?<\/fill>/g) || [];
    const xfs = xfsM[1].match(/<xf\b[^>]*\/>|<xf\b[^>]*>[\s\S]*?<\/xf>/g) || [];
    const fillId = {}, newFills = [], newXfs = [], cache = new Map();
    let hadFill = 0;
    // テーブルの見出しは、テーブルのスタイルで白い文字になっていることがある。薄い色を塗ると読めなくなるので、文字を黒にしたフォントを足す
    const fontsM = /<fonts\b[^>]*>([\s\S]*?)<\/fonts>/.exec(stylesXml);
    const fonts = fontsM ? fontsM[1].match(/<font\b[^>]*\/>|<font\b[^>]*>[\s\S]*?<\/font>/g) || [] : [];
    const newFonts = [], darkFont = new Map();
    const darkFontFor = id => {
      if (!fontsM) return null;
      if (!darkFont.has(id)) {
        let f = fonts[id] || fonts[0] || '<font/>';
        const col = '<color rgb="FF000000"/>';
        if (/<color\b[^>]*\/>/.test(f)) f = f.replace(/<color\b[^>]*\/>/, col);
        else if (/<sz\b[^>]*\/>/.test(f)) f = f.replace(/<sz\b[^>]*\/>/, '$&' + col);
        else if (/^<font\b[^>]*\/>$/.test(f)) f = '<font>' + col + '</font>';
        else f = f.replace(/^<font\b[^>]*>/, '$&' + col);
        darkFont.set(id, fonts.length + newFonts.length); newFonts.push(f);
      }
      return darkFont.get(id);
    };
    const fillFor = cat => {
      if (fillId[cat] == null) { fillId[cat] = fills.length + newFills.length; newFills.push(`<fill><patternFill patternType="solid"><fgColor rgb="${MARK_CATS[cat].fill}"/><bgColor indexed="64"/></patternFill></fill>`); }
      return fillId[cat];
    };
    return {
      get hadFill() { return hadFill; },
      style(s, cat, dark) {
        const base = s == null ? 0 : +s;
        const key = base + ':' + cat + (dark ? ':dark' : '');
        if (cache.has(key)) return cache.get(key);
        let xf = xfs[base] || xfs[0] || '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>';
        const old = /\bfillId="(\d+)"/.exec(xf);
        if (old && +old[1] > 1) hadFill++;
        const fid = fillFor(cat);
        xf = /\bfillId="\d+"/.test(xf) ? xf.replace(/\bfillId="\d+"/, `fillId="${fid}"`) : xf.replace(/^<xf\b/, `<xf fillId="${fid}"`);
        xf = /\bapplyFill="[^"]*"/.test(xf) ? xf.replace(/\bapplyFill="[^"]*"/, 'applyFill="1"') : xf.replace(/^<xf\b/, '<xf applyFill="1"');
        const dfid = dark ? darkFontFor(+((/\bfontId="(\d+)"/.exec(xf) || [, 0])[1])) : null;
        if (dfid != null) {
          xf = /\bfontId="\d+"/.test(xf) ? xf.replace(/\bfontId="\d+"/, `fontId="${dfid}"`) : xf.replace(/^<xf\b/, `<xf fontId="${dfid}"`);
          xf = /\bapplyFont="[^"]*"/.test(xf) ? xf.replace(/\bapplyFont="[^"]*"/, 'applyFont="1"') : xf.replace(/^<xf\b/, '<xf applyFont="1"');
        }
        const idx = xfs.length + newXfs.length;
        newXfs.push(xf); cache.set(key, idx);
        return idx;
      },
      // 追加したスタイル番号 -> 元のスタイル番号（色を外すときに使う）
      bases() { const m = new Map(); for (const [k, idx] of cache) m.set(idx, +k.split(':')[0]); return m; },
      write() {
        if (!newXfs.length) return stylesXml;
        let x = stylesXml;
        if (newFonts.length) x = x.replace(/<fonts\b([^>]*)>([\s\S]*?)<\/fonts>/, (m, a, inner) => `<fonts${a.replace(/\bcount="\d+"/, `count="${fonts.length + newFonts.length}"`)}>${inner}${newFonts.join('')}</fonts>`);
        x = x.replace(/<fills\b([^>]*)>([\s\S]*?)<\/fills>/, (m, a, inner) => `<fills${a.replace(/\bcount="\d+"/, `count="${fills.length + newFills.length}"`)}>${inner}${newFills.join('')}</fills>`);
        x = x.replace(/<cellXfs\b([^>]*)>([\s\S]*?)<\/cellXfs>/, (m, a, inner) => `<cellXfs${a.replace(/\bcount="\d+"/, `count="${xfs.length + newXfs.length}"`)}>${inner}${newXfs.join('')}</cellXfs>`);
        return x;
      },
    };
  }
  function restyleCell(raw, sIdx) {
    return raw.replace(/^<c\b([^>]*?)(\/?)>/, (m, a, sl) => `<c${a.replace(/\s+s="\d+"/, '')} s="${sIdx}"${sl}>`);
  }

  const PERSONAL = new Set([...NAME_ROLES, 'phone', 'email', 'postal', 'address', 'birth', 'id', 'mynumber', 'card', 'bank', 'secret']);
  // 銀行名・支店名の列（口座番号や名義は含まない）。消した「東京支店」などは個人の情報ではないので、ほかの場所を探さない
  const isBankName = c => c.role === 'bank' && /銀行|支店|金融機関/.test(c.header) && !/口座|番号|名義/.test(c.header);
  const SOFT_KEEP = ['org', 'position', 'date', 'gender'];
  // ---------- 数式・シート名など、セル以外に残る値 ----------
  // 数式を「"文字列"」の部分とそれ以外に分け、文字列には fnLit、それ以外（セル参照・シート名）には fnRef を当てる
  function mapFormula(f, fnLit, fnRef) {
    let out = '', pos = 0;
    const re = /"((?:[^"]|"")*)"/g; let m;
    while ((m = re.exec(f))) {
      out += fnRef ? fnRef(f.slice(pos, m.index)) : f.slice(pos, m.index);
      const t = m[1].replace(/""/g, '"'), r = fnLit ? fnLit(t) : t;
      out += r === t ? m[0] : '"' + r.replace(/"/g, '""') + '"';
      pos = m.index + m[0].length;
    }
    return out + (fnRef ? fnRef(f.slice(pos)) : f.slice(pos));
  }
  const SHEET_BAD = /[\\\/?*:\[\]]/;
  const needQuote = n => !/^[A-Za-z_\u3000-\u9fff\uff00-\uffef][\w.\u3000-\u9fff\uff00-\uffef]*$/.test(n) || /^[A-Za-z]{1,3}\d+$/.test(n);
  const quoteSheet = n => needQuote(n) ? "'" + n.replace(/'/g, "''") + "'" : n;
  // シート名の変更（旧→新）を、数式の中のシート参照（'旧'!A1、旧!A1）に反映する関数を作る
  function sheetRefFixer(renames) {
    if (!renames.size) return null;
    const list = [...renames].sort((a, b) => b[0].length - a[0].length);
    return t => {
      for (const [o, n] of list) {
        t = t.split("'" + o.replace(/'/g, "''") + "'!").join(quoteSheet(n) + '!');
        if (!needQuote(o)) t = t.replace(new RegExp('(^|[^\\w.\\u3000-\\u9fff\\uff00-\\uffef\'])' + escRe(o) + '!', 'g'), (m, a) => a + quoteSheet(n) + '!');
      }
      return t;
    };
  }
  // 属性値の置き換え（name="値" の値だけ）
  const replAttr = (xml, tagRe, attr, fn) => xml.replace(tagRe, tag => tag.replace(new RegExp('(\\s' + attr + '=")([^"]*)(")'), (m, a, v, b) => { const u = unesc(v), r = fn(u); return r === u ? m : a + esc(r).replace(/"/g, '&quot;') + b; }));
  const replElem = (xml, name, fn) => xml.replace(new RegExp('(<' + name + '(?:\\s[^>]*)?>)([^<]*)(</' + name + '>)', 'g'), (m, a, t, b) => { const u = unesc(t), r = fn(u); return r === u ? m : a + esc(r) + b; });
  // chunk の中の <name> 要素の文字をつなげて置き換える（書式で分かれたコメントや図形の文字など）
  function replJoined(chunk, name, repsFn) {
    const re = new RegExp('(<' + name + '(?:\\s[^>]*)?>)([^<]*)(</' + name + '>)', 'g');
    const found = []; let m;
    while ((m = re.exec(chunk))) found.push({ at: m.index, len: m[0].length, a: m[1], t: unesc(m[2]), b: m[3] });
    if (!found.length) return chunk;
    const parts = found.map(f => f.t), reps = repsFn(parts.join(''));
    if (!reps.length) return chunk;
    const np = spreadReps(parts, reps);
    let out = '', pos = 0;
    found.forEach((f, k) => { out += chunk.slice(pos, f.at) + (np[k] === f.t ? chunk.substr(f.at, f.len) : f.a + esc(np[k]) + f.b); pos = f.at + f.len; });
    return out + chunk.slice(pos);
  }
  // 印刷のヘッダー・フッター：&L &C &R の区画ごとに、&B（太字）などの書式コードを除いた文字をつなげて扱う
  function hfTokens(s) {
    const out = []; let buf = '', i = 0, m;
    const re = /&(&|"[^"]*"|K(?:[0-9A-Fa-f]{6}|\d\d[+-]\d{3})|\d{1,3}|[\s\S])/g;
    while ((m = re.exec(s))) {
      buf += s.slice(i, m.index); i = re.lastIndex;
      if (m[1] === '&') { buf += '&'; continue; }
      if (buf) { out.push({ text: buf }); buf = ''; }
      out.push({ code: m[0], sec: /^[LCR]$/.test(m[1]) });
    }
    buf += s.slice(i); if (buf) out.push({ text: buf });
    return out;
  }
  function hfGroups(toks) { const g = [[]]; toks.forEach((t, k) => { if (t.code != null && t.sec) g.push([]); else if (t.text != null) g[g.length - 1].push(k); }); return g; }
  function hfMap(s, repsFn) {
    const toks = hfTokens(s);
    for (const g of hfGroups(toks)) {
      if (!g.length) continue;
      const parts = g.map(k => toks[k].text), reps = repsFn(parts.join(''));
      if (!reps.length) continue;
      spreadReps(parts, reps, true).forEach((t, n) => { toks[g[n]].text = t; });
    }
    return toks.map(t => t.code != null ? t.code : t.text.replace(/&/g, '&&')).join('');
  }
  function hfText(s) { const toks = hfTokens(s); return hfGroups(toks).map(g => g.map(k => toks[k].text).join('')).join('\n'); }
  // ピボットの控えの数値（電話番号などが数値として入っているもの）。前の0を除いた数字で照らし合わせる
  const digitKey = v => String(v).normalize('NFKC').replace(/\D/g, '').replace(/^0+/, '');

  async function processXlsx(entries, model, session, opts) {
    opts = opts || {};
    const map = entriesToMap(entries);
    const report = { cells: 0, cleared: 0, shuffled: 0, textCells: 0, dummied: 0, generalized: 0 };
    const names = session.known;
    const matcher = buildMatcher(names, { surnames: opts.surnames !== false, honorOnly: !!opts.honorOnly });
    const shared = model.shared;
    const kinds = opts.kinds ? sanitizeKinds(opts.kinds) : opts.scrub ? kindsForLevel(opts.scrub) : null;
    const scrub = !!kinds && TEXT_KINDS.some(k => k !== 'name' && kinds[k] && kinds[k] !== 'keep');
    const code = session.nameStyle === 'code';
    const ro = { kinds: scrub ? kinds : null, today: opts.today };
    const repl = t => (matcher || scrub) ? replaceText(t, matcher, session, ro) : t;
    const reps = t => (matcher || scrub) ? findReplacements(t, matcher, session, ro) : [];
    const replOther = t => { const m = opts.otherCells ? matcher : null; return (m || scrub) ? replaceText(t, m, session, ro) : t; };
    const scrubOnlyCat = t => { const reps = findReplacements(t, null, session, ro); return { t: applyReps(t, reps), cat: repsCat(reps) }; };
    const replOtherCat = t => { const m = opts.otherCells ? matcher : null; if (!m && !scrub) return { t, cat: null }; const reps = findReplacements(t, m, session, ro); return { t: applyReps(t, reps), cat: repsCat(reps) }; };
    const stylesPath = [...map.keys()].find(k => /^xl\/styles\.xml$/i.test(k));
    const styler = opts.mark && stylesPath ? makeStyler(dec(map.get(stylesPath))) : null;
    report.marked = 0;
    const colCat = c => c.action === 'shuffle' ? 'other' : c.action === 'fake' ? 'name' : markCatOf(c.role);
    // シート名に名前が入っていれば変える（数式などの参照も合わせて直す）。31文字を超える・重複するときは変えずに残す
    const renames = new Map();
    if (matcher || scrub) {
      const taken = new Set(model.sheets.map(sh => sh.name.toLowerCase()));
      for (const sh of model.sheets) {
        const n = replaceText(sh.name, matcher, session, ro);
        if (n === sh.name || !n.trim() || n.length > 31 || SHEET_BAD.test(n) || /^'|'$/.test(n) || taken.has(n.toLowerCase())) continue;
        taken.delete(sh.name.toLowerCase()); taken.add(n.toLowerCase()); renames.set(sh.name, n);
      }
    }
    report.renamedSheets = renames.size;
    // テーブルの列名は見出しのセルと同じ文字にそろえ、数式の中の 表[列名] も合わせる
    const colRenames = new Map();
    const colRef = t => t.replace(/_x([0-9A-Fa-f]{4})_/g, (m, h) => String.fromCharCode(parseInt(h, 16))).replace(/\r\n?/g, '\n');
    const isTable = path => /^xl\/tables\/[^/]*\.xml$/i.test(path);
    for (const [path, data] of map) if (isTable(path)) {
      let x = dec(data);
      x = replAttr(x, /<tableColumn\b[^>]*>/g, 'name', t => { const r = replOther(t); if (r !== t) colRenames.set(colRef(t), colRef(r)); return r; });
      x = replAttr(x, /<tableColumn\b[^>]*>/g, 'totalsRowLabel', replOther);
      if (matcher || scrub) x = replAttr(x, /<(?:filter|customFilter)\b[^>]*>/g, 'val', repl);
      if (x !== dec(data)) map.set(path, enc(x));
    }
    const fixSheet = sheetRefFixer(renames) || (t => t), hasRef = renames.size + colRenames.size > 0;
    // 構造化参照の列名（[列名]・[@列名]・[[#This Row],[列名]]）だけを1回で入れ替える。列名の中の [ ] # ' @ は ' を付けて書かれている
    const fixCols = t => !colRenames.size ? t : t.replace(/\[(@?)((?:'[\s\S]|[^\[\]'])+)\]/g, (m, at, c) => {
      const n = colRenames.get(c.replace(/'([\s\S])/g, '$1').replace(/\r\n?/g, '\n'));
      return n == null ? m : '[' + at + n.replace(/['\[\]#@]/g, "'$&") + ']';
    });
    const fixRef = t => fixCols(fixSheet(t));
    const fixFormula = (f, lit) => mapFormula(f, lit, fixRef);

    // テーブルの計算列・集計行の数式も、シートの中の数式と同じように直す
    if (matcher || scrub || hasRef) for (const [path, data] of map) if (isTable(path)) {
      const x0 = dec(data); let x = x0;
      for (const el of ['calculatedColumnFormula', 'totalsRowFormula']) x = replElem(x, el, t => fixFormula(t, replOther));
      if (x !== x0) map.set(path, enc(x));
    }

    // テーブルの見出しのセル（色を付けるときに文字を黒にする）
    const tableHeads = new Map();
    if (styler) for (const sh of model.sheets) {
      const pm = /^(.*\/)([^/]+)$/.exec(sh.path);
      const relsPath = pm && pm[1] + '_rels/' + pm[2] + '.rels';
      if (!pm || !map.has(relsPath)) continue;
      const set = new Set();
      dec(map.get(relsPath)).replace(/<Relationship\b[^>]*>/g, tag => {
        const a = attrs(tag);
        const tp = /\/table$/i.test(a.Type || '') ? relsTarget(pm[1], a.Target || '') : '';
        const t = tp && map.has(tp) ? /<table\b[^>]*>/.exec(dec(map.get(tp))) : null;
        const ta = t ? attrs(t[0]) : {};
        const r = ta.headerRowCount === '0' ? null : /^([A-Z]+)(\d+)(?::([A-Z]+)\d+)?$/.exec(ta.ref || '');
        if (r) for (let c = colToNum(r[1]), e = colToNum(r[3] || r[1]); c <= e; c++) set.add(numToCol(c) + r[2]);
        return tag;
      });
      if (set.size) tableHeads.set(sh.path, set);
    }

    for (const sh of model.sheets) {
      let xml = dec(map.get(sh.path));
      const rows = parseSheet(xml);
      const cfg = sh.columns;
      const heads = tableHeads.get(sh.path);
      const gcol = cfg.find(c => c.role === 'gender');
      const data = rows.filter(r => r.r > sh.headerRow);
      const getCell = (row, col) => row.cells.find(c => c.col === col);
      const text = (row, col) => cellText(getCell(row, col), shared);
      const ensure = (row, col) => {
        let c = getCell(row, col);
        if (!c) { c = { col, ref: numToCol(col) + row.r, s: null, t: '', inner: '', raw: '', newRaw: null }; row.cells.push(c); }
        return c;
      };
      const setText = (row, col, t) => { const c = ensure(row, col); c.newRaw = inlineCell(c.ref, c.s, t); row.dirty = true; };
      const clearCell = (row, col) => { const c = getCell(row, col); if (!c || (!c.inner && !c.t)) return false; c.newRaw = emptyCell(c.ref, c.s); row.dirty = true; return true; };
      // シャッフル（元の値をもとに）
      const groups = new Map();
      for (const c of cfg) if (c.action === 'shuffle') { const g = c.group || ('_' + c.col); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(c.col); }
      for (const colsOfG of groups.values()) {
        const rs = data.filter(row => colsOfG.some(col => text(row, col).trim() !== ''));
        if (rs.length < 2) continue;
        const perm = rs.map((_, i) => i);
        for (let i = perm.length - 1; i > 0; i--) { const j = Math.floor(session.rng() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
        const snap = rs.map(row => colsOfG.map(col => { const c = getCell(row, col); return c ? { t: c.t, inner: c.inner } : null; }));
        rs.forEach((row, i) => {
          colsOfG.forEach((col, k) => {
            const src = snap[perm[i]][k];
            const c = ensure(row, col);
            const sAttr = c.s != null ? ` s="${c.s}"` : '';
            if (!src || (!src.inner && !src.t)) c.newRaw = emptyCell(c.ref, c.s);
            else if (src.t === 's' || src.t === 'inlineStr' || src.t === 'str') {
              const t0 = src.t === 's' ? cellText({ t: 's', inner: src.inner }, shared) : src.t === 'inlineStr' ? textOfT(src.inner) : unesc((/<v>([^<]*)<\/v>/.exec(src.inner) || [, ''])[1]);
              c.newRaw = inlineCell(c.ref, c.s, replOther(t0));
            } else {
              const inner = src.inner.replace(/<f\b[^>]*\/>|<f\b[^>]*>[\s\S]*?<\/f>/g, '');
              c.newRaw = `<c r="${c.ref}"${sAttr}${src.t ? ` t="${src.t}"` : ''}>${inner}</c>`;
            }
            row.dirty = true; report.shuffled++;
          });
        });
      }
      // 偽名
      const fakeCols = cfg.filter(c => c.action === 'fake');
      const seiCols = fakeCols.filter(c => c.role === 'sei'), meiCols = fakeCols.filter(c => c.role === 'mei');
      const nameCols = fakeCols.filter(x => x.role === 'full' || x.role === 'sei' || x.role === 'mei');
      for (const row of data) {
        const g = gcol ? genderOf(text(row, gcol.col)) : '';
        const person = new Map(); // col -> fake
        for (const c of fakeCols.filter(c => c.role === 'full')) {
          const v = text(row, c.col); if (!v.trim()) continue;
          if (/[\r\n]/.test(v.trim())) {
            // 1つのセルに「名前」と「フリガナ」が改行で入っている（どちらが上でもよい）
            const segs = v.split(/(\r\n|\r|\n)/);
            let f = null, changed = false;
            const out = segs.map((x, i) => {
              if (i % 2) return x;
              const p = parseName(x); if (!p) return x;
              const lead = x.match(/^\s*/)[0], trail = x.match(/\s*$/)[0];
              changed = true;
              if (code) return lead + session.codeFor(p.key) + trail;
              const kn = session.known.get(p.key);
              const ff = session.fakeFor(p.sei, p.mei, g || (kn && kn.gender));
              if (!f) f = ff;
              return lead + ff.sei + (p.mei ? p.sep + ff.mei : '') + trail;
            });
            for (let i = 0; i < segs.length; i += 2) {
              const x = segs[i]; if (!x.trim() || parseName(x)) continue;
              const k = parseKana(x);
              if (k) {
                changed = true;
                if (code) { out[i] = ''; continue; }
                if (!f) { const parts = x.trim().split(/[ \u3000]+/); f = session.fakeFor('カナ:' + kataToHira(parts[0] || ''), kataToHira(parts.slice(1).join('')), g); }
                const lead = x.match(/^\s*/)[0], trail = x.match(/\s*$/)[0];
                const two = /[ \u3000]/.test(x.trim());
                out[i] = lead + renderKana(f.seiR || '', k.style) + (f.meiR && (two || !k.sep) ? k.sep + renderKana(f.meiR, k.style) : '') + trail;
              } else { const t = repl(x); if (t !== x) { out[i] = t; changed = true; } }
            }
            if (changed) {
              let t = out.join('');
              if (code) t = t.replace(/^(?:\r\n|\r|\n)+|(?:\r\n|\r|\n)+$/g, '').replace(/(\r\n|\r|\n)(?:\r\n|\r|\n)+/g, '$1');
              setText(row, c.col, t); report.cells++;
              if (f) person.set(c.col, f);
            }
            continue;
          }
          const p = parseName(v);
          const lead = v.match(/^\s*/)[0], trail = v.match(/\s*$/)[0];
          if (p) {
            if (code) { setText(row, c.col, lead + session.codeFor(p.key) + trail); report.cells++; continue; }
            const kn = session.known.get(p.key);
            const f = session.fakeFor(p.sei, p.mei, g || (kn && kn.gender));
            setText(row, c.col, lead + f.sei + (p.mei ? p.sep + f.mei : '') + trail);
            person.set(c.col, f); report.cells++;
          } else if (LATIN_NAME_RE.test(v.trim())) {
            if (code) { session.noteRemoved(v, 'name'); setText(row, c.col, lead + session.codeFor('L:' + v.trim().toLowerCase()) + trail); }
            else setText(row, c.col, latinFake(v, session, g));
            report.cells++;
          } else {
            const t = repl(v); if (t !== v) { setText(row, c.col, t); report.textCells++; }
          }
        }
        for (const sc of seiCols) {
          const sei = text(row, sc.col).trim();
          const mc = nearest(meiCols, sc.col);
          const mei = mc ? text(row, mc.col).trim() : '';
          if ((!sei && !mei) || isNotPerson(sei + mei)) continue;
          if (code) {
            setText(row, sc.col, session.codeFor(sei + mei)); report.cells++;
            if (mc && mei) { setText(row, mc.col, ''); person.set(mc.col, null); }
            continue;
          }
          if (sei && mei) {
            const f = session.fakeFor(sei, mei, g);
            setText(row, sc.col, f.sei); setText(row, mc.col, f.mei);
            person.set(sc.col, f); person.set(mc.col, f); report.cells += 2;
          } else if (sei) { const fs = session.fakeSei(sei); setText(row, sc.col, fs.k); person.set(sc.col, { sei: fs.k, seiR: fs.r, mei: '', meiR: '' }); report.cells++; }
        }
        for (const mc of meiCols) {
          if (person.has(mc.col)) continue;
          const mei = text(row, mc.col).trim(); if (!mei || isNotPerson(mei)) continue;
          if (code) { setText(row, mc.col, session.codeFor('名:' + mei)); report.cells++; continue; }
          const gm = session.fakeMeiOnly(mei, g); setText(row, mc.col, gm.k); person.set(mc.col, { sei: '', seiR: '', mei: gm.k, meiR: gm.r }); report.cells++;
        }
        for (const c of fakeCols.filter(c => c.role === 'text' || c.role === 'none' || !ROLE_ACTIONS[c.role] || !ROLE_ACTIONS[c.role].includes('fake'))) {
          if (c.role === 'full' || c.role === 'sei' || c.role === 'mei' || /^kana/.test(c.role)) continue;
          const v = text(row, c.col); if (!v) continue;
          const t = repl(v); if (t !== v) { setText(row, c.col, t); report.textCells++; }
        }
        for (const c of fakeCols.filter(c => /^kana/.test(c.role))) {
          const v = text(row, c.col); if (!v.trim()) continue;
          if (code) { clearCell(row, c.col); report.cleared++; continue; }
          const k = parseKana(v) || { style: kanaStyle(v), sep: sepOf(v) };
          const pref = c.role === 'kanaSei' ? nameCols.filter(x => x.role !== 'mei') : c.role === 'kanaMei' ? nameCols.filter(x => x.role !== 'sei') : nameCols.filter(x => x.role !== 'mei');
          const link = nearest(pref.filter(x => person.get(x.col)), c.col, true);
          let f = link ? person.get(link.col) : null;
          if (!f) { const parts = v.trim().split(/[ \u3000]+/); f = session.fakeFor('カナ:' + kataToHira(parts[0] || ''), kataToHira(parts.slice(1).join('')), g); }
          let out;
          if (c.role === 'kanaSei') out = renderKana(f.seiR || '', k.style);
          else if (c.role === 'kanaMei') out = renderKana(f.meiR || '', k.style);
          else out = renderKana(f.seiR || '', k.style) + (f.meiR ? k.sep + renderKana(f.meiR, k.style) : '');
          setText(row, c.col, out); report.cells++;
        }
        // ダミー・市区町村まで・年代・年月まで
        for (const c of cfg.filter(c => ['dummy', 'city', 'age', 'month'].includes(c.action))) {
          const cell = getCell(row, c.col); if (!cell || cell.newRaw) continue;
          const v = text(row, c.col); if (!String(v).trim()) continue;
          const num = isNumCell(cell);
          // 番号の列の「合計」などのラベルはそのまま残す（中の名前などは、ほかのセルと同じ扱いで下の処理が置き換える）
          if (c.role === 'id' && notIdLike(v)) continue;
          if (c.action === 'dummy') {
            if (c.role === 'id') session.noteShortId(v);
            const out = c.role === 'email' ? session.dummyEmail(v) : c.role === 'phone' ? session.dummyPhone(v) : session.dummyId(v);
            if (num && /^[1-9]\d{0,14}$/.test(out)) { cell.newRaw = numCell(cell.ref, cell.s, out); row.dirty = true; }
            else setText(row, c.col, out);
            report.dummied++;
          } else if (c.action === 'month') {
            const r = monthOnly(v, num, model.date1904);
            if (!r) { clearCell(row, c.col); report.cleared++; }
            else if (r.num != null) { cell.newRaw = numCell(cell.ref, cell.s, r.num); row.dirty = true; report.generalized++; }
            else { setText(row, c.col, r.text); report.generalized++; }
          } else {
            const out = c.action === 'city' ? cityOf(v) : ageBand(v, num, model.date1904, opts.today);
            // もともと市区町村までの住所は、変えなくてよい値なので「残り」として探さない
            if (out !== stripSp(nk(v))) session.noteRemoved(v, c.role);
            if (!out) { clearCell(row, c.col); report.cleared++; }
            else { setText(row, c.col, out); report.generalized++; }
          }
        }
        for (const c of cfg.filter(c => c.action === 'clear')) {
          const cell = getCell(row, c.col); if (!cell || cell.newRaw) continue;
          if (c.role === 'id' && notIdLike(text(row, c.col))) continue;
          if (!['org', 'position', 'date', 'gender', 'none', 'text'].includes(c.role) && !(isBankName(c) && !HAS_DIGIT.test(text(row, c.col)))) { session.noteRemoved(text(row, c.col), c.role); if (c.role === 'full' && text(row, c.col).trim().length < 6) session.noteName(text(row, c.col), 'name', 'full'); }
          if (c.role === 'id') session.noteShortId(text(row, c.col));
          if (clearCell(row, c.col)) report.cleared++;
        }
      }
      // その他のセルの文字列（「そのまま」にした列と数式の結果は対象外）
      // 所属・役職・日付・性別の列は「そのまま」でも、中に書かれた電話・メール・番号などはパターンどおりに扱う（名前はそのまま）
      const kept = new Set(cfg.filter(c => c.action === 'keep' && c.detected).map(c => c.col));
      const softKept = new Set(cfg.filter(c => c.action === 'keep' && c.detected && SOFT_KEEP.includes(c.role)).map(c => c.col));
      if ((opts.otherCells && matcher) || scrub) {
        for (const row of rows) for (const c of row.cells) {
          const keptCell = row.r > sh.headerRow && kept.has(c.col);
          if (c.newRaw || (keptCell && !(scrub && softKept.has(c.col)))) continue;
          if (/<f\b/.test(c.inner)) {
            // 数式：式の中の "文字列" と、文字の計算結果（控え）を置き換える。セル参照や関数はそのまま
            const lit = t => keptCell ? scrubOnlyCat(t).t : replOther(t);
            let cat = null;
            let inner = c.inner.replace(/(<f\b[^>]*>)([^<]*)(<\/f>)/, (m, a, f, b) => { const u = unesc(f), r = mapFormula(u, lit, null); return r === u ? m : a + esc(r) + b; });
            if (c.t === 'str') inner = inner.replace(/<v>([^<]*)<\/v>/, (m, v) => { const u = unesc(v), r = keptCell ? scrubOnlyCat(u) : replOtherCat(u); if (r.t === u) return m; cat = r.cat; return '<v>' + esc(r.t) + '</v>'; });
            if (inner !== c.inner) { c.newRaw = `<c${c.attrStr}>${inner}</c>`; c.markCat = cat || 'name'; row.dirty = true; report.textCells++; }
            continue;
          }
          if (c.t === 's' || c.t === 'inlineStr') {
            const t0 = cellText(c, shared), r1 = keptCell ? scrubOnlyCat(t0) : replOtherCat(t0);
            if (t0 !== r1.t) { c.newRaw = inlineCell(c.ref, c.s, r1.t); c.markCat = r1.cat || 'name'; row.dirty = true; report.textCells++; }
          } else if (scrub && (kinds.mynumber === 'clear' || kinds.card === 'clear') && isNumCell(c)) {
            const v = cellText(c, shared);
            if (/^\d{12,19}$/.test(v) && ((kinds.mynumber === 'clear' && myNumberOk(v)) || (kinds.card === 'clear' && v.length >= 13 && luhnOk(v)))) { session.noteRemoved(v, 'number'); c.newRaw = emptyCell(c.ref, c.s); c.markCat = 'number'; row.dirty = true; report.cleared++; }
          }
        }
      }
      // 個別変更を、保存データと画面の双方に反映する
      const edits = opts.edits && opts.edits.get(sh.path);
      if (edits) for (const row of data) {
        const changes = edits.get(row.r);
        if (!changes) continue;
        for (const [col, value] of changes) {
          const old = text(row, col);
          // 名前や連絡先などの列で直した値は「残り」として探す。備考などの列では、ほかの行にもある決まり文句（3行以上）は探さず、
          // それ以外は「確認が必要」（note）として知らせる
          if (old !== value) {
            const cc = cfg.find(x => x.col === col);
            if (cc && cc.action !== 'keep' && PERSONAL.has(cc.role)) { session.noteRemoved(old, 'manual'); if (NAME_ROLES.includes(cc.role) && !HAS_DIGIT.test(old)) session.noteName(old, 'manual', cc.role); }
            else if (data.filter(r => text(r, col).trim() === old.trim()).length < 3) session.noteRemoved(old, 'note');
          }
          if (value === '') clearCell(row, col);
          else setText(row, col, value);
        }
      }
      // 行を書き戻す（色を付けるときは変えたセルのスタイルを塗り付きのものにする）
      const cfgByCol = new Map(cfg.map(c => [c.col, c]));
      let outXml = '', pos = 0;
      for (const row of rows) {
        if (!row.dirty) continue;
        if (styler) for (const c of row.cells) {
          if (!c.newRaw) continue;
          const cc = row.r > sh.headerRow ? cfgByCol.get(c.col) : null;
          const cat = c.markCat || (cc && cc.action !== 'keep' ? colCat(cc) : 'name');
          c.newRaw = restyleCell(c.newRaw, styler.style(c.s, cat, !!heads && heads.has(c.ref))); report.marked++;
        }
        row.cells.sort((a, b) => a.col - b.col);
        const body = row.cells.map(c => c.newRaw || c.raw).join('');
        outXml += xml.slice(pos, row.start) + `<row${row.open}>${body}</row>`;
        pos = row.end;
      }
      xml = outXml + xml.slice(pos);
      // ヘッダー・フッター
      if (matcher || scrub) xml = xml.replace(/<(odd|even|first)(Header|Footer)(\s[^>]*)?>([\s\S]*?)<\/\1\2>/g, (m, a, b, at, t) => { const u = unesc(t), r = hfMap(u, reps); return r === u ? m : `<${a}${b}${at || ''}>${esc(r)}</${a}${b}>`; });
      // 数式のシート参照、フィルターの条件、入力規則、条件付き書式、リンク先
      if (hasRef) { xml = replElem(xml, 'f', t => mapFormula(t, null, fixRef)); xml = replAttr(xml, /<hyperlink\b[^>]*>/g, 'location', fixRef); }
      if (matcher || scrub) {
        xml = replAttr(xml, /<(?:filter|customFilter)\b[^>]*>/g, 'val', repl);
        for (const el of ['formula1', 'formula2', 'formula', 'xm:f']) xml = replElem(xml, el, t => fixFormula(t, repl));
        for (const at of ['promptTitle', 'prompt', 'errorTitle', 'error']) xml = replAttr(xml, /<dataValidation\b[^>]*>/g, at, repl);
      } else if (hasRef) for (const el of ['formula1', 'formula2', 'formula', 'xm:f']) xml = replElem(xml, el, t => fixFormula(t, null));
      map.set(sh.path, enc(xml));
    }
    if (styler) { map.set(stylesPath, enc(styler.write())); report.markedOverFill = styler.hadFill; report.styleBase = styler.bases(); report.stylesPath = stylesPath; }
    // 共有文字列：使われなくなった元の文字列は空にする
    if (map.has(model.sharedPath)) {
      const used = new Set();
      for (const sh of model.sheets) {
        const x = dec(map.get(sh.path));
        x.replace(/<c\b([^>]*)>\s*<v>(\d+)<\/v>/g, (m, a, v) => { if (/\bt="s"/.test(a)) used.add(+v); return m; });
      }
      let i = 0;
      const sx = dec(map.get(model.sharedPath)).replace(/<si>([\s\S]*?)<\/si>|<si\/>/g, (m) => {
        const idx = i++;
        if (!used.has(idx)) return '<si><t></t></si>';
        // ふりがな（rPh）に元の値が入っていることがある
        return (matcher || scrub) && /<rPh\b/.test(m) ? m.replace(/(<rPh\b[^>]*>)([\s\S]*?)(<\/rPh>)/g, (x, a, inner, b) => a + replJoined(inner, 't', reps) + b) : m;
      });
      map.set(model.sharedPath, enc(sx));
    }
    // コメント・スレッド形式コメント・人物
    for (const [path, data] of map) {
      if (/^xl\/comments[^/]*\.xml$|^xl\/comments\/[^/]+\.xml$/.test(path)) {
        let x = dec(data).replace(/<author>[\s\S]*?<\/author>/g, '<author>作成者</author>');
        if (matcher || scrub) x = x.replace(/<comment\b[\s\S]*?<\/comment>/g, m => replJoined(m, 't', reps));
        map.set(path, enc(x));
      } else if (/^xl\/threadedComments\/.*\.xml$/.test(path) && (matcher || scrub)) {
        map.set(path, enc(dec(data).replace(/(<text>)([^<]*)(<\/text>)/g, (m, a, t, b) => a + esc(repl(unesc(t))) + b)));
      } else if (/^xl\/persons\/.*\.xml$/.test(path)) {
        let n = 0;
        map.set(path, enc(dec(data).replace(/displayName="[^"]*"/g, () => `displayName="作成者${++n}"`).replace(/userId="[^"]*"/g, 'userId=""')));
      }
    }
    // ピボットの控えに数値として入った電話番号・番号など：同じダミー（数字だけ）にする。消した値は空にする
    const numLook = new Map();
    for (const [v, kind] of session.removed) {
      const k = digitKey(v); if (kind === 'note' || k.length < (HIGH_RISK.has(kind) ? 4 : 6) || !/^[\d\s()+\-ー－−（）]+$/.test(v.normalize('NFKC'))) continue;
      numLook.set(k, () => { const d = kind === 'phone' ? digitKey(session.dummyPhone(v)) : kind === 'id' ? digitKey(session.dummyId(v)) : ''; return d ? d : null; });
    }
    // ブックのシート名・名前の定義、グラフ・図形の文字、ピボットテーブルの控え
    for (const [path, data] of map) {
      const x0 = dec(data); let x = x0;
      if (path === 'xl/workbook.xml') {
        if (renames.size) x = replAttr(x, /<sheet\b[^>]*>/g, 'name', n => renames.get(n) || n);
        x = replElem(x, 'definedName', t => fixFormula(t, (matcher || scrub) ? repl : null));
        // 名前の定義のコメントは置き換える。定義名そのものは参照が壊れるので変えず、「残っている場所」で知らせる
        if (matcher || scrub) x = replAttr(x, /<definedName\b[^>]*>/g, 'comment', repl);
      } else if (/^xl\/charts\/chart[^/]*\.xml$/i.test(path)) {
        x = replElem(x, 'c:f', t => mapFormula(t, null, fixRef));
        if (matcher || scrub) { x = replElem(x, 'c:v', repl); x = x.replace(/<a:p\b[\s\S]*?<\/a:p>/g, p => replJoined(p, 'a:t', reps)); }
      } else if (/^xl\/drawings\/drawing[^/]*\.xml$/i.test(path)) {
        if (matcher || scrub) x = x.replace(/<a:p\b[\s\S]*?<\/a:p>/g, p => replJoined(p, 'a:t', reps));
      } else if (/^xl\/pivotCache\/pivotCache(?:Definition|Records)[^/]*\.xml$/i.test(path)) {
        if (matcher || scrub) x = replAttr(x, /<s\b[^>]*>/g, 'v', repl);
        if (numLook.size) x = x.replace(/<n\b([^>]*?)\bv="([^"]*)"([^>]*)\/>/g, (m, a, v, b) => { const hit = numLook.get(digitKey(v)); if (!hit) return m; const r = hit(); return r == null ? '<m/>' : `<n${a}v="${r}"${b}/>`; });
        x = replAttr(x, /<worksheetSource\b[^>]*>/g, 'sheet', n => renames.get(n) || n);
        // 開いたときに元の表から作り直してもらう
        if (x !== x0 && /pivotCacheDefinition/i.test(path) && !/<pivotCacheDefinition\b[^>]*\brefreshOnLoad=/.test(x)) x = x.replace(/<pivotCacheDefinition\b/, '$& refreshOnLoad="1"');
      } else if (/^xl\/pivotTables\/[^/]*\.xml$/i.test(path)) {
        if (matcher || scrub) x = replAttr(x, /<item\b[^>]*>/g, 'n', repl);
      }
      if (x !== x0) map.set(path, enc(x));
    }
    cleanDocProps(map);
    dropCalcChain(map);
    dropSavedPath(map);
    return { entries: mapToEntries(entries.filter(e => map.has(e.name)), map), report };
  }

  // ---------- CSV / TSV ----------
  // CSV は Excel と同じ仕組みで判定・置き換えができるよう、1シートだけのブックに読み替える。
  // 保存するときは元と同じ文字コード（Shift_JIS / UTF-8 / UTF-16）、BOM、区切り、改行、引用符で書き戻す。
  function detectCsvEncoding(b) {
    if (b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF) return { encoding: 'utf-8', bom: true };
    if (b[0] === 0xFF && b[1] === 0xFE) return { encoding: 'utf-16le', bom: true };
    if (b[0] === 0xFE && b[1] === 0xFF) return { encoding: 'utf-16be', bom: true };
    try { new TextDecoder('utf-8', { fatal: true }).decode(b); return { encoding: 'utf-8', bom: false }; } catch (e) { /* UTF-8 ではない */ }
    return { encoding: 'shift_jis', bom: false };
  }
  function parseCsv(text, delim) {
    const rows = [];
    const n = text.length;
    let i = 0;
    while (i < n) {
      const rowStart = i, fields = [];
      let eol = '';
      for (;;) {
        const fStart = i;
        let v = '', quoted = false;
        if (text[i] === '"') {
          quoted = true; i++;
          for (;;) {
            if (i >= n) break;
            const ch = text[i];
            if (ch === '"') { if (text[i + 1] === '"') { v += '"'; i += 2; continue; } i++; break; }
            v += ch; i++;
          }
          // 閉じた引用符の後ろに区切り以外の文字があれば、そのまま値に足す（壊れたCSVへの備え）
          while (i < n && text[i] !== delim && text[i] !== '\n' && text[i] !== '\r') { v += text[i]; i++; }
        } else {
          while (i < n && text[i] !== delim && text[i] !== '\n' && text[i] !== '\r') { v += text[i]; i++; }
        }
        fields.push({ v, raw: text.slice(fStart, i), quoted });
        if (i < n && text[i] === delim) { i++; continue; }
        if (i < n && text[i] === '\r') { eol = text[i + 1] === '\n' ? '\r\n' : '\r'; i += eol.length; }
        else if (i < n && text[i] === '\n') { eol = '\n'; i++; }
        break;
      }
      rows.push({ fields, raw: text.slice(rowStart, i - eol.length), eol });
    }
    return rows;
  }
  function guessDelim(text, ext) {
    if (ext === 'tsv') return '\t';
    const first = text.replace(/"(?:[^"]|"")*"/g,'').split(/\r\n|\n|\r/, 5).join('\n');
    const tabs = (first.match(/\t/g) || []).length, commas = (first.match(/,/g) || []).length;
    return tabs > commas ? '\t' : ',';
  }
  const XML_BAD = /[\x00-\x08\x0B\x0C\x0E-\x1F]/g;
  async function loadCsv(buf, fileName) {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    const det = detectCsvEncoding(bytes);
    let text = new TextDecoder(det.encoding,{fatal:true}).decode(bytes);
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    XML_BAD.lastIndex=0;
    if (XML_BAD.test(text)) throw new Error('制御文字が入っているため、CSVとして読めませんでした');
    const ext = (String(fileName || '').match(/\.([^.]+)$/) || [, ''])[1].toLowerCase();
    const delim = guessDelim(text, ext);
    const rows = parseCsv(text, delim);
    if (!rows.length) throw new Error('中身が空のファイルです');
    const sheetName = String(fileName || 'CSV').replace(/\.[^.]+$/, '').slice(0, 31) || 'CSV';
    let sx = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>';
    rows.forEach((row, ri) => {
      const r = ri + 1;
      sx += `<row r="${r}">` + row.fields.map((f, ci) => f.v === '' ? '' : inlineCell(numToCol(ci + 1) + r, null, f.v)).join('') + '</row>';
    });
    sx += '</sheetData></worksheet>';
    const wb = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escAttr(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`;
    const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>';
    const entries = [{ name: 'xl/workbook.xml', data: enc(wb) }, { name: 'xl/_rels/workbook.xml.rels', data: enc(rels) }, { name: 'xl/worksheets/sheet1.xml', data: enc(sx) }];
    const model = await loadXlsx(entries);
    model.csv = { encoding: det.encoding, bom: det.bom, delim, rows, endsWithEol: !!rows[rows.length - 1].eol };
    return { entries, model };
  }
  // Shift_JIS（Windows の CP932）で書き出すための対応表。ブラウザの読み取り機能から作る
  let sjisTable = null;
  function sjisMap() {
    if (sjisTable) return sjisTable;
    const m = new Map();
    const td2 = new TextDecoder('shift_jis');
    for (let b = 0xA1; b <= 0xDF; b++) m.set(td2.decode(new Uint8Array([b])), [b]);
    const leads = []; for (let b = 0x81; b <= 0x9F; b++) leads.push(b); for (let b = 0xE0; b <= 0xFC; b++) leads.push(b);
    for (const l of leads) for (let t = 0x40; t <= 0xFC; t++) {
      if (t === 0x7F) continue;
      const ch = td2.decode(new Uint8Array([l, t]));
      if (ch.length === 1 && ch !== '\uFFFD' && !m.has(ch)) m.set(ch, [l, t]);
    }
    return (sjisTable = m);
  }
  function encodeText(text, encoding, bom) {
    if (encoding === 'utf-8') { const body = te.encode(text); if (!bom) return { bytes: body, bad: 0 }; const o = new Uint8Array(body.length + 3); o.set([0xEF, 0xBB, 0xBF]); o.set(body, 3); return { bytes: o, bad: 0 }; }
    if (encoding === 'utf-16le' || encoding === 'utf-16be') {
      const le = encoding === 'utf-16le', o = new Uint8Array(text.length * 2 + (bom ? 2 : 0)); let p = 0;
      if (bom) { o[p++] = le ? 0xFF : 0xFE; o[p++] = le ? 0xFE : 0xFF; }
      for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); if (le) { o[p++] = c & 255; o[p++] = c >> 8; } else { o[p++] = c >> 8; o[p++] = c & 255; } }
      return { bytes: o, bad: 0 };
    }
    const m = sjisMap(), out = []; let bad = 0;
    for (const ch of text) {
      const c = ch.codePointAt(0);
      if (c < 0x80) { out.push(c); continue; }
      const b = m.get(ch);
      if (b) out.push(...b); else { out.push(0x3F); bad++; }
    }
    return { bytes: Uint8Array.from(out), bad };
  }
  const csvQuote = (v, delim) => '"' + v.replace(/"/g, '""') + '"';
  // 置き換えたシートを元のCSVの形で書き戻す。変わっていない行・値は元の書き方のまま
  function writeCsv(outEntries, model) {
    const info = model.csv;
    const sh = model.sheets[0];
    const e = outEntries.find(x => x.name === sh.path);
    const rows = parseSheet(dec(e.data));
    const byRow = new Map(rows.map(r => [r.r, new Map(r.cells.map(c => [c.col, cellText(c, model.shared)]))]));
    let text = '', changedRows = 0;
    info.rows.forEach((row, ri) => {
      const cells = byRow.get(ri + 1) || new Map();
      const width = Math.max(row.fields.length, ...[...cells.keys()].filter(k => cells.get(k) !== '').map(k => k));
      const parts = []; let changed = false;
      for (let ci = 0; ci < width; ci++) {
        const f = row.fields[ci] || { v: '', raw: '', quoted: false };
        const nv = cells.has(ci + 1) ? cells.get(ci + 1) : '';
        if (nv === f.v) { parts.push(f.raw); continue; }
        changed = true;
        const need = f.quoted || nv.includes(info.delim) || /["\r\n]/.test(nv);
        parts.push(need ? csvQuote(nv, info.delim) : nv);
      }
      if (changed) changedRows++;
      text += (changed ? parts.join(info.delim) : row.raw) + row.eol;
    });
    const r = encodeText(text, info.encoding, info.bom);
    return { bytes: r.bytes, unencodable: r.bad, changedRows };
  }
  const CSV_ENCODING_LABEL = { 'utf-8': 'UTF-8', 'utf-16le': 'UTF-16', 'utf-16be': 'UTF-16', shift_jis: 'Shift_JIS' };

  // 色付きで作った Excel の出力から色だけを外す（文字は同じまま。元の styles.xml とスタイル番号に戻す）
  function unmarkXlsx(outEntries, srcEntries, report) {
    if (!report || !report.styleBase || !report.styleBase.size) return outEntries;
    const map = entriesToMap(outEntries), src = entriesToMap(srcEntries), base = report.styleBase;
    if (!src.has(report.stylesPath)) throw Error('元の書式情報が見つからないため、色を外せませんでした。');
    map.set(report.stylesPath, src.get(report.stylesPath));
    for (const [path, data] of map) {
      if (!/^xl\/worksheets\/[^/]+\.xml$/i.test(path)) continue;
      const x = dec(data);
      const y = x.replace(/<c\b[^>]*>/g, tag => tag.replace(/(\ss=")(\d+)"/, (m, a, n) => base.has(+n) ? a + base.get(+n) + '"' : m));
      if (y !== x) map.set(path, enc(y));
    }
    return mapToEntries(outEntries, map);
  }
  // 読み込んだ全ファイルの名前を、名前の順に先に偽名へ割り当てる（読み込み順で結果が変わらないように）
  function primeNames(session, names) {
    const list = [...(names || session.known)].filter(([k, p]) => k && (p.sei || p.mei)).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
    for (const [key, p] of list) {
      if (session.nameStyle === 'code') session.codeFor(key);
      else if (p.mei) session.fakeFor(p.sei, p.mei, p.gender);
      else session.fakeSei(p.sei);
    }
    session.countSharedFakes();
  }
  // Word の名前候補（名簿・手がかり・辞書・手入力）。除外したものも一覧には残す
  function wordCandidates(entries, session, opts = {}) {
    const before = docxPlainText(loadDocx(entries));
    const options = { honorOnly: opts.honorOnly !== false, surnames: opts.surnames !== false };
    const list = groupCandidates(findCandidates(before, session, options)).map(g => ({ key: g.key, sei: g.sei, mei: g.mei, kind: g.kind, count: g.count }));
    if (opts.names) for (const [key, p] of opts.names) if (!list.some(c => c.key === key)) list.push({ key, sei: p.sei, mei: p.mei, kind: 'manual', count: 0 });
    return list;
  }

  // ---------- 画面の「要確認」と手入力の付け替え ----------
  // 個人の情報ではない、空欄の代わりの書き方
  const BLANK_WORD = /^(?:なし|無し|無|未定|不明|未登録|未設定|未記入|該当なし|[-ー‐―−~～*.・\/]+|n\/a|none)$/i;
  // 置き換えの対象なのに値が変わらなかったセルを、人に確かめてもらう必要があるか。
  // filled：その列で値の入っている行の数（1行だけだと入れ替えができない）
  function unchangedNeedsCheck(col, value, filled) {
    const v = nk(value);
    if (!v || col.action === 'keep' || BLANK_WORD.test(v)) return false;
    if (NAME_ROLES.includes(col.role) && isNotPerson(v)) return false; // 「合計」「未定」など
    if (NAME_ROLES.includes(col.role) && numberOnly(v)) return false;  // 名前の列にある件数などの計算結果（数字だけ）
    if (col.role === 'id' && notIdLike(v)) return false;               // 番号の列にある「合計」などのラベル
    if (col.action === 'shuffle') return filled < 2;  // 入れ替えた結果が同じ値になるのは普通のこと
    if (col.action === 'month') return false;         // もともと月初の日付
    if (col.action === 'city') return cityOf(v) !== stripSp(v); // もともと市区町村まで
    return true;
  }
  // ファイルを1件取り消したときに、手入力（キーは ファイル/シート/行/列）の番号を詰める
  function editsWithoutFile(changes, removed) {
    const out = new Map();
    for (const [id, value] of changes) {
      const [f, ...rest] = id.split('/');
      if (+f !== removed) out.set([+f > removed ? +f - 1 : +f, ...rest].join('/'), value);
    }
    return out;
  }

  // ---------- Word ----------
  const WORD_PART_RE = /^word\/(document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/;
  const PART_LABEL = n => /document/.test(n) ? '本文' : /header/.test(n) ? 'ヘッダー' : /footer/.test(n) ? 'フッター' : /footnotes/.test(n) ? '脚注' : /endnotes/.test(n) ? '文末脚注' : 'コメント';
  // 段落単位で w:t をまとめる
  function wordSegments(xml) {
    const re = /<w:(t|delText)(\s[^>]*)?>([^<]*)<\/w:\1>|<w:(?:t|delText)(?:\s[^>]*)?\/>|<w:p(?=[\s>\/])[^>]*>|<\/w:p>|<w:(?:tab|br|cr)\b[^>]*\/>/g;
    const segs = []; let cur = [], sep = 'p';
    let m;
    while ((m = re.exec(xml))) {
      if (m[1]) { if (!cur.length) cur.joinPrev = sep === 'br'; cur.push({ start: m.index, end: m.index + m[0].length, tag: m[1], attr: m[2] || '', text: unesc(m[3]) }); sep = ''; }
      else if (/^<w:(t|delText)/.test(m[0])) { /* 空の w:t */ }
      else {
        if (cur.length) segs.push(cur); cur = [];
        // 同じ段落の中の手動改行（br・cr）だけは、名前がまたがっていないかを調べるためにしるしを付ける
        sep = /^<w:(?:br|cr)\b/.test(m[0]) ? (sep === 'p' || sep === 'tab' ? sep : 'br') : /^<w:tab\b/.test(m[0]) ? (sep === 'p' ? 'p' : 'tab') : 'p';
      }
    }
    if (cur.length) segs.push(cur);
    return segs;
  }
  function loadDocx(entries) {
    const parts = entries.filter(e => WORD_PART_RE.test(e.name)).sort((a, b) => (a.name === 'word/document.xml' ? -1 : b.name === 'word/document.xml' ? 1 : a.name.localeCompare(b.name)));
    if (!parts.length) throw new Error('Word（docx）として読めませんでした');
    const blocks = [];
    for (const p of parts) {
      const segs = wordSegments(dec(p.data));
      const texts = segs.map(s => s.map(n => n.text).join('')).filter(t => t.trim());
      if (texts.length) blocks.push({ label: PART_LABEL(p.name), path: p.name, texts });
    }
    const warnings = [];
    if (entries.some(e => /^word\/embeddings\//.test(e.name))) warnings.push('埋め込みファイル（Excel等）があります。中身は置き換えません。');
    if (entries.some(e => /^word\/media\//.test(e.name))) warnings.push('画像があります。画像の中の文字は置き換えません。');
    return { type: 'docx', blocks, warnings };
  }
  function docxPlainText(model) {
    return model.blocks.map(b => `【${b.label}】\n` + b.texts.join('\n')).join('\n\n');
  }
  // ---------- 残っていないかの確認 ----------
  // 氏名の列で直した・消した名前（短いものも含む）を、NFKC でそろえた文章の中から探す。
  // 英字・カタカナ・ひらがなは、同じ種類の文字が前後に続くとき（Alex と Alexander、ジョン と ジョンソン）は別の言葉とみなす。
  // はっきり一致するものは hard、言葉や地名と見分けにくいものは soft にする
  const NAME_TITLE_END = /(?<=.)(?:さん|さま|様|氏|殿|くん|ちゃん)$/;
  const NAME_BLANK = /^(?:n\/?a|tb[ad]|none|null|nil|unknown|total|test|name|x+)$/i;
  const NAME_CALL = /^[ ]?(?:さん|さま|様|氏|殿|君|くん|ちゃん|先生)/;
  const HIRA_AFTER = /^(?:さん|さま|くん|ちゃん|の|が|は|を|に|と|も|へ|や|から|より|まで|です|だ)/;
  const ALPHA = /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}]/u, HAN = new RegExp(`[${K}]`), KATA = /[ァ-ヺー]/, HIRA = /[ぁ-ゖ]/;
  function nameFinder(v, { kind, role }) {
    const text = v.normalize('NFKC').trim(), parts = text.split(/[ ・=]+/).filter(Boolean), flat = parts.join('');
    const len = [...flat].length, han = HAN.test(flat), alpha = ALPHA.test(flat), first = flat[0], last = flat[flat.length - 1];
    if (!len || (len < 2 && !han)) return null;
    const re = new RegExp(parts.map(escRe).join('[ \\t・=]*'), alpha ? 'gi' : 'g');
    const given = role === 'sei' || role === 'mei';
    // 返り値：'hard' / 'soft' / ''（別の言葉の一部）
    const judge = (s, a, b, exact) => {
      const before = s.slice(0, a), prev = s[a - 1] || '', next = s[b] || '', after = s.slice(b, b + 5), call = NAME_CALL.test(after);
      let level = 'hard';
      if (alpha && s.slice(a, b) !== text && s.slice(a, b).replace(/[ \t・=]+/g, '') !== flat) {
        // 大文字・小文字だけが違うもの（Mark と mark など）は、普通の単語や関数名のこともある
        if (exact || /^\s*\(/.test(s.slice(b))) return '';
        level = 'soft';
      }
      if (len >= 6) return level;
      if (ALPHA.test(first) && /[\p{L}\p{M}\d_]$/u.test(before) && (ALPHA.test(prev) || /[\p{M}\d_]/u.test(prev))) return '';
      if (ALPHA.test(last) && (ALPHA.test(next) || /[\p{M}\d_]/u.test(next))) return '';
      if ((KATA.test(first) && KATA.test(prev)) || (KATA.test(last) && KATA.test(next))) return '';
      if (HIRA.test(last) && HIRA.test(next) && !HIRA_AFTER.test(after)) return '';
      if (HIRA.test(first) && HIRA.test(prev)) { if (!/[はがのをにとへもや]/.test(prev)) return ''; level = 'soft'; }
      if (len < 2) return call && !HAN.test(prev) ? 'soft' : '';
      if (han) { if ((HAN.test(first) && HAN.test(prev)) || (HAN.test(last) && HAN.test(next) && !call) || (len < 3 && !call)) level = 'soft'; }
      else if (!alpha && ![...flat].some(c => KATA.test(c)) && HIRA.test(first) && (len < 3 || given) && !call) level = 'soft';
      else if (alpha && len < 3 && flat === flat.toUpperCase()) level = 'soft'; // 「MK」のような略語
      return level;
    };
    return { key: stripSp(v), src: re.source, kana: hiraToKata(flat), kind, name: kind === 'name' ? v : '', find: (s, exact) => {
      const out = []; for (const m of s.matchAll(re)) { const level = judge(s, m.index, m.index + m[0].length, exact); if (level) out.push([m.index, m.index + m[0].length, level]); } return out;
    } };
  }
  // 置き換えたはずの元の値が、出力の中に残っていないかを探す。
  // 返り値: [{path, where, sheet, cell, col, kept, kind, name, count}]
  //   where：人が読める場所（「名簿」シート H3、グラフ、ピボットテーブルの控え など）
  //   kind が 'name' 以外（電話など）のときは name に元の値を入れない
  // ctx.model（読み込んだときのモデル）があれば、シート名と列名・列の扱いを添える
  function leakScan(entries, session, ignore, ctx) {
    const look = new Map(); // 空白を除いた文字列 -> {kind, name}
    const pats = [];
    for (const [k, p] of session.known) if (p.mei && k.length >= 2 && !(ignore && ignore.has(k))) { look.set(k, { kind: 'name', name: p.sei + ' ' + p.mei }); pats.push(escRe(p.sei) + '[ \\u3000]*' + escRe(p.mei)); }
    for (const [k, f] of session.persons) {
      if (!f.mei || k.startsWith('カナ:') || k.startsWith('L:') || k.length < 2 || look.has(k) || (ignore && ignore.has(k))) continue;
      const p = splitBySurname(k); look.set(k, { kind: 'name', name: p.mei ? p.sei + ' ' + p.mei : k });
      pats.push(p.mei ? escRe(p.sei) + '[ \\u3000]*' + escRe(p.mei) : escRe(k));
    }
    const numInfo = new Map(); // ピボットの控えの数値用：前の0を除いた数字 -> {kind}
    // 数字だけの値（電話・番号・暗証番号など）は全角・半角をそろえた文字で探す（numPats）。英字を含む値と名前はそのまま探す（pats）
    const numPats = [], labelKeys = []; // labelKeys：画面に出す場所の名前を伏せるかどうかの判定用（前後の文字によらず含まれていれば伏せる）
    // 番号の重要度は空白・ハイフンを除いた長さで決める。パスワードなどは別に照合する。
    const ids = new Map(), byName = new Map();
    const registerId = v => {
      const key = idKey(v);
      if (key.length >= 4) ids.set(key, { kind: 'id', name: '', soft: key.length < 6 });
    };
    for (const [v, kind] of session.removed) {
      if (kind === 'id' && isId(v)) {
        registerId(v);
        const dk = digitKey(v);
        if (dk.length >= 6 && isNumeric(v)) numInfo.set(dk, { kind, name: '' });
        continue;
      }
      const num = isNumeric(v), key = num ? foldNum(stripSp(v)) : stripSp(v), min = HIGH_RISK.has(kind) ? 4 : 6;
      // 氏名の列で直した値は、短いものと合わせて下の nameFinder で調べる
      if (kind === 'manual' && session.nameLeft.has(v)) { if (!look.has(key)) { labelKeys.push([key, num]); byName.set(key, { kind, name: '' }); } continue; }
      if (key.length < min || look.has(key)) continue;
      look.set(key, kind === 'note' ? { kind: 'manual', name: '', soft: true } : { kind, name: kind === 'name' ? v : '' });
      if (kind !== 'name' && kind !== 'note') labelKeys.push([key, num]);
      // 短い値（暗証番号など）は、前後が英数字でない一致だけを数える
      const body = escRe(num ? foldNum(v) : v);
      const left = num && kind === 'secret'
        ? '(?:(?<![0-9A-Za-zＡ-Ｚａ-ｚ])|(?<=[PpＰｐ][IiＩｉ][NnＮｎ]))'
        : '(?<![0-9０-９A-Za-zＡ-Ｚａ-ｚ])';
      (num ? numPats : pats).push(key.length < 6 ? left + body + '(?![0-9０-９A-Za-zＡ-Ｚａ-ｚ])' : body);
      const dk = digitKey(v); if (kind !== 'note' && dk.length >= min && /^[\d\s()+\-ー－−（）]+$/.test(v.normalize('NFKC'))) numInfo.set(dk, { kind, name: '' });
    }
    // 番号の列で分かっている短い番号：前後が数字でない一致を「確認が必要」（soft）として数える（「ID48261」のように英字が付いていても数える）
    for (const v of session.shortIds || []) {
      if (!look.has(foldNum(stripSp(v)))) registerId(v);
    }
    // 名簿にある名字だけの記載（「田中に確認」など）。地名や会社名のこともあるので「確認が必要」（soft）にする。
    // 1文字の名字と、偽名として使っている名字は、見分けられないので数えない
    const fakeSei = new Set([...session.seiMap.values()].map(f => f.k)), seiSet = new Set();
    for (const [k, p] of session.known) if (p.sei && p.sei.length >= 2 && !fakeSei.has(p.sei) && !(ignore && (ignore.has(k) || ignore.has(p.sei)))) seiSet.add(p.sei);
    const seiPats = [...seiSet].map(escRe);
    // 氏名の列で直した・消した名前。名簿の名前として上で探しているものは除く
    const finders = [...session.nameLeft].filter(([v]) => !look.has(stripSp(v)) && !seiSet.has(stripSp(v))).map(([v, i]) => nameFinder(v, i)).filter(Boolean);
    const anyName = []; for (let i = 0; i < finders.length; i += 300) anyName.push(new RegExp(finders.slice(i, i + 300).map(f => f.src).join('|'), 'i')); // どれも含まない文字を先に外す
    const kanaOfName = new Map(finders.map(f => [f.kana, f.key]));
    // フリガナの列の読みが、ほかの場所に書かれているもの。偽名の読みと同じものは数えない
    const fakeKana = new Set([...session.persons.values()].map(f => hiraToKata((f.seiR || '') + (f.meiR || ''))));
    const kanaKeys = new Map([...session.kana].filter(([k]) => !fakeKana.has(k) && !look.has(k))); // 上で探す値と同じものは二重に数えない
    const kanaMax = Math.max(0, ...[...kanaKeys.keys()].map(k => k.length));
    // ctx.honor：名前を置き換える設定のとき、敬称の前などに残った名前らしい文字も「確認が必要」（soft）で知らせる
    const leftNames = ctx && ctx.honor ? makeLeftNameFinder(session, ignore) : null;
    if (!pats.length && !numPats.length && !ids.size && !seiPats.length && !kanaKeys.size && !finders.length && !leftNames) return [];
    const compile = list => {
      list.sort((a, b) => b.length - a.length);
      const out = [];
      for (let i = 0; i < list.length; i += 300) {
        const body = list.slice(i, i + 300).join('|');
        out.push(new RegExp(body, 'g'));
      }
      return out;
    };
    const res = compile(pats), resN = compile(numPats), resS = compile(seiPats);
    const matchIds = ids.size ? makeIdMatcher(ids.keys()) : null;
    const hits = new Map();
    // 文字の部分と、属性値（フィルターの条件・シート名・ピボットの控えなど）を別々に調べる
    const plain = x => unesc(x.replace(/<[^>]+>/g, ''));
    const attrText = x => { const a = []; x.replace(/<[^>]+>/g, t => { t.replace(/="([^"]*)"/g, (m, v) => { a.push(unesc(v)); return m; }); return t; }); return a.join('\n'); };
    const addHit = (loc, info, key) => {
      const id = loc.path + '\u0000' + loc.where + '\u0000' + key;
      const h = hits.get(id) || Object.assign({ kind: info.kind, name: info.name, count: 0 }, info.soft ? { soft: true } : {}, info.part === 'honor' ? { honor: true } : {}, loc);
      h.count++; hits.set(id, h);
    };
    // 作った偽名・ダミーの一部が、たまたま元の名前や番号と同じになったものは残りとして数えない（偽名全体が元の名前と同じときは数える）
    const fakePats = [];
    for (const f of session.persons.values()) if (f.mei) fakePats.push(escRe(f.sei) + '[ \\u3000]*' + escRe(f.mei));
    for (const [k, d] of session.dummy) if (/^[pie]:/.test(k) && d) fakePats.push(escRe(String(d)));
    fakePats.sort((a, b) => b.length - a.length);
    const fakeRes = [];
    for (let i = 0; i < fakePats.length; i += 300) fakeRes.push(new RegExp(fakePats.slice(i, i + 300).join('|'), 'gi'));
    const fakeSpans = text => {
      const sp = [];
      for (const re of fakeRes) { re.lastIndex = 0; let m; while ((m = re.exec(text))) { if (!m[0]) { re.lastIndex++; continue; } sp.push([m.index, m.index + m[0].length]); } }
      return sp;
    };
    const add1 = (loc, text, list) => {
      let spans = null;
      for (const re of list) {
        re.lastIndex = 0; let m;
        while ((m = re.exec(text))) {
          if (!m[0]) { re.lastIndex++; continue; }
          const key = stripSp(m[0]), info = look.get(key); if (!info) continue;
          const a = m.index, b = a + m[0].length;
          if (fakeRes.length) {
            spans = spans || fakeSpans(text);
            if (spans.some(([s, e]) => s <= a && b <= e && (s < a || b < e))) continue;
          }
          addHit(loc, info, key);
        }
      }
    };
    // セル・シート名・段落など、場所によらず同じ条件で番号を調べる。
    const addId = (loc, text) => {
      let spans = null;
      matchIds(foldWide(text), (key, a, b) => {
        if (fakeRes.length) {
          spans = spans || fakeSpans(text);
          if (spans.some(([s, e]) => s <= a && b <= e && (s < a || b < e))) return;
        }
        addHit(loc, ids.get(key), key);
      });
    };
    const addSei = (loc, text) => {
      let full = null;
      for (const re of resS) for (const m of text.matchAll(re)) {
        const a = m.index, b = a + m[0].length;
        // 姓と名がそろった形で残っているものは、上の名前の確認で数えている
        if (!full) { full = fakeRes.length ? fakeSpans(text) : []; for (const r of res) for (const x of text.matchAll(r)) full.push([x.index, x.index + x[0].length]); }
        if (!full.some(([s, e]) => s <= a && b <= e)) addHit(loc, { kind: 'name', name: m[0], soft: true, part: 'sei' }, 's:' + m[0]);
      }
    };
    // 書式や部品の設定（フォント名など）は、短い名前と同じ文字があっても残りではない
    const NOT_CONTENT = /(?:^|\/)(?:_rels|theme|printerSettings)\/|\.rels$|styles[^/]*\.xml$|fontTable\.xml$|\[Content_Types\]\.xml$|^docProps\/app\.xml$/i;
    const addNames = (loc, text, attr) => {
      if (NOT_CONTENT.test(loc.path) || (attr && loc.cell)) return;
      const s = text.normalize('NFKC'); let spans = null;
      if (!anyName.some(re => re.test(s))) return;
      for (const f of finders) for (const [a, b, level] of f.find(s, attr)) {
        if (fakeRes.length) { spans = spans || fakeSpans(s); if (spans.some(([x, y]) => x <= a && b <= y && (x < a || b < y))) continue; }
        addHit(loc, Object.assign({ kind: f.kind, name: f.name }, level === 'soft' ? { soft: true } : {}), level === 'soft' ? 'm:' + f.key : f.key);
      }
    };
    const hitAt = (loc, key) => hits.has(loc.path + '\u0000' + loc.where + '\u0000' + key);
    const addKana = (loc, text) => {
      // 姓と名の間の空白は、半角・全角・いくつでも同じとみなす（NFKC で全角の空白は半角になる）
      for (const m of kataOf(text).matchAll(/[ァ-ヺー]+(?: +[ァ-ヺー]+)*/g)) {
        const run = stripSp(m[0]);
        for (let i = 0; i + 4 <= run.length; i++) for (let n = Math.min(kanaMax, run.length - i); n >= 4; n--) {
          const k = run.slice(i, i + n); if (!kanaKeys.has(k)) continue;
          const same = kanaOfName.get(k); if (same && (hitAt(loc, same) || hitAt(loc, 'm:' + same))) { i += n - 1; break; } // 手で直した値として数えている
          addHit(loc, { kind: 'name', name: kanaKeys.get(k), soft: true }, 'k:' + k); i += n - 1; break;
        }
      }
    };
    const kataOf = s => hiraToKata(s.normalize('NFKC'));
    // seg：段落などの切れ目を改行にした文字（読みや短い名前を、切れ目をまたいでつなげないため）。attr：属性値
    const add = (loc, text, seg = text, attr = false) => {
      if (!text) return;
      if (finders.length) addNames(loc, seg, attr);
      if (res.length) add1(loc, text, res);
      if (resS.length) addSei(loc, text);
      if (kanaKeys.size) addKana(loc, seg);
      if (leftNames && !attr && !loc.kept && !loc.phon && !NOT_CONTENT.test(loc.path)) for (const n of leftNames(seg)) addHit(loc, { kind: 'name', name: n, soft: true, part: 'honor' }, 'h:' + stripSp(n));
      if (!HAS_DIGIT.test(text)) return;
      if (resN.length) add1(loc, foldNum(text), resN);
      if (matchIds) addId(loc, text);
    };
    const addNum = (loc, x) => { if (numInfo.size) x.replace(/<n\b[^>]*?\bv="([^"]*)"/g, (m, v) => { const info = numInfo.get(digitKey(v)); if (info) addHit(loc, info, 'n:' + digitKey(v)); return m; }); };
    const cut = x => x.replace(/<\/(?:a:p|c:v|c:f|c:pt|text|comment|formula[12]?|xm:f|calculatedColumnFormula|totalsRowFormula|oddHeader|oddFooter|evenHeader|evenFooter|firstHeader|firstFooter)>/g, '$&\n');
    const scan = (loc, x) => { add(loc, plain(x), plain(cut(x))); add(loc, attrText(x), undefined, true); };
    // 画面に出す場所の名前に、電話番号などの元の値が入らないようにする（名前は出してよい）
    const tmp = new Session(() => 0.5);
    const allKinds = {}; for (const k of TEXT_KINDS) if (k !== 'name') allKinds[k] = 'clear';
    // 見出しやシート名はセルごとに何度も調べるので、結果を覚えておく（この呼び出しの中だけ）
    const riskyMemo = new Map();
    const risky = s => {
      if (!s) return false;
      if (riskyMemo.has(s)) return riskyMemo.get(s);
      const r = riskyNow(s); riskyMemo.set(s, r); return r;
    };
    const riskyNow = s => {
      // 番号などが含まれていれば、前後に英字があっても伏せる（全角・半角の違いも見る）
      const ss = stripSp(s), fs = foldNum(ss);
      if (ids.size && HAS_DIGIT.test(ss)) {
        const label = idKey(ss);
        for (const key of ids.keys()) if (label.includes(key)) return true;
      }
      if (labelKeys.some(([k, num]) => (num ? fs : ss).includes(k))) return true;
      for (const re of res) { re.lastIndex = 0; let m; while ((m = re.exec(s))) { if (!m[0]) { re.lastIndex++; continue; } const i = look.get(stripSp(m[0])); if (i && i.kind !== 'name') return true; } }
      return scrubReps(s, tmp, allKinds, {}).length > 0;
    };
    const map = entriesToMap(entries);
    // シートの場所 -> シート名（読み込んだときの名前を優先）と順番
    const sheetName = new Map(), sheetOrder = new Map();
    const wb = map.get('xl/workbook.xml');
    if (wb) {
      const rels = {};
      if (map.has('xl/_rels/workbook.xml.rels')) dec(map.get('xl/_rels/workbook.xml.rels')).replace(/<Relationship\b([^>]*)\/?>/g, (m, a) => { const o = attrs(a); rels[o.Id] = relsTarget('xl/', o.Target); return m; });
      let n = 0;
      dec(wb).replace(/<sheet\b([^>]*)\/?>/g, (m, a) => { const o = attrs(a); if (rels[o['r:id']]) { sheetName.set(rels[o['r:id']], unesc(o.name || '')); sheetOrder.set(rels[o['r:id']], n); } n++; return m; });
    }
    const model = ctx && ctx.model;
    if (model && model.sheets) model.sheets.forEach((sh, i) => { sheetName.set(sh.path, sh.name); sheetOrder.set(sh.path, i); });
    const sheetLabel = path => { const n = sheetName.get(path), i = sheetOrder.has(path) ? sheetOrder.get(path) : 0; return n && !risky(n) ? `「${n}」シート` : `${i + 1}枚目のシート`; };
    // コメントの部品 -> どのシートのものか
    const commentSheet = new Map();
    for (const [path, data] of map) {
      const m = /^xl\/worksheets\/_rels\/([^/]+)\.rels$/.exec(path); if (!m) continue;
      dec(data).replace(/<Relationship\b([^>]*)\/?>/g, (x, a) => { const o = attrs(a); if (/comments/i.test(o.Type || '')) commentSheet.set(relsTarget('xl/worksheets/', o.Target), 'xl/worksheets/' + m[1]); return x; });
    }
    const sharedPath = (model && model.sharedPath) || 'xl/sharedStrings.xml';
    const shared = map.has(sharedPath) ? parseShared(dec(map.get(sharedPath))) : [];
    const usedShared = new Set();
    const colInfo = (path, col, row) => {
      const sh = model && model.sheets && model.sheets.find(x => x.path === path);
      if (sh && row <= (sh.headerRow || 0)) return { col: '', kept: false };
      const c = sh && sh.columns && sh.columns.find(x => x.col === col);
      return c ? { col: c.header && !risky(c.header) ? c.header : numToCol(col) + '列', kept: c.action === 'keep' && !!c.detected } : { col: '', kept: false };
    };
    const hfPlain = m => plain(m.replace(/<(odd|even|first)(Header|Footer)(?:\s[^>]*)?>([\s\S]*?)<\/\1\2>/g, (x, a, b, t) => esc(hfText(unesc(t))) + '\n'));
    const SHEET_AREAS = [
      [/<autoFilter\b[^>]*\/>|<autoFilter\b[\s\S]*?<\/autoFilter>/g, 'フィルターの条件'],
      [/<dataValidations\b[\s\S]*?<\/dataValidations>/g, '入力規則（ドロップダウンのリストなど）'],
      [/<(?:x14:)?conditionalFormatting\b[\s\S]*?<\/(?:x14:)?conditionalFormatting>/g, '条件付き書式'],
      [/<headerFooter\b[^>]*\/>|<headerFooter\b[\s\S]*?<\/headerFooter>/g, 'ヘッダー・フッター', hfPlain],
      [/<hyperlinks\b[\s\S]*?<\/hyperlinks>/g, 'リンク'],
    ];
    for (const [path, data] of map) {
      if (!/\.(xml|rels|vml)$/i.test(path)) continue;
      let x = dec(data);
      if (sheetName.has(path) && /<worksheet\b/.test(x)) {
        const slabel = sheetLabel(path), base = { path, sheetPath: path, sheet: slabel, order: sheetOrder.has(path) ? sheetOrder.get(path) : 99 };
        for (const row of parseSheet(x)) for (const c of row.cells) {
          let t = '', si = null;
          if (c.t === 's') { const m = /<v>(\d+)<\/v>/.exec(c.inner); if (m) { usedShared.add(+m[1]); si = shared[+m[1]] || {}; t = si.text || ''; } }
          else t = plain(c.inner.replace(/<f\b[^>]*\/>|<rPh\b[\s\S]*?<\/rPh>/g, ''));
          const seg = /<\/f>/.test(c.inner) ? plain(c.inner.replace(/<\/f>/g, '$&\n')) : t; // 数式と計算結果は分けて見る
          const ci = colInfo(path, c.col, row.r);
          const loc = Object.assign({}, base, { cell: c.ref, row: row.r, colNo: c.col, col: ci.col, kept: ci.kept, where: `${slabel} ${c.ref}` + (ci.col ? `（${ci.col}${ci.kept ? '・そのままにした列' : ''}）` : '') });
          add(loc, t, seg); add(loc, attrText(c.raw), undefined, true);
          // ふりがな（rPh）
          const phon = si ? si.phon : (/<rPh\b/.test(c.inner) ? (c.inner.match(/<rPh\b[\s\S]*?<\/rPh>/g) || []).map(textOfT).join('\n') : '');
          if (phon) add(Object.assign({}, loc, { where: loc.where + ' のふりがな', phon: true }), phon);
        }
        x = x.replace(/<sheetData\b[^>]*\/>|<sheetData\b[\s\S]*?<\/sheetData>/, '');
        for (const [re, label, textOf] of SHEET_AREAS) x = x.replace(re, m => { const loc = Object.assign({}, base, { row: 1e9, area: label, where: `${slabel}の${label}` }); if (textOf) { add(loc, textOf(m)); add(loc, attrText(m), undefined, true); } else scan(loc, m); return ''; });
        scan(Object.assign({}, base, { row: 1e9, area: '設定', where: `${slabel}の設定` }), x);
        continue;
      }
      if (path === sharedPath) continue; // セルから調べる（使われていないものは後で）
      if (path === 'xl/workbook.xml') {
        // シート名は1枚ずつ調べ、場所は「N枚目のシートの名前」と出す。番号は英字が続いていても（「ID48261」など）残りとして数える
        x = x.replace(/<sheets\b[\s\S]*?<\/sheets>/, m => {
          let n = 0;
          m.replace(/<sheet\b([^>]*)\/?>/g, (t, a) => {
            const name = unesc(attrs(a).name || ''), loc = { path, where: `${n + 1}枚目のシートの名前`, area: 'シート名', sheetIndex: n, order: -1 }; n++;
            add(loc, name);
            const ss = stripSp(name), fs = foldNum(ss);
            for (const [k, num] of labelKeys) if ((num ? fs : ss).includes(k) && !hits.has(loc.path + '\u0000' + loc.where + '\u0000' + k)) addHit(loc, look.get(k) || byName.get(k), k);
            return t;
          });
          scan({ path, where: 'シート名', area: 'シート名', order: -1 }, m.replace(/\sname="[^"]*"/g, ''));
          return '';
        });
        let dn = 0;
        x = x.replace(/<definedName\b[^>]*>[^<]*<\/definedName>|<definedName\b[^>]*\/>/g, m => { dn++; scan({ path, where: `名前の定義（${dn}件目）`, area: '名前の定義', defIndex: dn, order: 100 }, m); return ''; });
        scan({ path, where: 'ブックの設定', order: 100 }, x);
        continue;
      }
      if (/^xl\/comments[^/]*\.xml$|^xl\/comments\/[^/]+\.xml$|^xl\/threadedComments\//.test(path)) {
        const sp = commentSheet.get(path), slabel = sp ? sheetLabel(sp) : '';
        x.replace(/<(comment|threadedComment)\b([^>]*)>([\s\S]*?)<\/\1>/g, (m, tag, a) => { const ref = attrs(a).ref || ''; scan({ path, sheetPath: sp || '', sheet: slabel, cell: ref, row: +(ref.replace(/\D+/g, '') || 0), colNo: colToNum(ref.replace(/\d+/g, '') || 'A'), comment: true, order: sp && sheetOrder.has(sp) ? sheetOrder.get(sp) : 99, where: (slabel ? `${slabel} ` : '') + `${ref} のコメント` }, m); return ''; });
        continue;
      }
      let where;
      if (WORD_PART_RE.test(path)) where = PART_LABEL(path);
      else if (/\/charts?\//i.test(path)) where = 'グラフ';
      else if (/\/drawings\/|\/diagrams\//i.test(path)) where = '図形・テキストボックス';
      else if (/pivotCache/i.test(path)) where = 'ピボットテーブルの控え';
      else if (/pivotTable/i.test(path)) where = 'ピボットテーブル';
      else if (/\/tables\//i.test(path)) where = 'テーブルの設定';
      else if (/^docProps\//i.test(path)) where = '文書の情報（作成者など）';
      else if (/^customXml\//i.test(path)) where = '付属のデータ（customXml）';
      else if (/^xl\/externalLinks\//i.test(path)) where = '他のファイルへのリンクの控え';
      else if (/^word\//i.test(path)) where = 'Wordの内部データ（' + path.replace(/^word\//, '') + '）';
      else where = '内部データ（' + path + '）';
      if (WORD_PART_RE.test(path)) {
        // Word は段落ごとに調べる。前後の文は出さない（電話番号などが一緒に見えてしまうため）
        let n = 0;
        const rest = x.replace(/<w:p\b[\s\S]*?<\/w:p>/g, m => { n++; const loc = { path, where: `${where}・第${n}段落`, area: where, para: n, order: 200 }; add(loc, plain(m.replace(/<w:tab\/>/g, ' '))); add(loc, attrText(m), undefined, true); return '\u0000' + n + '\u0001'; });
        // 段落の中にテキストボックスがあると、その後ろの文は上の区切りから外れるので、続けて調べる
        for (const m of rest.matchAll(/\u0000(\d+)\u0001([^\u0000]*)/g)) { const t = plain(m[2].replace(/<w:tab\/>/g, ' ')); if (t.trim()) add({ path, where: `${where}・第${m[1]}段落のテキストボックスの後ろ`, area: where, para: +m[1], order: 200 }, t); }
        continue;
      }
      scan({ path, where, area: where, order: 150 }, x);
      if (/pivotCache/i.test(path)) addNum({ path, where, area: where, order: 150 }, x);
    }
    // セルで使われていない共有文字列（通常は空にしてある）
    shared.forEach((s, i) => { if (!usedShared.has(i) && (s.text || s.phon)) add({ path: sharedPath, where: 'セルで使われていない文字列の控え', order: 150 }, s.text + '\n' + (s.phon || '')); });
    return [...hits.values()].sort((a, b) => (a.order - b.order) || ((a.row || 0) - (b.row || 0)) || ((a.colNo || 0) - (b.colNo || 0)) || ((a.para || 0) - (b.para || 0)));
  }

  // HYPERLINK フィールドだけを通常の表示文字に戻す。命令が複数runに分割される場合もある。
  function flattenWordLinks(xml, warnings) {
    if (!/<w:(?:fldSimple|fldChar|(?:delI|i)nstrText)\b/.test(xml)) return xml;
    const stack = [], remove = [];
    const tokens = /<w:fldSimple\b[^>]*>|<\/w:fldSimple>|<w:fldChar\b[^>]*?(?:\/>|>[\s\S]*?<\/w:fldChar>)|<w:(instrText|delInstrText)\b[^>]*?(?:\/>|>([^<]*)<\/w:\1>)/g;
    function finishField(f) {
      if (/^\s*HYPERLINK\b/i.test(f.code)) remove.push(...f.tags);
    }
    for (const m of xml.matchAll(tokens)) {
      const raw = m[0], type = /\bw:fldCharType=["'](\w+)["']/.exec(raw)?.[1];
      const tag = [m.index, m.index + raw.length];
      if (raw.startsWith('<w:fldSimple')) {
        const code = unesc(/\bw:instr=(["'])(.*?)\1/.exec(raw)?.[2] || '');
        const f = { code, tags: [tag] };
        if (raw.endsWith('/>')) finishField(f); else stack.push(f);
      } else if (type === 'begin') {
        stack.push({ code: '', tags: [tag] });
      } else if (m[1]) {
        const code = unesc(m[2] || ''), f = stack.at(-1);
        if (f) { f.tags.push(tag); f.code += code; }
        else finishField({ code, tags: [tag] });
      } else if (stack.length) {
        stack.at(-1).tags.push(tag);
        if (type === 'end' || raw === '</w:fldSimple>') finishField(stack.pop());
      }
    }
    if (remove.length) {
      let pos = 0, result = '';
      for (const [a, b] of remove.sort((x, y) => x[0] - y[0])) {
        result += xml.slice(pos, a); pos = b;
      }
      xml = result + xml.slice(pos);
      warnings.add('Wordのリンク用フィールドを解除しました。リンクの表示文字は残ります。');
    }
    if (/<w:(?:fldSimple|fldChar|instrText|delInstrText)\b/.test(xml))
      warnings.add('Wordのフィールド命令が残っています。参照先や更新後に表示される内容を確認してください。');
    return xml;
  }

  // rPr に蛍光ペン（w:highlight）を入れる。並び順の決まりに合わせて u などより前に置く
  const RPR_AFTER_HL = ['u', 'effect', 'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath', 'rPrChange'];
  function withHighlight(rPr, color) {
    const hl = `<w:highlight w:val="${color}"/>`;
    if (!rPr || /^<w:rPr\s*\/>$/.test(rPr)) return `<w:rPr>${hl}</w:rPr>`;
    const open = /^<w:rPr\b[^>]*>/.exec(rPr)[0];
    let inner = rPr.slice(open.length, -'</w:rPr>'.length);
    // 変更履歴の中（rPrChange）は触らない
    const ch = inner.search(/<w:rPrChange\b/);
    let head = ch < 0 ? inner : inner.slice(0, ch); const tail = ch < 0 ? '' : inner.slice(ch);
    head = head.replace(/<w:highlight\b[^>]*\/>/g, '');
    const m = new RegExp(`<w:(?:${RPR_AFTER_HL.join('|')})\\b`).exec(head);
    head = m ? head.slice(0, m.index) + hl + head.slice(m.index) : head + hl;
    return open + head + tail + '</w:rPr>';
  }
  // 置き換えた部分だけを別の run に分けて蛍光ペンを付ける。前後の文字は元の書式のまま
  function splitRunForMark(xml, at, pieces, tEl, onMark) {
    const plain = pieces.map(p => p.t).join('');
    if (!pieces.some(p => p.cat && p.t)) return tEl(plain);
    const runStart = Math.max(xml.lastIndexOf('<w:r>', at), xml.lastIndexOf('<w:r ', at));
    if (runStart < 0 || xml.lastIndexOf('</w:r>', at) > runStart) return tEl(plain);
    const between = xml.slice(runStart, at);
    const a = between.search(/<w:rPr\b/);
    let rPr = '';
    if (a >= 0) {
      const selfClose = /^<w:rPr\s*\/>/.exec(between.slice(a));
      rPr = selfClose ? selfClose[0] : between.slice(a, between.lastIndexOf('</w:rPr>') + '</w:rPr>'.length);
    }
    let out = '';
    for (const p of pieces) {
      if (!p.t) continue;
      if (p.cat) { out += `</w:r><w:r>${withHighlight(rPr, MARK_CATS[p.cat].hl)}` + tEl(p.t) + `</w:r><w:r>${rPr}`; onMark(); }
      else out += tEl(p.t);
    }
    return out;
  }

  // 検出は部品ごとの全文で行い、文字位置を元のXMLノードに戻す。改行・タブ・runは維持。
  function convertWord(entries, session, opts = {}) {
    const model = loadDocx(entries), before = docxPlainText(model);
    const warnings = new Set(model.warnings), map = entriesToMap(entries);
    if (!map.has('word/document.xml') || !before.trim()) throw Error('Wordの本文を読み取れませんでした。');
    const options = { honorOnly: opts.honorOnly !== false, surnames: opts.surnames !== false };
    const names = new Map(session.known);
    for (const g of groupCandidates(findCandidates(before, session, options))) {
      if (!names.has(g.key)) names.set(g.key, g);
    }
    if (opts.names) for (const [key, p] of opts.names) names.set(key, p);
    if (opts.exclude) for (const key of opts.exclude) names.delete(key);
    for (const p of names.values()) session.addReal(p.sei, p.mei);
    const matcher = opts.kinds?.name === 'keep' ? null : buildMatcher(names, options);
    const ranges = [];
    let count = 0, marked = 0, projected = '';
    for (const [path, bytes] of map) {
      if (!/^word\/.*\.xml$/.test(path)) continue;
      const raw = dec(bytes);
      let xml = raw.replace(/\b(w(?:15)?:author)=(["']).*?\2/g, '$1="作成者"')
                   .replace(/\b(w:initials|w15:userId)=(["']).*?\2/g, '$1=""');
      if (WORD_PART_RE.test(path)) {
        xml = flattenWordLinks(xml, warnings);
        if (/<w:(?:delText|del|ins|moveFrom|moveTo)\b/.test(xml))
          warnings.add('変更履歴があります。削除された文章や履歴内の情報も確認してください。');
        if (/<a:t\b|<w:altChunk\b|<w:dataBinding\b/.test(xml))
          warnings.add('図形の文字や外部データと連動する項目など、確認対象外の内容があります。');
      }
      if (raw !== xml) map.set(path, enc(xml));
    }

    for (const block of model.blocks) {
      const xml = dec(map.get(block.path)), nodes = [];
      let text = '';
      const brAt = []; // 手動改行の位置（text の中の '\n'）
      for (const seg of wordSegments(xml)) {
        if (text.length) { if (seg.joinPrev) brAt.push(text.length); text += '\n'; }
        for (const node of seg) {
          if (!node.text) continue;
          nodes.push({ ...node, from: text.length, to: text.length + node.text.length });
          text += node.text;
        }
      }
      let reps = findReplacements(text, matcher, session, opts);
      // 手動改行をまたぐ名前（「山」改行「田 太郎」など）も、残っていないかの確認と同じように置き換える
      if (matcher && brAt.length) {
        const brSet = new Set(brAt);
        let joined = '', map2 = [];
        for (let i = 0; i < text.length; i++) { if (brSet.has(i)) continue; map2.push(i); joined += text[i]; }
        map2.push(text.length);
        const extra = findReplacements(joined, matcher, session, { kinds: null })
          .map(r => ({ ...r, from: map2[r.from], to: map2[r.to - 1] + 1 }))
          .filter(r => brAt.some(b => b > r.from && b < r.to))
          .map(r => ({ ...r, real: text.slice(r.from, r.to) }));
        if (extra.length) reps = mergeReps(reps.concat(extra));
      }
      count += reps.length;
      let pos = 0, ri = 0, result = '';
      for (const node of nodes) {
        while (ri < reps.length && reps[ri].to <= node.from) ri++;
        if (ri === reps.length || reps[ri].from >= node.to) continue;
        const pieces = [];
        let cursor = node.from;
        for (let k = ri; k < reps.length && reps[k].from < node.to; k++) {
          const r = reps[k], start = Math.max(r.from, node.from), stop = Math.min(r.to, node.to);
          pieces.push({ t: text.slice(cursor, start) });
          // 姓と名の書式が異なる場合など、複数のrunにまたがる置換も元の書式に配分する。
          const chars = [...r.rep];
          const at = offset => Math.round((offset - r.from) * chars.length / (r.to - r.from));
          const piece = r.real.includes('\n') ? (start === r.from ? r.rep : '') : chars.slice(at(start), at(stop)).join('');
          pieces.push({ t: piece, cat: markCatOf(r.kind) });
          cursor = stop;
        }
        pieces.push({ t: text.slice(cursor, node.to) });
        const attrs = /xml:space\s*=/.test(node.attr) ? node.attr : node.attr + ' xml:space="preserve"';
        const tEl = t => '<w:' + node.tag + attrs + '>' + esc(t) + '</w:' + node.tag + '>';
        result += xml.slice(pos, node.start) + (opts.mark && node.tag === 't' ? splitRunForMark(xml, node.start, pieces, tEl, () => marked++) : tEl(pieces.map(p => p.t).join('')));
        pos = node.end;
      }
      if (pos) map.set(block.path, enc(result + xml.slice(pos)));
      projected += (projected ? '\n\n' : '') + '【' + block.label + '】\n';
      let last = 0;
      for (const r of reps) {
        projected += text.slice(last, r.from);
        ranges.push({ from: projected.length, to: projected.length + r.rep.length, kind: r.kind });
        projected += r.rep;
        last = r.to;
      }
      projected += text.slice(last);
    }
    // 本文に貼ったグラフの文字の控え・SmartArt の文字も置き換える
    const replW = t => applyReps(t, findReplacements(t, matcher, session, opts));
    for (const [path, data] of map) {
      const x0 = dec(data); let x = x0;
      if (/^word\/charts\/chart[^/]*\.xml$/i.test(path)) { x = replElem(x, 'c:v', replW); x = replElem(x, 'a:t', replW); }
      else if (/^word\/diagrams\/[^/]*\.xml$/i.test(path)) x = replElem(x, 'a:t', replW);
      if (x !== x0) map.set(path, enc(x));
    }
    cleanDocProps(map);
    const output = mapToEntries(entries, map);
    const after = docxPlainText(loadDocx(output));
    // 空段落の省略などで位置が一致しない場合でも、保存物から再抽出した文字列を優先する。
    if (after !== projected) ranges.length = 0;
    return { entries: output, before, after, count, marked, warnings: [...warnings], ranges };
  }

  // フォルダのパス（C:\Users\名前\…、\\サーバー\共有\…、file:///…）らしい文字
  const LOCAL_TARGET = /^(?:file:|[a-z]:[\\/]|\\\\|\/\/)/i;
  const PATH_LIKE = /file:\/\/|(?:^|[^A-Za-z0-9])[A-Za-z]:\\{1,2}[^\\\/:*?"<>|\r\n]+\\|(?:^|[^\\\w])\\\\[\w.-]+\\[^\\\s"<>]/;
  const baseName = p => String(p).split(/[\\/]+/).filter(Boolean).pop() || 'file';
  // Word 文書に残る「ファイルの場所」を消す。作った人のユーザー名やフォルダ名が入るため。
  // ・テンプレートの場所（attachedTemplate）と、差し込み印刷のデータファイルの設定は、関連付けごと外す
  // ・リンクした図などの外部ファイルは、フォルダを消してファイル名だけにする（図の枠は残す）
  // ・場所が入った文書の変数（docVar）と、フィールドの式の中のフォルダも消す
  function dropWordPaths(parts) {
    if (!parts.has('word/document.xml')) return 0;
    let n = 0;
    const gone = new Set();
    const edit = (path, fn) => { const x0 = dec(parts.get(path)), x = fn(x0); if (x !== x0) parts.set(path, enc(x)); };
    for (const path of [...parts.keys()]) {
      if (!/^word\/(?:.*\/)?_rels\/[^/]+\.rels$/i.test(path)) continue;
      const dir = path.replace(/_rels\/[^/]+$/i, '');
      edit(path, x => x.replace(/<Relationship\b[^>]*?(?:\/>|>\s*<\/Relationship>)/g, tag => {
        const a = attrs(tag), type = a.Type || '', external = /^external$/i.test(a.TargetMode || '');
        if (/\/attachedTemplate$/i.test(type)) { n++; return ''; }
        if (/\/(?:mailMergeSource|mailMergeHeaderSource|recipientData)$/i.test(type)) { if (!external) gone.add(relsTarget(dir, a.Target || '')); return ''; }
        if (!external || /\/hyperlink$/i.test(type)) return tag;
        const raw = (/\bTarget="([^"]*)"/.exec(tag) || [, ''])[1];
        if (!LOCAL_TARGET.test(raw) || !/[\\/]/.test(raw.replace(/^(?:file:)?[\\/]*/i, ''))) return tag;
        n++; return tag.replace(/\bTarget="[^"]*"/, `Target="${baseName(raw)}"`);
      }));
    }
    for (const path of [...parts.keys()]) {
      if (/^word\/settings\.xml$/i.test(path)) edit(path, x => x
        .replace(/<w:attachedTemplate\b[^>]*?(?:\/>|>\s*<\/w:attachedTemplate>)/g, '')
        .replace(/<w:mailMerge\b[^>]*>[\s\S]*?<\/w:mailMerge>/g, () => { n++; return ''; })
        .replace(/<w:docVar\b[^>]*?(?:\/>|>\s*<\/w:docVar>)/g, tag => PATH_LIKE.test(attrs(tag)['w:val'] || '') ? (n++, '') : tag)
        .replace(/<w:docVars\b[^>]*>\s*<\/w:docVars>/g, ''));
      // フィールドの式（INCLUDEPICTURE "C:\\Users\\…\\図.png" など）：フォルダを消してファイル名だけにする
      if (!/^word\/[^/]+\.xml$/i.test(path)) continue;
      const strip = (s, q) => s
        .replace(new RegExp(q + '((?:file:/+)?(?:[A-Za-z]:[\\\\/]|\\\\\\\\)[^"<>|\\r\\n]*?)' + q, 'g'), (m, p) => { n++; return q + baseName(p) + q; })
        .replace(/(^|[\s=])((?:file:\/+)?(?:[A-Za-z]:[\\/]|\\\\)[^\s"<>|&]+)/g, (m, pre, p) => { n++; return pre + baseName(p); });
      edit(path, x => /<w:instrText\b|<w:fldSimple\b/.test(x) ? x
        .replace(/(<w:instrText\b[^>]*>)([^<]*)(<\/w:instrText>)/g, (m, a, t, b) => PATH_LIKE.test(t) || LOCAL_TARGET.test(t.trim().replace(/^[A-Z]+\s+(?:&quot;|")?/, '')) ? a + strip(strip(t, '"'), '&quot;') + b : m)
        .replace(/(<w:fldSimple\b[^>]*\bw:instr=")([^"]*)(")/g, (m, a, t, b) => PATH_LIKE.test(t) ? a + strip(t, '&quot;') + b : m) : x);
    }
    if (gone.size) {
      for (const path of gone) { parts.delete(path); parts.delete(path.replace(/([^/]+)$/, '_rels/$1.rels')); }
      const ct = '[Content_Types].xml';
      if (parts.has(ct)) edit(ct, x => x.replace(/<Override\b[^>]*?(?:\/>|>\s*<\/Override>)/g, tag => gone.has((attrs(tag).PartName || '').replace(/^\//, '')) ? '' : tag));
    }
    return n;
  }

  // Excel のブックに残る「ファイルの場所」と、ピボットテーブルを最後に更新した人の名前を消す。
  // ・リンクした画像・ほかのブックへのリンクなどは、フォルダを消してファイル名だけにする。Excel は同じドライブのブックを
  //   「/Users/名前/…」、近くのフォルダを「架空課/別冊.xlsx」のように書くので、ウェブの場所以外はどの書き方も対象にする
  // ・ピボットの控えの refreshedBy には、Office のユーザー名が入る（省略できる項目なので外す）
  function dropExcelTraces(parts) {
    let paths = 0, users = 0;
    if (!parts.has('xl/workbook.xml')) return { paths, users };
    for (const path of [...parts.keys()]) {
      const rels = /^xl\/(?:.*\/)?_rels\/[^/]+\.rels$/i.test(path);
      if (!rels && !/^xl\/pivotCache\/[^/]+\.xml$/i.test(path)) continue;
      const x0 = dec(parts.get(path));
      const x = rels ? x0.replace(/<Relationship\b[^>]*?(?:\/>|>\s*<\/Relationship>)/g, tag => {
        const a = attrs(tag);
        if (!/^external$/i.test(a.TargetMode || '') || /\/hyperlink$/i.test(a.Type || '')) return tag;
        const raw = (/\bTarget="([^"]*)"/.exec(tag) || [, ''])[1];
        if (/^(?!file:)[a-z][a-z0-9+.-]+:/i.test(raw) || !/[\\/]/.test(raw)) return tag;
        paths++; return tag.replace(/\bTarget="[^"]*"/, () => `Target="${baseName(raw)}"`);
      }) : x0.replace(/<pivotCacheDefinition\b[^>]*>/, tag => tag.replace(/\srefreshedBy=(?:"[^"]*"|'[^']*')/, () => { users++; return ''; }));
      if (x !== x0) parts.set(path, enc(x));
    }
    return { paths, users };
  }

  // Office 共通。表示文字を変換した後で、リンクと文書プロパティを処理する。
  function cleanOfficeParts(entries) {
    const parts = entriesToMap(entries);
    if (parts.size !== entries.length) throw Error('同じ名前の部品が重複しているため、保存できません。');
    const warnings = new Set(), notes = [];
    const excel = dropExcelTraces(parts), paths = dropWordPaths(parts) + excel.paths;
    if (excel.users) notes.push('ピボットテーブルを最後に更新した人の名前を ' + excel.users + ' 件削除しました。');
    if (paths) notes.push('テンプレートやリンク先など、ファイルの場所（フォルダのパス）の記録を ' + paths + ' 件削除しました。');
    const parser = new DOMParser(), writer = new XMLSerializer();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const props = new Set(['docProps/core.xml', 'docProps/app.xml', 'docProps/custom.xml']);
    const read = path => {
      const xml = decoder.decode(parts.get(path));
      if (/<!DOCTYPE/i.test(xml)) throw Error('未対応のXML宣言があるため、保存できません。');
      const doc = parser.parseFromString(xml, 'application/xml');
      if (doc.getElementsByTagNameNS('*', 'parsererror').length) {
        throw Error('リンクまたは文書情報の構造を読み取れないため、保存できません。');
      }
      return doc;
    };
    const write = (path, doc) => parts.set(path, enc(writer.serializeToString(doc)));

    // リンク先だけ消すと参照切れになる。参照元からも外し、Word の表示部分は残す。
    function unlink(source, ids) {
      if (!source || !parts.has(source)) return;
      const doc = read(source);
      for (const el of Array.from(doc.getElementsByTagName('*'))) {
        const rel = Array.from(el.attributes).find(a =>
          /\/relationships$/i.test(a.namespaceURI || '') && ids.has(a.value));
        if (!rel) continue;
        if (el.localName === 'hyperlink' && /wordprocessingml/.test(el.namespaceURI || '')) {
          el.replaceWith(...Array.from(el.childNodes));
        } else if (el.localName === 'hyperlink' && /spreadsheetml/.test(el.namespaceURI || '')) {
          const group = el.parentElement;
          el.remove();
          if (group?.localName === 'hyperlinks' && !group.childElementCount) group.remove();
        } else if (['hlinkClick', 'hlinkHover', 'hlinkMouseOver'].includes(el.localName)) {
          el.remove();
        } else {
          throw Error('対応していないリンク形式があります。元のファイルのコピーからリンクを外してください。');
        }
      }
      write(source, doc);
    }

    let removed = 0;
    for (const path of parts.keys()) {
      if (!/\.rels$/i.test(path)) continue;
      const doc = read(path), ids = new Set();
      for (const rel of Array.from(doc.documentElement.children)) {
        const type = rel.getAttribute('Type') || '', target = rel.getAttribute('Target') || '';
        const external = /^external$/i.test(rel.getAttribute('TargetMode') || '') ||
          /^(?:[a-z][a-z0-9+.-]*:|\/\/|\\\\)/i.test(target);
        if (!external) {
          if (path === '_rels/.rels' && /\/(?:core|custom|extended)-properties$/i.test(type)) {
            props.add(relsTarget('', target));
          }
          continue;
        }
        if (!/\/hyperlink$/i.test(type)) {
          warnings.add('外部ファイルやウェブへの参照が残っています。参照先と接続設定を確認してください。');
          continue;
        }
        const id = rel.getAttribute('Id');
        if (!id) throw Error('外部リンクの識別情報がないため、保存できません。');
        ids.add(id);
        rel.remove();
        removed++;
      }
      if (!ids.size) continue;
      const m = /^(.*\/)?_rels\/([^/]*)\.rels$/i.exec(path);
      if (!m) throw Error('外部リンクの参照元を確認できないため、保存できません。');
      unlink((m[1] || '') + m[2], ids);
      write(path, doc);
    }
    if (removed) notes.push('外部ハイパーリンクの参照先を ' + removed + ' 件削除しました。');

    // 部品とルート要素を残すことで、パッケージ内の関連付けを維持する。
    let cleaned = false;
    for (const path of props) {
      if (!parts.has(path)) continue;
      const doc = read(path);
      if (!['coreProperties', 'Properties'].includes(doc.documentElement.localName)) {
        throw Error('文書プロパティを確認できないため、保存できません。');
      }
      doc.documentElement.replaceChildren();
      write(path, doc);
      cleaned = true;
    }
    if (cleaned) notes.push('作成者・タイトル・ユーザー設定などの文書プロパティを削除しました。');

    const checks = [
      [/^xl\/workbook\.xml$/i, 'シート名に名前が入っていれば置き換えています（31文字を超えるなどで変えられないときは残ります）。非表示シートも含め、シート名を確認してください。'],
      [/\/(?:drawings|charts|diagrams)\//i, '図形やグラフの文字、代替テキストを確認してください。'],
      [/\/media\/|^docProps\/thumbnail\./i, '画像やサムネイルの内容は置き換えていません。'],
      [/\/(?:embeddings|activeX)\/|vbaProject\.bin$/i, '埋め込みファイルやプログラムの中身は置き換えていません。'],
      [/^xl\/(?:pivotCache\/|externalLinks\/|connections\.xml|queryTables\/|tables\/)/i, '集計・テーブル・外部データの設定や控えに元の値が残る場合があります。'],
      [/\/(?:threadedComments|comments|persons|people)(?:\d*\.xml|\/)/i, 'コメント本文や投稿者情報に置き換え漏れがないか確認してください。'],
      [/^customXml\//i, '文書に付属する独自のXMLデータは置き換えていません。'],
      [/^_xmlsignatures\//i, '編集により元の電子署名が無効になる場合があります。']
    ];
    const names = Array.from(parts.keys());
    for (const [pattern, message] of checks) if (names.some(path => pattern.test(path))) warnings.add(message);
    // 消しきれなかったフォルダのパスが残っていれば知らせる（本文に書かれたパス、Excel の外部リンクなど）
    if (names.some(path => /\.(?:xml|rels|vml)$/i.test(path) && PATH_LIKE.test(dec(parts.get(path))))) {
      warnings.add('ファイルの場所（C:\\Users\\… のようなフォルダのパス）が残っています。ユーザー名などが含まれていないか確認してください。');
    }
    return { entries: mapToEntries(entries.filter(e => parts.has(e.name)), parts), warnings: [...warnings], notes };
  }

  return {
    SURNAMES, MALE, FEMALE, Session, parseName, splitBySurname, parseKana, renderKana, kanaStyle,
    buildMatcher, findReplacements, replaceText, findCandidates, groupCandidates,
    makeLeftNameFinder, unzip, zip, crc32, loadXlsx, reanalyzeSheet, cellText, collectXlsxNames, riskyText, reserveOriginals, dropReservedClashes, processXlsx,
    loadDocx, docxPlainText, leakScan, dec, enc,
    loadCsv, writeCsv, parseCsv, detectCsvEncoding, encodeText, CSV_ENCODING_LABEL,
    RULE_KEYS, RULE_LABEL, DEFAULT_RULES, setRules, getRules, sanitizeRules, headerRole, kwTest,
    isEmail, isPhone, isPostal, isAddress, isCard, isMyNumber, isSecretValue, myNumberOk, luhnOk,
    scrubText, cityOf, ageBand, toRomaji, latinFake, parseDateValue,
    MARK_CATS, markCatOf, parseSheet, applyReps, convertWord, cleanOfficeParts, unmarkXlsx, primeNames, wordCandidates, unchangedNeedsCheck, editsWithoutFile,
    TEXT_KINDS, TEXT_ACTIONS, TEXT_KIND_LABEL, textKindsFor, kindsForLevel, sanitizeKinds, findReplacements, guessHeaderRow,
    PRESETS, ROLE_ACTIONS, presetAction, applyPreset, presetFromModels, sanitizePreset,
  };
})();
if (typeof module !== 'undefined') module.exports = PZ;
