"""テスト用の架空データ（xlsx / docx）を作る。

ここに出てくる名前・所属・番号はすべて架空です。実在の人物・団体とは関係ありません。
使い方: python3 tests/make_fixtures.py   （openpyxl と python-docx が必要）
"""
import pathlib

import docx
import openpyxl
from docx.oxml.ns import qn
from docx.oxml import parse_xml
from openpyxl.comments import Comment

OUT = pathlib.Path(__file__).parent / "fixtures"
OUT.mkdir(exist_ok=True)


def make_xlsx():
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "名簿"
    ws["A1"] = "2026年度 社員名簿（架空データ）"
    ws.append(["No", "所属", "氏名", "フリガナ", "性別", "役職", "内線", "備考"])
    rows = [
        (1, "総務課", "山田 太郎", "ヤマダ タロウ", "男", "課長", 1001, "鈴木 花子さんと同じ班"),
        (2, "総務課", "鈴木　花子", "スズキ　ハナコ", "女", "係長", 1002, "山田課長の補佐"),
        (3, "企画課", "高橋一郎", "タカハシイチロウ", "男", "担当", 2001, ""),
        (4, "企画課", "田中 美咲", "タナカ ミサキ", "女", "主任", 2002, "高橋さんと同じ班"),
        (5, "情報課", "伊藤 健太", "イトウ ケンタ", "男", "スタッフ", 3001, "なし"),
        (6, "情報課", "渡辺 恵子", "ワタナベ ケイコ", "女", "リーダー", 3002, "青葉市在住"),
    ]
    for r in rows:
        ws.append(list(r))
    ws["C3"].comment = Comment("山田 太郎さんに確認済み", "架空 記入者")
    ws.oddHeader.center.text = "作成：伊藤 健太"

    ws2 = wb.create_sheet("研修")
    ws2.append(["姓", "名", "セイ", "メイ", "研修名", "講師", "受講日"])
    ws2.append(["山田", "太郎", "ﾔﾏﾀﾞ", "ﾀﾛｳ", "情報セキュリティ研修", "中村 誠", "2026-05-10"])
    ws2.append(["鈴木", "花子", "ｽｽﾞｷ", "ﾊﾅｺ", "情報セキュリティ研修", "中村 誠", "2026-05-10"])
    ws2.append(["小林", "直樹", "ｺﾊﾞﾔｼ", "ﾅｵｷ", "ビジネス文書研修", "加藤 陽子", "2026-06-02"])

    ws3 = wb.create_sheet("集計")
    ws3.append(["区分", "件数"])
    ws3.append(["研修", "=COUNTA(研修!A2:A10)"])

    wb.properties.creator = "架空 作成者"
    wb.properties.lastModifiedBy = "架空 更新者"
    wb.save(OUT / "sample_roster.xlsx")


def make_docx():
    d = docx.Document()
    d.core_properties.author = "架空 作成者"
    d.core_properties.last_modified_by = "架空 更新者"
    d.sections[0].header.paragraphs[0].text = "担当：渡辺 恵子（内線3002）"
    d.sections[0].footer.paragraphs[0].text = "総務課 山田"
    d.add_heading("打合せ記録（架空）", level=1)
    d.add_paragraph("日時：2026年5月10日　出席者：山田 太郎、鈴木花子、佐々木 翔")
    p = d.add_paragraph("")
    # 名前が複数の run に分かれている例（山 / 田太 / 郎）
    for t in ["本件は", "山", "田太", "郎", "課長から説明があった。"]:
        p.add_run(t)
    d.add_paragraph("高橋さんより、次回は森本 由紀様にも声をかけるとの提案があった。")
    d.add_paragraph("会場は中山道沿いの貸会議室。総務課長が出席する。")
    d.add_paragraph("担当者：田中 美咲")
    t = d.add_table(rows=3, cols=2)
    t.cell(0, 0).text = "役割"
    t.cell(0, 1).text = "氏名"
    t.cell(1, 0).text = "司会"
    t.cell(1, 1).text = "伊藤 健太"
    t.cell(2, 0).text = "記録"
    t.cell(2, 1).text = "小林直樹"
    para = d.add_paragraph("詳細は別紙のとおり。")
    d.add_comment(para.runs[0], text="鈴木 花子さんに確認済み", author="架空 校閲者", initials="KK")
    # テキストボックス（VML 版のみの簡易なもの）
    tb = d.add_paragraph()
    tb._p.append(parse_xml(
        '<w:r xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
        'xmlns:v="urn:schemas-microsoft-com:vml"><w:pict><v:shape style="width:200pt;height:40pt">'
        '<v:textbox><w:txbxContent><w:p><w:r><w:t>連絡先：小林 直樹</w:t></w:r></w:p>'
        '</w:txbxContent></v:textbox></v:shape></w:pict></w:r>'))
    d.save(OUT / "sample_report.docx")


def make_monthly_xlsx():
    """同じ形のシートが何枚もある台帳（月別の当番表など）。"""
    wb = openpyxl.Workbook()
    people = [("山田 太郎", "総務課"), ("鈴木 花子", "総務課"), ("田中 美咲", "企画課"), ("伊藤 健太", "情報課")]
    for i, month in enumerate(["4月", "5月", "6月", "7月", "8月"]):
        ws = wb.active if i == 0 else wb.create_sheet()
        ws.title = month
        ws.append(["日付", "当番", "所属", "備考"])
        for d in range(1, 5):
            name, dept = people[(i + d) % len(people)]
            ws.append([f"{month}{d}日", name, dept, "交代あり" if d == 2 else ""])
    wb.properties.creator = "架空 作成者"
    wb.save(OUT / "sample_monthly.xlsx")


def my_number(first11):
    """架空のマイナンバー（12桁目の検査用数字だけ正しく計算した、意味のない番号）。"""
    s = sum(int(first11[10 - (n - 1)]) * (n + 1 if n <= 6 else n - 5) for n in range(1, 12))
    r = s % 11
    return first11 + str(0 if r <= 1 else 11 - r)


def make_pii_xlsx():
    """電話・メール・住所・マイナンバーなどが入った台帳（すべて架空）。"""
    import datetime
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "社員台帳"
    ws.append(["社員番号", "氏名", "フリガナ", "性別", "生年月日", "郵便番号", "住所", "電話番号", "メールアドレス",
               "マイナンバー", "口座番号", "パスワード", "所属", "役職", "採用日", "備考"])
    rows = [
        ("A1001", "山田 太郎", "ヤマダ タロウ", "男", datetime.date(1985, 4, 2), "123-0001", "架空県青葉市本町1-2-3",
         "090-1234-5678", "taro.yamada@example.com", my_number("12345678901"), "1234567", "Passw0rd!", "総務課", "課長",
         datetime.date(2010, 4, 1), "連絡は 090-1234-5678 か taro.yamada@example.com へ"),
        ("A1002", "鈴木 花子", "スズキ ハナコ", "女", datetime.date(1992, 11, 30), "124-0002", "架空県若葉市浜町2-3-4",
         "080-2345-6789", "hanako.suzuki@example.com", my_number("23456789012"), "2345678", "hanako#2026", "企画課", "係長",
         datetime.date(2015, 4, 1), "カード 4111 1111 1111 1111 は社用"),
        ("A1003", "田中 美咲", "タナカ ミサキ", "女", datetime.date(2001, 1, 15), "125-0003", "架空県青葉市本町1-1",
         "090-0123-4567", "misaki.tanaka@example.com", my_number("34567890123"), "3456789", "misaki_pw", "情報課", "担当",
         datetime.date(2023, 10, 1), "API key: sk-ExampleKey1234567890abcdefXYZ を共有"),
    ]
    for r in rows:
        ws.append(list(r))
    for row in ws.iter_rows(min_row=2, min_col=5, max_col=5):
        for c in row:
            c.number_format = "yyyy/mm/dd"
    ws2 = wb.create_sheet("Staff")
    ws2.append(["Employee ID", "Name", "Email", "Phone", "Address", "Password", "Department"])
    ws2.append([20001, "Taro Yamada", "taro@example.org", "080-9876-5432", "架空県桜台市旭町1-1", "s3cret-pass", "Sales"])
    ws2.append([20002, "SUZUKI Hanako", "hanako@example.org", "090-8765-4321", "架空県緑川市栄町2-2", "another-pass", "IT"])
    # 見出しがなくても中身で分かる列
    ws3 = wb.create_sheet("見出しなし")
    ws3.append(["項目1", "項目2", "項目3"])
    ws3.append(["a@example.net", "080-0111-2222", "ABC"])
    ws3.append(["b@example.net", "080-0333-4444", "DEF"])
    ws3.append(["c@example.net", "080-0555-6666", "GHI"])
    wb.properties.creator = "架空 作成者"
    wb.save(OUT / "sample_pii.xlsx")


def make_messy_xlsx():
    """きれいな表になっていないシート（注意書きの下に表、注意書きだけ、日付が月初でない列）。"""
    import datetime
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "注意書きつき"
    ws["A1"] = "※この表は回覧用です。提出前に担当者の確認を受けてください。"
    ws["A2"] = "※記入例は削除すること。"
    ws["B3"] = "作成日"
    ws["C3"] = "12月1日"
    ws.append([])
    ws.append(["No", "氏名", "所属", "登録日"])
    rows = [("山田 太郎", "総務課", datetime.date(2026, 4, 15)), ("鈴木 花子", "企画課", datetime.date(2026, 5, 20)), ("田中 美咲", "情報課", datetime.date(2026, 6, 3))]
    for i, (n, d, dt) in enumerate(rows, 1):
        ws.append([i, n, d, dt])
    for r in range(6, 9):
        ws.cell(r, 4).number_format = "yyyy/m/d"
    ws2 = wb.create_sheet("確認メモ")
    ws2["A1"] = "確認事項"
    ws2["A3"] = "・名前の表記ゆれがないか確認する。"
    ws2["A4"] = "・不明点は担当まで連絡する。"
    wb.save(OUT / "sample_messy.xlsx")


def make_headers_xlsx():
    """見出しの形がいろいろなシート（セル内改行、結合した2段の見出し）。名前はすべて架空。"""
    from openpyxl.styles import Alignment
    wrap = Alignment(wrap_text=True)
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "改行見出し"
    ws.append(["No", "所属\n社員番号", "氏名\n（フリガナ）", "連絡先\r\n電話番号", "フリガナ\n氏名"])
    for c in ws[1]:
        c.alignment = wrap
    ws.append([1, "総務課\nA1001", "山田 太郎\nヤマダ タロウ", "090-0000-0001", "スズキ ハナコ\n鈴木 花子"])
    ws.append([2, "企画課\nA1002", "高橋 一郎\nタカハシ イチロウ", "090-0000-0002", "タナカ ミサキ\n田中 美咲"])
    ws.append([3, "情報課\nA1003", "伊藤 健太\nイトウ ケンタ", "090-0000-0003", "ワタナベ ケイコ\n渡辺 恵子"])

    # タイトル行の下に2段の見出し（上の段は結合）
    ws2 = wb.create_sheet("2段見出し")
    ws2["A1"] = "社員連絡先一覧（架空データ）"
    ws2.merge_cells("A1:F1")
    ws2["A2"] = "No"; ws2.merge_cells("A2:A3")
    ws2["B2"] = "社員"; ws2.merge_cells("B2:C2")
    ws2["D2"] = "連絡先"; ws2.merge_cells("D2:E2")
    ws2["F2"] = "所属"; ws2.merge_cells("F2:F3")
    ws2["B3"] = "氏名"; ws2["C3"] = "フリガナ"; ws2["D3"] = "電話"; ws2["E3"] = "メール"
    rows = [("小林 直樹", "コバヤシ ナオキ", "090-0111-0001", "kobayashi@example.jp", "総務課"),
            ("中村 誠", "ナカムラ マコト", "090-0111-0002", "nakamura@example.jp", "企画課"),
            ("加藤 陽子", "カトウ ヨウコ", "090-0111-0003", "kato@example.jp", "情報課")]
    for i, r in enumerate(rows, 1):
        ws2.append([i, *r])

    # 上の段に意味があり、下の段は「姓」「名」だけ
    ws3 = wb.create_sheet("2段見出し上が意味")
    ws3["A1"] = "氏名"; ws3.merge_cells("A1:B1")
    ws3["C1"] = "フリガナ"; ws3.merge_cells("C1:D1")
    ws3["E1"] = "電話番号"; ws3.merge_cells("E1:E2")
    ws3["F1"] = "生年月日"; ws3.merge_cells("F1:F2")
    ws3["A2"] = "姓"; ws3["B2"] = "名"; ws3["C2"] = "姓"; ws3["D2"] = "名"
    import datetime
    rows = [("佐藤", "健", "サトウ", "ケン", "090-0222-0001", datetime.date(1980, 4, 2)),
            ("森本", "由紀", "モリモト", "ユキ", "090-0222-0002", datetime.date(1992, 11, 30))]
    for r in rows:
        ws3.append(list(r))
    for r in range(3, 5):
        ws3.cell(r, 6).number_format = "yyyy/m/d"

    # 見出しは1行だけ。結合した「氏名」の下にすぐデータ（2段ではない）
    ws4 = wb.create_sheet("結合1段")
    ws4["A1"] = "氏名"; ws4.merge_cells("A1:B1")
    ws4["C1"] = "所属"
    ws4.append(["山田", "太郎", "総務課"])
    ws4.append(["鈴木", "花子", "企画課"])
    path = OUT / "sample_headers.xlsx"
    wb.save(path)
    # Excel 本体は見出しの改行（CR）を「_x000D_」と書くことがあるので、D1 をその形に書き換える
    import re
    import zipfile
    with zipfile.ZipFile(path) as z:
        items = [(i, z.read(i.filename)) for i in z.infolist()]
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for info, data in items:
            if info.filename == "xl/worksheets/sheet1.xml":
                x = data.decode("utf-8")
                x = re.sub(r'(<c r="D1"[^>]*><is><t)[^>]*>[^<]*(</t>)', lambda m: m.group(1) + ' xml:space="preserve">連絡先_x000D_\n電話番号' + m.group(2), x)
                data = x.encode("utf-8")
            z.writestr(info, data)


def make_csv():
    """CSV（Shift_JIS・UTF-8 BOM付き・UTF-16 のタブ区切り）。名前・番号はすべて架空。"""
    rows = [
        ["社員名簿（架空データ）"],
        ["No", "所属", "氏名", "フリガナ", "電話番号", "郵便番号", "社員番号", "生年月日", "備考"],
        ["1", "総務課", "山田 太郎", "ﾔﾏﾀﾞ ﾀﾛｳ", "0455550001", "123-0001", "00123", "1985/4/2", '鈴木 花子さんと同じ班, ①'],
        ["2", "企画課", "鈴木　花子", "ｽｽﾞｷ ﾊﾅｺ", "090-0555-0002", "123-0002", "00456", "1990/11/30", '複数行の\r\nメモ "引用"'],
        ["3", "情報課", "高橋一郎", "ﾀｶﾊｼ ｲﾁﾛｳ", "", "", "00789", "", ""],
    ]

    def q(v):
        return '"' + v.replace('"', '""') + '"' if any(ch in v for ch in ',"\r\n') else v
    text = "\r\n".join(",".join(q(v) for v in r) for r in rows) + "\r\n"
    (OUT / "sample_sjis.csv").write_bytes(text.encode("cp932"))
    lf = "\n".join(",".join(q(v) for v in r) for r in rows[1:4])  # 末尾の改行なし
    (OUT / "sample_utf8bom.csv").write_bytes(b"\xef\xbb\xbf" + lf.replace("\r\n", "\n").encode("utf-8"))
    tsv = "\r\n".join("\t".join(v.replace("\r\n", " ") for v in r) for r in rows[1:]) + "\r\n"
    (OUT / "sample_utf16.tsv").write_bytes(b"\xff\xfe" + tsv.encode("utf-16-le"))


if __name__ == "__main__":
    make_xlsx()
    make_docx()
    make_monthly_xlsx()
    make_pii_xlsx()
    make_messy_xlsx()
    make_headers_xlsx()
    make_csv()
    print("fixtures:", sorted(p.name for p in OUT.iterdir()))
