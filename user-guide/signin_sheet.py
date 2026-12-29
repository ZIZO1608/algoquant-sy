"""Makes the one-page sign-in sheet for the client, in English and Arabic: python user-guide/signin_sheet.py

The username and password boxes are empty form fields. Open the PDF, type into them, save, and send it privately.
Nothing filled in belongs in this repository (user-guide/out is ignored by git).
Needs: playwright with chromium, pypdf.
"""
import base64
from pathlib import Path

from playwright.sync_api import sync_playwright
from pypdf import PdfReader, PdfWriter
from pypdf.generic import ArrayObject, BooleanObject, DictionaryObject, FloatObject, NameObject, NumberObject, TextStringObject

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
AI, TRADING = "ai.algoquant-sy.com/admin", "trading.algoquant-sy.com/admin"

TEXT = {
    "en": dict(
        dir="ltr", file="AlgoQuant – Sign-in Sheet (EN).pdf", title="Your sign-in details", lead="Keep this page private. It opens the admin of your websites.",
        user="Username", password="Password", link="Open", either=" or ",
        who=[("Owner", "Sees both sites and every setting", [AI, TRADING]), ("Trading site admin", "Sees only the trading site", [TRADING]), ("AI site admin", "Sees only the AI site", [AI])],
        steps_title="First time",
        steps=["Open the link and type the username and password.", "Go to <b>Settings</b>, then <b>Security</b>, and press <b>Change password</b>. Use at least 16 characters.", "Press <b>Tour</b> at the top right. The admin shows you around."],
        safe_title="Keep it safe",
        safe=["Give each person only their own details.", "Send this page by private message, separate from the user guide.", "Lost a password? The owner makes a new one for a site admin in <b>Settings</b>, <b>Site admins</b>. If the owner's password is lost, write to info@algoquant-sy.com."]),
    "ar": dict(
        dir="rtl", file="AlgoQuant – Sign-in Sheet (AR).pdf", title="بيانات الدخول الخاصة بك", lead="احتفظ بهذه الصفحة لنفسك. فهي تفتح لوحة إدارة مواقعك.",
        user="اسم المستخدم", password="كلمة المرور", link="الرابط", either=" أو ",
        who=[("المالك", "يرى الموقعين وكل الإعدادات", [AI, TRADING]), ("مدير موقع التداول", "يرى موقع التداول فقط", [TRADING]), ("مدير موقع AI", "يرى موقع AI فقط", [AI])],
        steps_title="أول مرة",
        steps=["افتح الرابط واكتب اسم المستخدم وكلمة المرور.", "افتح <b>Settings</b> (الإعدادات) ثم <b>Security</b> (الأمان) واضغط <b>Change password</b> (تغيير كلمة المرور). استخدم 16 حرفاً على الأقل.", "اضغط <b>Tour</b> (جولة) أعلى اليمين، لتأخذك اللوحة في جولة."],
        safe_title="حافظ عليها",
        safe=["أعطِ كل شخص بياناته فقط.", "أرسل هذه الصفحة برسالة خاصة، منفصلة عن دليل المستخدم.", "ضاعت كلمة المرور؟ ينشئ المالك كلمة جديدة لمدير الموقع من <b>Settings</b> ثم <b>Site admins</b>. وإذا ضاعت كلمة مرور المالك، راسل info@algoquant-sy.com."]),
}
CSS = """
@page{size:A4;margin:0} *{box-sizing:border-box;margin:0} body{font:14px/1.6 'IBM Plex Sans Arabic','Segoe UI',Tahoma,sans-serif;color:#10233d;width:210mm;height:296mm;display:flex;flex-direction:column}
header{background:#050b18;color:#fff;padding:13mm 16mm 11mm} header img{height:11mm;display:block;margin-bottom:7mm} h1{font-size:27px;line-height:1.3} header p{color:#a9bfdc;margin-top:4px}
main{padding:9mm 16mm;flex:1} .card{border:1px solid #cfdcec;border-radius:12px;padding:5mm 6mm;margin-bottom:5mm} h2{font-size:17px;line-height:1.4} .sub{color:#526a88;font-size:13px}
.link{margin:2mm 0 3mm;font-size:13px} a{color:#0670d0;text-decoration:none;font-weight:600;unicode-bidi:isolate} .row{display:grid;grid-template-columns:1fr 1fr;gap:6mm} label{display:block;font-size:12px;color:#526a88;margin-bottom:1mm}
.f{height:10mm;border:1px solid #9db4cf;border-radius:7px;background:#f6f9fd} .cols{display:grid;grid-template-columns:1fr 1fr;gap:9mm;margin-top:7mm} h3{font-size:15px;margin-bottom:2mm} ol,ul{padding-inline-start:18px} li{margin-bottom:1.5mm;font-size:13px}
"""


def page_html(t):
    logo = base64.b64encode((HERE / "assets/logo.png").read_bytes()).decode()
    cards = "".join(
        f'<section class="card"><h2>{name}</h2><p class="sub">{sub}</p><p class="link">{t["link"]}: {t["either"].join(f"""<a dir="ltr" href="https://{u}">{u}</a>""" for u in urls)}</p>'
        f'<div class="row"><div><label>{t["user"]}</label><div class="f" data-f="user{i}"></div></div><div><label>{t["password"]}</label><div class="f" data-f="password{i}"></div></div></div></section>'
        for i, (name, sub, urls) in enumerate(t["who"]))
    li = lambda rows: "".join(f"<li>{r}</li>" for r in rows)
    return (f'<!doctype html><html dir="{t["dir"]}"><meta charset="utf-8"><title>{t["title"]}</title><style>{CSS}</style><body><header><img src="data:image/png;base64,{logo}" alt="AlgoQuant"><h1>{t["title"]}</h1><p>{t["lead"]}</p></header>'
            f'<main>{cards}<div class="cols"><div><h3>{t["steps_title"]}</h3><ol>{li(t["steps"])}</ol></div><div><h3>{t["safe_title"]}</h3><ul>{li(t["safe"])}</ul></div></div></main></body></html>')


def add_fields(path, boxes, labels):
    w = PdfWriter(clone_from=PdfReader(path))
    assert len(w.pages) == 1, "the sheet must fit on one page"
    page, k = w.pages[0], 72 / 96
    top = float(page.mediabox.height)
    font = w._add_object(DictionaryObject({NameObject("/Type"): NameObject("/Font"), NameObject("/Subtype"): NameObject("/Type1"), NameObject("/BaseFont"): NameObject("/Helvetica"), NameObject("/Encoding"): NameObject("/WinAnsiEncoding")}))
    fields = ArrayObject()
    for name, x, y, width, height in boxes:
        rect = [x * k + 4, top - (y + height) * k + 2, (x + width) * k - 4, top - y * k - 2]
        fields.append(w._add_object(DictionaryObject({
            NameObject("/Type"): NameObject("/Annot"), NameObject("/Subtype"): NameObject("/Widget"), NameObject("/FT"): NameObject("/Tx"), NameObject("/T"): TextStringObject(name), NameObject("/TU"): TextStringObject(labels[name]),
            NameObject("/Rect"): ArrayObject(FloatObject(round(v, 2)) for v in rect), NameObject("/F"): NumberObject(4), NameObject("/DA"): TextStringObject("/Helv 12 Tf 0 g"), NameObject("/P"): page.indirect_reference,
        })))
    page[NameObject("/Annots")] = ArrayObject([*page.get("/Annots", []), *fields])
    w._root_object[NameObject("/AcroForm")] = w._add_object(DictionaryObject({
        NameObject("/Fields"): fields, NameObject("/NeedAppearances"): BooleanObject(True), NameObject("/DA"): TextStringObject("/Helv 12 Tf 0 g"),
        NameObject("/DR"): DictionaryObject({NameObject("/Font"): DictionaryObject({NameObject("/Helv"): font})})}))
    w.write(path)


def main():
    OUT.mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for t in TEXT.values():
            page = browser.new_page(viewport={"width": 794, "height": 1123})
            page.emulate_media(media="print")
            page.set_content(page_html(t))
            page.evaluate("document.fonts.ready")
            boxes = page.evaluate("[...document.querySelectorAll('[data-f]')].map(e=>{const r=e.getBoundingClientRect();return [e.dataset.f,r.x,r.y,r.width,r.height]})")
            path = OUT / t["file"]
            page.pdf(path=str(path), prefer_css_page_size=True, print_background=True)
            add_fields(path, boxes, {f"{kind}{i}": f"{who[0]}: {t[kind]}" for i, who in enumerate(t["who"]) for kind in ("user", "password")})
            print(path.name)
        browser.close()


if __name__ == "__main__":
    main()
