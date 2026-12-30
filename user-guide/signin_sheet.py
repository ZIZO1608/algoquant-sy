"""Makes one "how to open your admin" page per person, and one page with every sign-in for the owner, in English and
Arabic: python user-guide/signin_sheet.py

The usernames and passwords are form fields: the username the admin suggests is filled in, the password is empty unless
it is given in OWNER_PASS, TRADING_PASS or AI_PASS. Open the PDF, type or change it, save, and send it privately to that one person.
Nothing filled in belongs in this repository (user-guide/out is ignored by git).
Needs: playwright with chromium, pypdf.
"""
import base64
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from pypdf import PdfReader, PdfWriter
from pypdf.generic import ArrayObject, BooleanObject, DictionaryObject, FloatObject, NameObject, NumberObject, TextStringObject

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
AI, TRADING = "ai.algoquant-sy.com/admin", "trading.algoquant-sy.com/admin"

PEOPLE = {  # username the admin suggests, sign-in addresses, picture
    "owner": ("owner", [AI, TRADING], "login"),
    "trading": ("trading", [TRADING], "login-trading"),
    "ai": ("ai", [AI], "login"),
}
TEXT = {
    "en": dict(
        dir="ltr", file="AlgoQuant – Start Here – {} (EN).pdf", title="How to open your admin", user="Username", password="Password", link="Your link", either=" or ",
        who={"owner": ("Owner", "You see both websites and every setting."), "trading": ("Trading admin", "You look after the trading website."), "ai": ("AI admin", "You look after the AI website.")},
        steps=[("Open your link", "On a computer or a phone."), ("Type your username and password", "Then press <b>Sign in</b>. Small and capital letters matter in the password."),
               ("Press Tour", "At the top right. It shows you around in two minutes. On a phone it is the compass button."), ("Choose your own password", "<b>Settings</b>, then <b>Security</b>, then <b>Change password</b>. At least 16 characters.")],
        safe="Keep this page private. Don't send it to anyone else.",
        lost={"owner": "Lost your password? Write to info@algoquant-sy.com.", "trading": "Lost your password? Ask the owner for a new one.", "ai": "Lost your password? Ask the owner for a new one."}),
    "ar": dict(
        dir="rtl", file="AlgoQuant – Start Here – {} (AR).pdf", title="كيف تفتح لوحة الإدارة", user="اسم المستخدم", password="كلمة المرور", link="رابطك", either=" أو ",
        who={"owner": ("المالك", "ترى الموقعين وكل الإعدادات."), "trading": ("مدير موقع التداول", "أنت مسؤول عن موقع التداول."), "ai": ("مدير موقع الذكاء الاصطناعي", "أنت مسؤول عن موقع الذكاء الاصطناعي.")},
        steps=[("افتح رابطك", "من الحاسوب أو من الهاتف."), ("اكتب اسم المستخدم وكلمة المرور", "ثم اضغط <b>تسجيل الدخول</b>. إذا فتحت الصفحة بالإنكليزية، اضغط <b>العربية</b> في أعلاها. انتبه للأحرف الكبيرة والصغيرة في كلمة المرور."),
               ("اضغط جولة", "أعلى اليسار. تعرّفك على اللوحة في دقيقتين. على الهاتف هو زر البوصلة."), ("اختر كلمة مرور خاصة بك", "<b>الإعدادات</b> ثم <b>الأمان</b> ثم <b>تغيير كلمة المرور</b>. 16 حرفاً على الأقل.")],
        safe="احتفظ بهذه الصفحة لنفسك، ولا ترسلها إلى أحد.",
        lost={"owner": "ضاعت كلمة المرور؟ راسل info@algoquant-sy.com.", "trading": "ضاعت كلمة المرور؟ اطلب كلمة جديدة من المالك.", "ai": "ضاعت كلمة المرور؟ اطلب كلمة جديدة من المالك."}),
}
ALL = {
    "en": dict(file="AlgoQuant – Admin Access (EN).pdf", title="All admin sign-ins", sub="<b>For the owner only.</b> Give the others just their own page.",
               note="The trading and AI admins are created in <b>Settings</b>, then <b>Site admins</b>, then <b>Set up</b>. Each password shows only once: type it here.",
               safe="Keep this page private. Whoever has it can open everything."),
    "ar": dict(file="AlgoQuant – Admin Access (AR).pdf", title="كل بيانات الدخول إلى الإدارة", sub="<b>للمالك فقط.</b> أعطِ كل مدير صفحته الخاصة فقط.",
               note="يُنشأ مدير التداول ومدير موقع الذكاء الاصطناعي من <b>الإعدادات</b> ثم <b>مدراء المواقع</b> ثم <b>إعداد</b>. تظهر كل كلمة مرور مرة واحدة فقط: اكتبها هنا.",
               safe="احتفظ بهذه الصفحة لنفسك. من يملكها يستطيع فتح كل شيء."),
}
CSS = """
@page{size:A4;margin:0} *{box-sizing:border-box;margin:0} body{font:15px/1.6 'IBM Plex Sans Arabic','Segoe UI',Tahoma,sans-serif;color:#10233d;width:210mm;height:296mm;display:flex;flex-direction:column}
header{background:#050b18;color:#fff;padding:13mm 16mm 11mm} header img{height:11mm;display:block;margin-bottom:7mm} h1{font-size:29px;line-height:1.3} header p{color:#a9bfdc;margin-top:4px;font-size:16px} header b{color:#fff}
main{padding:10mm 16mm;flex:1;display:flex;flex-direction:column} .card{border:1.5px solid #089bfb;border-radius:12px;padding:6mm}
label{display:block;font-size:13px;color:#526a88;margin-bottom:1mm} .link{margin-bottom:5mm;font-size:17px} a{color:#0670d0;text-decoration:none;font-weight:600;unicode-bidi:isolate}
.row{display:grid;grid-template-columns:1fr 1fr;gap:6mm} .f{height:11mm;border:1px solid #9db4cf;border-radius:7px;background:#f6f9fd}
.how{display:grid;grid-template-columns:1fr 66mm;gap:10mm;margin-top:11mm;align-items:start} .how img{width:100%;border-radius:12px;display:block}
ol{list-style:none;padding:0;counter-reset:n} li{counter-increment:n;position:relative;padding-inline-start:13mm;margin-bottom:7mm;color:#40587a;font-size:14px} li h2{font-size:17px;line-height:1.45;color:#10233d}
li:before{content:counter(n);position:absolute;inset-inline-start:0;top:0;width:8.5mm;height:8.5mm;border-radius:50%;background:#089bfb;color:#050b18;font-weight:700;display:grid;place-items:center}
.all .card{margin-bottom:6mm;padding:5mm 6mm} .all h2{font-size:18px;line-height:1.4} .all h2 small{font-size:14px;font-weight:400;color:#40587a} .all .link{margin:1mm 0 3mm;font-size:16px} .note{font-size:14px;color:#40587a} .note b{color:#10233d}
footer{margin-top:auto;border-top:1px solid #cfdcec;padding-top:5mm;font-size:14px;color:#40587a} footer b{color:#10233d}
"""


def data_url(path):
    return "data:image/png;base64," + base64.b64encode((HERE / path).read_bytes()).decode()


def page_html(t, lang, person):
    _, urls, shot = PEOPLE[person]
    name, sub = t["who"][person]
    links = t["either"].join(f'<a dir="ltr" href="https://{u}">{u}</a>' for u in urls)
    steps = "".join(f"<li><h2>{a}</h2>{b}</li>" for a, b in t["steps"])
    return (f'<!doctype html><html lang="{lang}" dir="{t["dir"]}"><meta charset="utf-8"><title>{t["title"]}</title><style>{CSS}</style><body>'
            f'<header><img src="{data_url("assets/logo.png")}" alt="AlgoQuant"><h1>{t["title"]}</h1><p><b>{name}.</b> {sub}</p></header>'
            f'<main><section class="card"><label>{t["link"]}</label><p class="link">{links}</p><div class="row"><div><label>{t["user"]}</label><div class="f" data-f="username"></div></div>'
            f'<div><label>{t["password"]}</label><div class="f" data-f="password"></div></div></div></section>'
            f'<section class="how"><ol>{steps}</ol><img src="{data_url(f"shots/{lang}/{shot}.png")}" alt=""></section>'
            f'<footer><b>{t["safe"]}</b> {t["lost"][person]}</footer></main></body></html>')


def all_html(t, a, lang):
    cards = ""
    for person, (_, urls, _) in PEOPLE.items():
        name, sub = t["who"][person]
        links = t["either"].join(f'<a dir="ltr" href="https://{u}">{u}</a>' for u in urls)
        cards += (f'<section class="card"><h2>{name} <small>{sub}</small></h2><p class="link">{links}</p><div class="row"><div><label>{t["user"]}</label><div class="f" data-f="{person}_username"></div></div>'
                  f'<div><label>{t["password"]}</label><div class="f" data-f="{person}_password"></div></div></div></section>')
    return (f'<!doctype html><html lang="{lang}" dir="{t["dir"]}"><meta charset="utf-8"><title>{a["title"]}</title><style>{CSS}</style><body>'
            f'<header><img src="{data_url("assets/logo.png")}" alt="AlgoQuant"><h1>{a["title"]}</h1><p>{a["sub"]}</p></header>'
            f'<main class="all">{cards}<p class="note">{a["note"]}</p><footer><b>{a["safe"]}</b> {t["lost"]["owner"]}</footer></main></body></html>')


def add_fields(path, boxes, labels, values):
    w = PdfWriter(clone_from=PdfReader(path))
    assert len(w.pages) == 1, "the sheet must fit on one page"
    page, k = w.pages[0], 72 / 96
    top = float(page.mediabox.height)
    font = w._add_object(DictionaryObject({NameObject("/Type"): NameObject("/Font"), NameObject("/Subtype"): NameObject("/Type1"), NameObject("/BaseFont"): NameObject("/Helvetica"), NameObject("/Encoding"): NameObject("/WinAnsiEncoding")}))
    fields = ArrayObject()
    for name, x, y, width, height in boxes:
        rect = [x * k + 4, top - (y + height) * k + 2, (x + width) * k - 4, top - y * k - 2]
        fields.append(w._add_object(DictionaryObject({
            NameObject("/Type"): NameObject("/Annot"), NameObject("/Subtype"): NameObject("/Widget"), NameObject("/FT"): NameObject("/Tx"), NameObject("/T"): TextStringObject(name), NameObject("/TU"): TextStringObject(labels[name.split("_")[-1]]),
            NameObject("/Rect"): ArrayObject(FloatObject(round(v, 2)) for v in rect), NameObject("/F"): NumberObject(4), NameObject("/DA"): TextStringObject("/Helv 12 Tf 0 g"), NameObject("/P"): page.indirect_reference,
            NameObject("/V"): TextStringObject(values.get(name, "")),
        })))
    page[NameObject("/Annots")] = ArrayObject([*page.get("/Annots", []), *fields])
    w._root_object[NameObject("/AcroForm")] = w._add_object(DictionaryObject({
        NameObject("/Fields"): fields, NameObject("/NeedAppearances"): BooleanObject(True), NameObject("/DA"): TextStringObject("/Helv 12 Tf 0 g"),
        NameObject("/DR"): DictionaryObject({NameObject("/Font"): DictionaryObject({NameObject("/Helv"): font})})}))
    w.update_page_form_field_values(page, {k: v for k, v in values.items() if v}, auto_regenerate=False)  # draws it, for viewers that don't
    w.write(path)


def main():
    OUT.mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for lang, t in TEXT.items():
            known = {p: {"username": u, "password": os.environ.get(f"{p.upper()}_PASS", "")} for p, (u, *_) in PEOPLE.items()}
            names = {"owner": "Owner", "trading": "Trading admin", "ai": "AI admin"}
            sheets = [(t["file"].format(names[p]), page_html(t, lang, p), known[p]) for p in PEOPLE]
            sheets.append((ALL[lang]["file"], all_html(t, ALL[lang], lang), {f"{p}_{k}": v for p, kv in known.items() for k, v in kv.items()}))
            for file, html, values in sheets:
                page = browser.new_page(viewport={"width": 794, "height": 1123})
                page.emulate_media(media="print")
                page.set_content(html)
                page.evaluate("document.fonts.ready")
                boxes = page.evaluate("[...document.querySelectorAll('[data-f]')].map(e=>{const r=e.getBoundingClientRect();return [e.dataset.f,r.x,r.y,r.width,r.height]})")
                path = OUT / file
                page.pdf(path=str(path), prefer_css_page_size=True, print_background=True)
                page.close()
                add_fields(path, boxes, {"username": t["user"], "password": t["password"]}, values)
                print(path.name)
        browser.close()


if __name__ == "__main__":
    main()
