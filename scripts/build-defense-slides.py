#!/usr/bin/env python3
"""Generate the 18-slide Vietnamese thesis defense draft PPTX for Smart Wallet.

Output:
  docs/thesis/SLIDE_BAO_VE_VI_THONG_MINH_DRAFT.pptx

Palette ("So tay song"):
  - Background: #F7F2E8 (warm paper)
  - Primary:    #264E3D (deep forest green)
  - Accent:     #C86D3B (terracotta)
  - Card:       #FFFDF9 (soft ivory)
  - Border:     #DCD2BE (muted sand)
  - Ink:        #1F2933 (charcoal)
  - Muted:      #5A6670 (slate gray)
"""

from pathlib import Path
from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

ROOT = Path(__file__).resolve().parent.parent
FIG_DIR = ROOT / "docs" / "thesis" / "figures"
LOGO_PATH = ROOT / "public" / "icons" / "Logo_khong_nen.png"
OUT_PATH = ROOT / "docs" / "thesis" / "SLIDE_BAO_VE_VI_THONG_MINH_DRAFT.pptx"

SLIDE_W = Inches(13.333)
SLIDE_H = Inches(7.5)

BG_PAPER = RGBColor(0xF7, 0xF2, 0xE8)
PRIMARY = RGBColor(0x26, 0x4E, 0x3D)
PRIMARY_LIGHT = RGBColor(0x3B, 0x6E, 0x58)
ACCENT = RGBColor(0xC8, 0x6D, 0x3B)
CARD_BG = RGBColor(0xFF, 0xFD, 0xF9)
CARD_TINT = RGBColor(0xEF, 0xE7, 0xD6)
BORDER = RGBColor(0xD7, 0xCE, 0xBE)
INK = RGBColor(0x1F, 0x29, 0x33)
MUTED = RGBColor(0x5A, 0x66, 0x70)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
SOFT_GREEN = RGBColor(0xE4, 0xEE, 0xE9)
SOFT_ORANGE = RGBColor(0xF9, 0xEC, 0xE3)

FONT_NAME = "Segoe UI"


def set_bg(slide, color=BG_PAPER):
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color


def add_rect(slide, left, top, width, height, fill_color=CARD_BG, border_color=BORDER, radius=False, border_pt=1.0):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE
    shape = slide.shapes.add_shape(shape_type, left, top, width, height)
    if radius:
        try:
            shape.adjustments[0] = 0.04
        except Exception:
            pass
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill_color
    if border_color is None:
        shape.line.fill.background()
    else:
        shape.line.color.rgb = border_color
        shape.line.width = Pt(border_pt)
    return shape


def add_textbox(
    slide,
    left,
    top,
    width,
    height,
    text,
    size=14,
    bold=False,
    italic=False,
    color=INK,
    align=PP_ALIGN.LEFT,
    valign=MSO_ANCHOR.TOP,
    line_spacing=1.18,
):
    box = slide.shapes.add_textbox(left, top, width, height)
    tf = box.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = valign
    tf.margin_left = Inches(0.05)
    tf.margin_right = Inches(0.05)
    tf.margin_top = Inches(0.03)
    tf.margin_bottom = Inches(0.03)
    p = tf.paragraphs[0]
    p.alignment = align
    p.line_spacing = line_spacing
    run = p.add_run()
    run.text = text
    run.font.name = FONT_NAME
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    run.font.color.rgb = color
    return box


def add_bullets(slide, left, top, width, height, items, size=14, color=INK, space_after=8, line_spacing=1.18):
    box = slide.shapes.add_textbox(left, top, width, height)
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0.06)
    tf.margin_right = Inches(0.06)
    tf.margin_top = Inches(0.04)
    tf.margin_bottom = Inches(0.04)
    for idx, item in enumerate(items):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.space_after = Pt(space_after)
        p.line_spacing = line_spacing
        if isinstance(item, tuple):
            lead, rest = item
            r0 = p.add_run()
            r0.text = "• " + lead
            r0.font.name = FONT_NAME
            r0.font.size = Pt(size)
            r0.font.bold = True
            r0.font.color.rgb = PRIMARY
            r1 = p.add_run()
            r1.text = rest
            r1.font.name = FONT_NAME
            r1.font.size = Pt(size)
            r1.font.color.rgb = color
        else:
            r = p.add_run()
            r.text = "• " + item
            r.font.name = FONT_NAME
            r.font.size = Pt(size)
            r.font.color.rgb = color
    return box


def add_badge(slide, left, top, width, height, text, bg=ACCENT, fg=WHITE, size=10.5):
    shape = add_rect(slide, left, top, width, height, fill_color=bg, border_color=None, radius=True)
    tf = shape.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    tf.margin_left = Inches(0.08)
    tf.margin_right = Inches(0.08)
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = text
    r.font.name = FONT_NAME
    r.font.size = Pt(size)
    r.font.bold = True
    r.font.color.rgb = fg
    return shape


def add_picture_fit(slide, img_path: Path, box_left, box_top, box_w, box_h, frame=True, caption=None):
    cap_h = Inches(0.3) if caption else Inches(0)
    avail_h = box_h - cap_h
    pad = Inches(0.08) if frame else Inches(0)
    if frame:
        add_rect(slide, box_left, box_top, box_w, avail_h, fill_color=WHITE, border_color=BORDER, radius=True)
    inner_w = box_w - 2 * pad
    inner_h = avail_h - 2 * pad
    with Image.open(img_path) as im:
        px_w, px_h = im.size
    ratio = px_w / px_h
    box_ratio = inner_w / inner_h
    if ratio >= box_ratio:
        draw_w = inner_w
        draw_h = inner_w / ratio
    else:
        draw_h = inner_h
        draw_w = inner_h * ratio
    x = box_left + (box_w - draw_w) / 2
    y = box_top + (avail_h - draw_h) / 2
    slide.shapes.add_picture(str(img_path), x, y, width=draw_w, height=draw_h)
    if caption:
        add_textbox(
            slide,
            box_left,
            box_top + avail_h + Inches(0.03),
            box_w,
            cap_h,
            caption,
            size=10.5,
            italic=True,
            color=MUTED,
            align=PP_ALIGN.CENTER,
        )


def add_chrome(slide, slide_num: int, section: str, title: str, subtitle: str | None = None, total: int = 18):
    set_bg(slide, BG_PAPER)
    # Top accent bar
    add_rect(slide, Inches(0), Inches(0), SLIDE_W, Inches(0.09), fill_color=PRIMARY, border_color=None)
    # Section pill
    add_textbox(slide, Inches(0.65), Inches(0.24), Inches(9.5), Inches(0.28), section.upper(), size=10.5, bold=True, color=ACCENT)
    # Title
    add_textbox(slide, Inches(0.65), Inches(0.50), Inches(11.8), Inches(0.55), title, size=25, bold=True, color=PRIMARY)
    if subtitle:
        add_textbox(slide, Inches(0.65), Inches(1.03), Inches(11.9), Inches(0.32), subtitle, size=12.5, color=MUTED)
    # Subtle rule
    rule_y = Inches(1.38 if subtitle else 1.12)
    add_rect(slide, Inches(0.65), rule_y, Inches(12.03), Inches(0.018), fill_color=BORDER, border_color=None)
    # Footer
    add_rect(slide, Inches(0.65), Inches(7.04), Inches(12.03), Inches(0.012), fill_color=BORDER, border_color=None)
    add_textbox(
        slide,
        Inches(0.65),
        Inches(7.09),
        Inches(9.5),
        Inches(0.28),
        "Ví Thông Minh (Smart Wallet)  |  Luận văn tốt nghiệp — Ngành Kỹ thuật phần mềm, Trường CNTT&TT, ĐH Cần Thơ",
        size=9.5,
        color=MUTED,
    )
    add_textbox(
        slide,
        Inches(11.2),
        Inches(7.09),
        Inches(1.48),
        Inches(0.28),
        f"{slide_num} / {total}",
        size=9.5,
        bold=True,
        color=PRIMARY,
        align=PP_ALIGN.RIGHT,
    )


def add_table(slide, left, top, width, height, headers, rows, col_widths=None, font_size=11.5, header_bg=PRIMARY):
    n_rows = len(rows) + 1
    n_cols = len(headers)
    tbl_shape = slide.shapes.add_table(n_rows, n_cols, left, top, width, height)
    tbl = tbl_shape.table
    if col_widths:
        for i, cw in enumerate(col_widths):
            tbl.columns[i].width = cw
    for c, h in enumerate(headers):
        cell = tbl.cell(0, c)
        cell.fill.solid()
        cell.fill.fore_color.rgb = header_bg
        cell.vertical_anchor = MSO_ANCHOR.MIDDLE
        cell.margin_left = Inches(0.1)
        cell.margin_right = Inches(0.1)
        cell.margin_top = Inches(0.06)
        cell.margin_bottom = Inches(0.06)
        p = cell.text_frame.paragraphs[0]
        p.alignment = PP_ALIGN.LEFT if c == 0 else PP_ALIGN.CENTER
        r = p.add_run()
        r.text = h
        r.font.name = FONT_NAME
        r.font.size = Pt(font_size)
        r.font.bold = True
        r.font.color.rgb = WHITE
    for ri, row in enumerate(rows, start=1):
        bg = CARD_BG if ri % 2 == 1 else CARD_TINT
        for ci, val in enumerate(row):
            cell = tbl.cell(ri, ci)
            cell.fill.solid()
            cell.fill.fore_color.rgb = bg
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            cell.margin_left = Inches(0.1)
            cell.margin_right = Inches(0.1)
            cell.margin_top = Inches(0.05)
            cell.margin_bottom = Inches(0.05)
            p = cell.text_frame.paragraphs[0]
            p.alignment = PP_ALIGN.LEFT if ci == 0 else PP_ALIGN.CENTER
            r = p.add_run()
            r.text = str(val)
            r.font.name = FONT_NAME
            r.font.size = Pt(font_size - 0.3)
            r.font.bold = (ci == 0)
            r.font.color.rgb = PRIMARY if (ci == 0 and ri == len(rows)) else INK
    return tbl_shape


def add_notes(slide, text: str):
    notes = slide.notes_slide
    notes.notes_text_frame.text = text


def build_deck():
    prs = Presentation()
    prs.slide_width = SLIDE_W
    prs.slide_height = SLIDE_H
    blank = prs.slide_layouts[6]

    # ------------------------------------------------------------------
    # SLIDE 1 — Trang bìa
    # ------------------------------------------------------------------
    s1 = prs.slides.add_slide(blank)
    set_bg(s1, PRIMARY)
    add_rect(s1, Inches(0), Inches(6.95), SLIDE_W, Inches(0.55), fill_color=RGBColor(0x1C, 0x3B, 0x2E), border_color=None)
    add_rect(s1, Inches(0.8), Inches(0.75), Inches(11.73), Inches(5.85), fill_color=BG_PAPER, border_color=ACCENT, radius=True, border_pt=1.5)
    add_picture_fit(s1, LOGO_PATH, Inches(1.3), Inches(1.15), Inches(1.35), Inches(1.15), frame=False)
    add_textbox(
        s1,
        Inches(2.85),
        Inches(1.25),
        Inches(9.0),
        Inches(0.75),
        "TRƯỜNG CÔNG NGHỆ THÔNG TIN VÀ TRUYỀN THÔNG — ĐẠI HỌC CẦN THƠ\nBÁO CÁO BẢO VỆ LUẬN VĂN TỐT NGHIỆP  |  KỸ THUẬT PHẦN MỀM",
        size=13,
        bold=True,
        color=PRIMARY,
        line_spacing=1.35,
    )
    add_rect(s1, Inches(1.3), Inches(2.5), Inches(2.2), Inches(0.06), fill_color=ACCENT, border_color=None)
    add_textbox(
        s1,
        Inches(1.3),
        Inches(2.75),
        Inches(10.6),
        Inches(1.65),
        "Xây dựng ứng dụng PWA quản lý chi tiêu cá nhân\ntích hợp AI nhận dạng giọng nói và trích xuất\nthông tin giao dịch tiếng Việt",
        size=30,
        bold=True,
        color=PRIMARY,
        line_spacing=1.2,
    )
    add_badge(s1, Inches(1.3), Inches(4.55), Inches(3.75), Inches(0.42), "Sản phẩm: Ví Thông Minh (Smart Wallet)", bg=ACCENT, size=12)
    add_badge(s1, Inches(5.2), Inches(4.55), Inches(3.4), Inches(0.42), "Bản nháp Slide  |  Cập nhật 01/01/2027", bg=PRIMARY_LIGHT, size=11)

    add_textbox(
        s1,
        Inches(1.3),
        Inches(5.32),
        Inches(5.4),
        Inches(0.95),
        "Sinh viên thực hiện:  Nguyễn Thành Đạt (MSSV: B2303806)\nGiảng viên hướng dẫn:  ThS. Võ Huỳnh Trâm",
        size=14,
        bold=False,
        color=INK,
        line_spacing=1.55,
    )
    add_textbox(
        s1,
        Inches(7.0),
        Inches(5.32),
        Inches(4.9),
        Inches(0.95),
        "Live PWA:  https://smart-wallet-td.vercel.app\nChi phí vận hành mục tiêu:  0 VNĐ/tháng",
        size=13.5,
        color=MUTED,
        align=PP_ALIGN.RIGHT,
        line_spacing=1.55,
    )
    add_textbox(
        s1,
        Inches(0.8),
        Inches(7.04),
        Inches(11.73),
        Inches(0.32),
        "Ghi chú: Số liệu thực nghiệm tập Test-50 và khảo sát RQ3 sẽ được cập nhật chính thức sau Gate 5.",
        size=10,
        italic=True,
        color=WHITE,
        align=PP_ALIGN.CENTER,
    )
    add_notes(s1, "Thời lượng: 20 giây. Chào Hội đồng, giới thiệu tên đề tài chính thức, SVTH, GVHD và nhắc ngắn gọn sản phẩm là PWA Ví Thông Minh.")

    # ------------------------------------------------------------------
    # SLIDE 2 — Bài toán và động lực
    # ------------------------------------------------------------------
    s2 = prs.slides.add_slide(blank)
    add_chrome(
        s2,
        2,
        "Chương 1  |  Đặt vấn đề",
        "Bài toán và động lực thực hiện",
        "Ma sát nhập tay trên điện thoại và 4 thách thức đặc thù của câu chi tiêu tiếng Việt ngắn",
    )
    add_rect(s2, Inches(0.65), Inches(1.62), Inches(5.15), Inches(5.05), fill_color=CARD_BG, radius=True)
    add_textbox(s2, Inches(0.9), Inches(1.85), Inches(4.65), Inches(0.4), "Vì sao người dùng hay bỏ dở ghi chép?", size=16.5, bold=True, color=PRIMARY)
    add_bullets(
        s2,
        Inches(0.9),
        Inches(2.35),
        Inches(4.65),
        Inches(3.9),
        [
            ("Ma sát thao tác cao: ", "mở app, chọn loại, gõ số tiền, chọn danh mục, chọn ngày và ghi chú mất nhiều bước."),
            ("Ghi chép trễ làm quên: ", "người dùng dễ bỏ sót các khoản nhỏ hằng ngày (phở, cà phê, gửi xe, đổ xăng)."),
            ("Rủi ro tự động hóa mù: ", "LLM có thể đoán sai tiền, nhầm ngày hoặc tự lưu giao dịch sai nếu không kiểm soát."),
            ("Ràng buộc thực tế: ", "cần giải pháp nhẹ, chạy đa nền tảng, riêng tư và chi phí 0 VNĐ/tháng."),
        ],
        size=13.5,
        space_after=14,
    )

    cards = [
        ("1. Số tiền viết bằng chữ & biến thể", "“bốn lăm ngàn” → 45.000\n“một trăm mốt” → 110.000 (không phải 121.000)", SOFT_GREEN),
        ("2. Từ lóng trùng đơn vị vật lý", "“đổ 2 lít xăng” / “mua 2 chai nước”\nPhải hỏi lại (AMBIGUOUS_SLANG), không đoán tiền", SOFT_ORANGE),
        ("3. Ngày tương đối & thứ trong tuần", "“hôm thứ năm này”, “mới đóng”, “tháng trước”\nQuy đổi theo Asia/Ho_Chi_Minh, chặn ngày tương lai", SOFT_GREEN),
        ("4. Động từ khẩu ngữ & nhiều giao dịch", "“đá tô phở” → chuẩn hóa ghi chú “Ăn phở”\n“sáng ăn phở, trưa uống trà sữa” → từ chối tách câu", SOFT_ORANGE),
    ]
    y = Inches(1.62)
    for heading, body, bg in cards:
        add_rect(s2, Inches(6.15), y, Inches(6.53), Inches(1.13), fill_color=bg, border_color=BORDER, radius=True)
        add_textbox(s2, Inches(6.42), y + Inches(0.14), Inches(6.0), Inches(0.32), heading, size=14, bold=True, color=PRIMARY)
        add_textbox(s2, Inches(6.42), y + Inches(0.49), Inches(6.0), Inches(0.55), body, size=12.5, color=INK, line_spacing=1.22)
        y += Inches(1.30)
    add_notes(s2, "Thời lượng: 50 giây. Nhấn mạnh 4 dạng câu tiếng Việt khó buộc phải có tầng luật tất định phía sau LLM thay vì gọi LLM thẳng rồi lưu.")

    # ------------------------------------------------------------------
    # SLIDE 3 — Hiện trạng và khoảng trống
    # ------------------------------------------------------------------
    s3 = prs.slides.add_slide(blank)
    add_chrome(
        s3,
        3,
        "Chương 1  |  Khảo sát hiện trạng",
        "Hiện trạng thị trường và định vị đề tài",
        "Thừa nhận tính năng giọng nói đã có trên sản phẩm thương mại; định vị ở kiểm soát AI và đánh giá tái lập",
    )
    add_table(
        s3,
        Inches(0.65),
        Inches(1.68),
        Inches(12.03),
        Inches(3.75),
        ["Tiêu chí", "Sổ Thu Chi MISA", "MoneyLover", "Regex thuần (B0)", "Ví Thông Minh (Đề tài)"],
        [
            ["Nhập bằng giọng nói / AI", "Có (gói Premium)", "Có (Assistant / Siri AI)", "Không (chỉ text)", "Có (Whisper + LLM)"],
            ["Chi phí sử dụng (27/12/2026)", "49k/tháng – 799k trọn đời", "Freemium / gói trả phí", "0 VNĐ", "0 VNĐ/tháng (không thẻ)"],
            ["Kiểm soát đầu ra minh bạch", "Không công bố công khai", "Không công bố công khai", "Luật cứng, dễ vỡ câu tự nhiên", "JSON Schema + Zod + Luật tất định"],
            ["Nhánh clarify / reject an toàn", "Không công bố công khai", "Không công bố công khai", "Hạn chế", "3 nhánh rõ + INV-01 / INV-04"],
            ["Giao thức đánh giá học thuật", "Không công bố công khai", "Không công bố công khai", "Không", "Tách tầng RQ1/RQ2 + Ablation B0–B3"],
        ],
        col_widths=[Inches(2.85), Inches(2.25), Inches(2.25), Inches(2.05), Inches(2.63)],
        font_size=11.5,
    )
    add_rect(s3, Inches(0.65), Inches(5.68), Inches(12.03), Inches(1.08), fill_color=SOFT_GREEN, border_color=PRIMARY, radius=True, border_pt=1.2)
    add_textbox(
        s3,
        Inches(0.95),
        Inches(5.84),
        Inches(11.43),
        Inches(0.76),
        "Chốt định vị: Đề tài không cạnh tranh làm app giống MISA (MISA hỗ trợ cả nhiều giao dịch/phiên trên Premium). "
        "Đóng góp cốt lõi nằm ở quy trình AI hai tầng có kiểm soát cho câu tiếng Việt ngắn, vận hành 0 VNĐ/tháng, "
        "biết hỏi lại/từ chối thay vì đoán bừa và được đo lường bằng giao thức đánh giá có thể tái lập.",
        size=13,
        bold=False,
        color=INK,
        line_spacing=1.28,
    )
    add_notes(s3, "Thời lượng: 50 giây. Chủ động thừa nhận MISA (Premium 49k/tháng, 215k/năm, 799k không thời hạn; truy cập 27/12/2026) và MoneyLover đã có ghi âm. Không suy đoán cơ chế nội bộ đối thủ; nhấn mạnh đóng góp kỹ thuật + học thuật.")

    # ------------------------------------------------------------------
    # SLIDE 4 — Mục tiêu và 3 câu hỏi nghiên cứu
    # ------------------------------------------------------------------
    s4 = prs.slides.add_slide(blank)
    add_chrome(
        s4,
        4,
        "Chương 1  |  Mục tiêu & Câu hỏi nghiên cứu",
        "Mục tiêu tổng thể và 3 câu hỏi nghiên cứu (RQ1–RQ3)",
        "Hướng tới một quy trình AI trọn vẹn, tin cậy và đo lường được từ giọng nói tới bản nháp đã xác nhận",
    )
    add_rect(s4, Inches(0.65), Inches(1.62), Inches(12.03), Inches(1.02), fill_color=PRIMARY, border_color=None, radius=True)
    add_textbox(
        s4,
        Inches(0.95),
        Inches(1.82),
        Inches(11.43),
        Inches(0.62),
        "Mục tiêu: Xây dựng Cross-platform PWA (Android Chrome, thiết kế tương thích iOS Safari, Admin PC) tích hợp pipeline AI "
        "giọng nói → văn bản → JSON → luật xác định → bản nháp → người dùng xác nhận lưu, vận hành trong ngân sách 0 VNĐ/tháng.",
        size=14,
        bold=True,
        color=WHITE,
        valign=MSO_ANCHOR.MIDDLE,
        line_spacing=1.26,
    )
    rqs = [
        ("RQ1 — Tầng STT", "Whisper (@cf/openai/whisper-large-v3-turbo) nhận dạng giọng nói tiếng Việt ngắn ra sao?\n\nChỉ số: WER (âm tiết), CER và Amount Exact-match sau chuẩn hóa trên 50 clip Test giữ kín."),
        ("RQ2 — Trích xuất & Ablation", "Quy trình lai (LLM + JSON Schema + Zod + luật tất định + mapping) cải thiện gì so với B0/B1/B2?\n\nChỉ số: Exact-match tiền/ngày, Category Macro-F1, safe-clarification, false-extraction, tách riêng Edge-50 & OOS-20."),
        ("RQ3 — Khảo sát AB/BA", "Trải nghiệm thực tế giữa nhập tay và nhập bằng giọng nói khác nhau như thế nào?\n\nChỉ số: Thời gian hoàn thành, số thao tác, tỷ lệ sửa và thang Likert 5 điểm (5–10 tình nguyện viên, thống kê mô tả)."),
    ]
    for i, (rq_title, rq_body) in enumerate(rqs):
        x = Inches(0.65 + i * 4.10)
        add_rect(s4, x, Inches(2.96), Inches(3.83), Inches(3.62), fill_color=CARD_BG, border_color=BORDER, radius=True)
        add_rect(s4, x, Inches(2.96), Inches(3.83), Inches(0.56), fill_color=ACCENT if i == 1 else PRIMARY_LIGHT, border_color=None)
        add_textbox(s4, x + Inches(0.18), Inches(3.04), Inches(3.47), Inches(0.42), rq_title, size=14.5, bold=True, color=WHITE, valign=MSO_ANCHOR.MIDDLE)
        add_textbox(s4, x + Inches(0.22), Inches(3.72), Inches(3.39), Inches(2.6), rq_body, size=13, color=INK, line_spacing=1.35)
    add_notes(s4, "Thời lượng: 45 giây. Trình bày ngắn gọn RQ1 đo STT, RQ2 là trọng tâm khoa học (ablation B0-B3), RQ3 đánh giá mô tả người dùng AB/BA.")

    # ------------------------------------------------------------------
    # SLIDE 5 — Phạm vi và ràng buộc cứng
    # ------------------------------------------------------------------
    s5 = prs.slides.add_slide(blank)
    add_chrome(
        s5,
        5,
        "Chương 1  |  Phạm vi & Ràng buộc",
        "Phạm vi triển khai và các ràng buộc cứng",
        "Ưu tiên chiều sâu AI và độ tin cậy kiểm thử thay vì mở rộng tính năng thương mại",
    )
    add_rect(s5, Inches(0.65), Inches(1.66), Inches(5.8), Inches(4.95), fill_color=CARD_BG, radius=True)
    add_badge(s5, Inches(0.9), Inches(1.88), Inches(2.7), Inches(0.36), "TRONG PHẠM VI MVP (D-04)", bg=PRIMARY)
    add_bullets(
        s5,
        Inches(0.9),
        Inches(2.40),
        Inches(5.3),
        Inches(3.95),
        [
            ("AI cốt lõi sâu: ", "ghi âm 3–7s (WAV 16 kHz) hoặc nhập chữ, STT, LLM JSON Schema, Zod + luật tất định, bản nháp 3 nhánh, ai_logs sạch PII."),
            ("Quản lý thu chi đủ dùng: ", "CRUD giao dịch, lọc/tìm kiếm, danh mục whitelist + 34 icon + mapping merchant/keyword, ngân sách 80%/100%."),
            ("Báo cáo & CSV: ", "tổng thu/chi, biểu đồ Recharts, xuất CSV UTF-8 BOM chống formula injection (D-14)."),
            ("Trang quản trị PC tối giản: ", "quản lý vai trò, danh mục mặc định, mapping, ai_logs (admin không mặc định xem giao dịch cá nhân)."),
        ],
        size=13,
        space_after=12,
    )

    add_rect(s5, Inches(6.88), Inches(1.66), Inches(5.8), Inches(2.36), fill_color=SOFT_ORANGE, border_color=ACCENT, radius=True)
    add_badge(s5, Inches(7.13), Inches(1.86), Inches(2.6), Inches(0.36), "RÀNG BUỘC CỨNG", bg=ACCENT)
    add_bullets(
        s5,
        Inches(7.13),
        Inches(2.34),
        Inches(5.3),
        Inches(1.55),
        [
            ("0 VNĐ/tháng (D-12): ", "không gắn thẻ/billing; loại Gemini API khỏi MVP (P-04)."),
            ("Trung thực iOS (D-03): ", "chưa có iPhone thật; giữ nhãn NEEDS REAL IPHONE VERIFICATION."),
            ("Không tự lưu (INV-01): ", "chỉ ghi transactions khi người dùng xác nhận."),
        ],
        size=12.5,
        space_after=7,
    )

    add_rect(s5, Inches(6.88), Inches(4.24), Inches(5.8), Inches(2.37), fill_color=CARD_TINT, radius=True)
    add_textbox(s5, Inches(7.13), Inches(4.42), Inches(5.3), Inches(0.35), "Ngoài phạm vi (chuyển sang Hướng phát triển)", size=14, bold=True, color=PRIMARY)
    add_bullets(
        s5,
        Inches(7.13),
        Inches(4.84),
        Inches(5.3),
        Inches(1.65),
        [
            "OCR hóa đơn, liên kết ngân hàng / đọc thông báo ngân hàng.",
            "Tách nhiều giao dịch trong một câu nói (hiện reject an toàn).",
            "Dự báo chi tiêu, phát hiện bất thường, fine-tune mô hình AI.",
            "App mobile native (APK / App Store) và ghi âm nền.",
        ],
        size=12.5,
        space_after=6,
    )
    add_notes(s5, "Thời lượng: 40 giây. Giải thích rõ lý do phạm vi gọn (D-04) và ràng buộc 0 VNĐ không thẻ (D-12), trung thực thiết bị iOS (D-03).")

    # ------------------------------------------------------------------
    # SLIDE 6 — Kiến trúc tổng thể 4 biên tin cậy
    # ------------------------------------------------------------------
    s6 = prs.slides.add_slide(blank)
    add_chrome(
        s6,
        6,
        "Chương 3  |  Kiến trúc hệ thống",
        "Kiến trúc tổng thể 4 biên tin cậy",
        "Một codebase Next.js App Router, triển khai Vercel sin1, Cloudflare Workers AI và Supabase ap-southeast-1",
    )
    add_picture_fit(
        s6,
        FIG_DIR / "hinh_3_1_architecture.png",
        Inches(0.65),
        Inches(1.56),
        Inches(8.15),
        Inches(5.32),
        caption="Hình 3.1: Kiến trúc tổng thể 4 biên tin cậy của Ví Thông Minh",
    )
    add_rect(s6, Inches(9.05), Inches(1.56), Inches(3.63), Inches(5.02), fill_color=CARD_BG, radius=True)
    add_textbox(s6, Inches(9.28), Inches(1.78), Inches(3.18), Inches(0.36), "Stack khóa phiên bản (D-06)", size=14.5, bold=True, color=PRIMARY)
    add_bullets(
        s6,
        Inches(9.28),
        Inches(2.22),
        Inches(3.18),
        Inches(4.15),
        [
            ("PWA Client: ", "Next.js 16.5.3, React 19.3.1, TypeScript 6.0.3, Tailwind 4.3.5, IndexedDB ≤ 24h."),
            ("Backend API: ", "Route Handlers Node.js 24.x trên Vercel Hobby (vùng sin1, tắt AI training opt-out)."),
            ("AI Pipeline: ", "Cloudflare Workers AI Free (10.000 Neurons/ngày, ZDR, không thẻ)."),
            ("Dữ liệu: ", "Supabase Free (Singapore), PostgreSQL + RLS, 2 bucket private."),
            ("Tách adapter: ", "STTProvider & ExtractionProvider độc lập (D-07)."),
        ],
        size=12,
        space_after=10,
    )
    add_notes(s6, "Thời lượng: 60 giây. Dẫn theo 4 biên tin cậy trên Hình 3.1: PWA không bao giờ giữ secret hay gọi AI trực tiếp.")

    # ------------------------------------------------------------------
    # SLIDE 7 — Mô hình Use Case và phân quyền
    # ------------------------------------------------------------------
    s7 = prs.slides.add_slide(blank)
    add_chrome(
        s7,
        7,
        "Chương 3  |  Phân tích chức năng",
        "Mô hình Use Case và phân quyền tác nhân",
        "Tách bạch 3 nhóm người dùng: Người dùng cá nhân, Quản trị viên (/admin) và Tình nguyện viên (/research)",
    )
    add_picture_fit(
        s7,
        FIG_DIR / "hinh_3_2_uc_overview.png",
        Inches(0.65),
        Inches(1.56),
        Inches(5.65),
        Inches(4.92),
        caption="Hình 3.2: Sơ đồ Use Case tổng quan hệ thống",
    )
    add_picture_fit(
        s7,
        FIG_DIR / "hinh_3_3_uc_ai_flow.png",
        Inches(6.55),
        Inches(1.56),
        Inches(6.13),
        Inches(4.92),
        caption="Hình 3.3: Use Case luồng nhập giao dịch AI giọng nói",
    )
    add_textbox(
        s7,
        Inches(0.65),
        Inches(6.56),
        Inches(12.03),
        Inches(0.36),
        "Tham chiếu chi tiết trong báo cáo: Hình 3.9 (Phân hệ quản lý thu chi) và Hình 3.10 (Phân hệ quản trị PC & thu thập nghiên cứu /research).",
        size=11.5,
        italic=True,
        color=MUTED,
        align=PP_ALIGN.CENTER,
    )
    add_notes(s7, "Thời lượng: 50 giây. Nhấn mạnh Admin chỉ quản lý hệ thống/log sạch PII, không mặc định xem giao dịch cá nhân.")

    # ------------------------------------------------------------------
    # SLIDE 8 — Pipeline AI 2 tầng và quy tắc xác định
    # ------------------------------------------------------------------
    s8 = prs.slides.add_slide(blank)
    add_chrome(
        s8,
        8,
        "Chương 3  |  Trọng tâm AI",
        "Pipeline AI 2 tầng và bộ quy tắc tất định",
        "Tách STT → LLM JSON Schema → Zod → Quy tắc xác định → Bản nháp 3 nhánh (extract / clarify / reject)",
    )
    add_picture_fit(
        s8,
        FIG_DIR / "hinh_3_4_activity_ai.png",
        Inches(0.65),
        Inches(1.56),
        Inches(5.45),
        Inches(4.85),
        caption="Hình 3.4: Sơ đồ hoạt động Pipeline AI 2 tầng",
    )
    add_picture_fit(
        s8,
        FIG_DIR / "hinh_3_11_activity_rules_engine.png",
        Inches(6.35),
        Inches(1.56),
        Inches(6.33),
        Inches(4.85),
        caption="Hình 3.11: Bộ quy tắc xác định sau LLM",
    )
    add_rect(s8, Inches(0.65), Inches(6.50), Inches(12.03), Inches(0.44), fill_color=SOFT_GREEN, border_color=None, radius=True)
    add_textbox(
        s8,
        Inches(0.85),
        Inches(6.55),
        Inches(11.63),
        Inches(0.34),
        "Model khóa tại Gate 1:  STT @cf/openai/whisper-large-v3-turbo (P-01)   |   LLM @cf/meta/llama-3.3-70b-instruct-fp8-fast (P-02)   |   Hết quota → 503 PROVIDER_QUOTA_EXCEEDED",
        size=11.5,
        bold=True,
        color=PRIMARY,
        align=PP_ALIGN.CENTER,
        valign=MSO_ANCHOR.MIDDLE,
    )
    add_notes(s8, "Thời lượng: 60 giây. Giải thích rõ 5 chốt chặn tất định sau Zod: tiền/từ lóng, ngày/thứ Asia/Ho_Chi_Minh, ánh xạ merchant > keyword, xung đột mapping, chuẩn hóa ghi chú.")

    # ------------------------------------------------------------------
    # SLIDE 9 — Đảm bảo không tự lưu và Idempotency
    # ------------------------------------------------------------------
    s9 = prs.slides.add_slide(blank)
    add_chrome(
        s9,
        9,
        "Chương 3  |  An toàn giao dịch",
        "Human-in-the-loop (INV-01) và Idempotency (INV-04)",
        "AI không bao giờ ghi trực tiếp vào bảng transactions; xác nhận lặp hoặc mất mạng không tạo bản ghi trùng",
    )
    add_picture_fit(
        s9,
        FIG_DIR / "hinh_3_5_sequence_confirm.png",
        Inches(0.65),
        Inches(1.56),
        Inches(6.15),
        Inches(4.85),
        caption="Hình 3.5: Tuần tự xác nhận giao dịch idempotent",
    )
    add_picture_fit(
        s9,
        FIG_DIR / "hinh_3_6_state_draft.png",
        Inches(7.05),
        Inches(1.56),
        Inches(5.63),
        Inches(4.85),
        caption="Hình 3.6: Sơ đồ trạng thái bản nháp giao dịch",
    )
    add_badge(s9, Inches(0.65), Inches(6.50), Inches(5.85), Inches(0.42), "INV-01: Route AI tuyệt đối không có INSERT vào transactions", bg=PRIMARY, size=11)
    add_badge(s9, Inches(6.83), Inches(6.50), Inches(5.85), Inches(0.42), "INV-04: UNIQUE (user_id, request_id) → 201 lần 1, 200 replay lần 2", bg=ACCENT, size=11)
    add_notes(s9, "Thời lượng: 50 giây. Nhấn mạnh ràng buộc DB UNIQUE kết hợp kiểm tra mã 23505 xử lý race condition/nhấn đúp.")

    # ------------------------------------------------------------------
    # SLIDE 10 — Thiết kế CSDL vật lý và cô lập RLS
    # ------------------------------------------------------------------
    s10 = prs.slides.add_slide(blank)
    add_chrome(
        s10,
        10,
        "Chương 3  |  Cơ sở dữ liệu & Bảo mật",
        "Thiết kế CSDL PostgreSQL và cô lập bằng RLS",
        "Tách biệt schema public (nghiệp vụ) và schema research (chỉ service_role truy cập, fail-closed)",
    )
    add_picture_fit(
        s10,
        FIG_DIR / "hinh_3_8_erd_schemas.png",
        Inches(0.65),
        Inches(1.56),
        Inches(7.65),
        Inches(5.28),
        caption="Hình 3.8: Sơ đồ ERD schema public & research",
    )
    add_rect(s10, Inches(8.55), Inches(1.56), Inches(4.13), Inches(4.92), fill_color=CARD_BG, radius=True)
    add_textbox(s10, Inches(8.80), Inches(1.78), Inches(3.63), Inches(0.36), "Chốt chặn bảo mật & riêng tư", size=14.5, bold=True, color=PRIMARY)
    add_bullets(
        s10,
        Inches(8.80),
        Inches(2.22),
        Inches(3.63),
        Inches(3.9),
        [
            ("INV-05 (RLS): ", "mọi bảng người dùng kiểm tra auth.uid() = user_id."),
            ("INV-06 (Admin): ", "user_roles riêng + is_admin() server-side; chặn tự gán quyền admin."),
            ("INV-07 (ai_logs sạch): ", "không lưu audio, transcript, email hay signed URL."),
            ("D-15 (Storage): ", "2 bucket private app-audio & research-audio (public = false)."),
            ("Nghiên cứu: ", "schema research chặn anon (401) & authenticated (403); lưu giả danh hóa P-XXXX + băm SHA-256."),
        ],
        size=12,
        space_after=10,
    )
    add_textbox(
        s10,
        Inches(8.55),
        Inches(6.55),
        Inches(4.13),
        Inches(0.32),
        "Tham chiếu thêm: Hình 3.12 (Ngân sách/CSV) & Hình 3.13 (SSR/RLS).",
        size=10.5,
        italic=True,
        color=MUTED,
        align=PP_ALIGN.CENTER,
    )
    add_notes(s10, "Thời lượng: 45 giây. Chỉ rõ vì sao dùng thuật ngữ 'giả danh hóa' (không phải ẩn danh) do giọng nói mang đặc trưng sinh trắc học.")

    # ------------------------------------------------------------------
    # SLIDE 11 — Cải tiến kỹ thuật thực tế: WAV 16 kHz & khẩu ngữ
    # ------------------------------------------------------------------
    s11 = prs.slides.add_slide(blank)
    add_chrome(
        s11,
        11,
        "Chương 4  |  Cải tiến thực tế",
        "Chuẩn hóa âm thanh WAV 16 kHz và xử lý khẩu ngữ Việt",
        "Khắc phục sự cố thực tế trên Android và bổ sung kiểm tra chất lượng PCM/thời lượng container phía server",
    )
    add_picture_fit(
        s11,
        FIG_DIR / "hinh_4_1_wav_pipeline.png",
        Inches(0.65),
        Inches(1.58),
        Inches(12.03),
        Inches(3.25),
        caption="Hình 4.1: Chuỗi xử lý âm thanh WAV PCM 16 kHz mono và kiểm tra 2 lớp (client + server)",
    )
    add_table(
        s11,
        Inches(0.65),
        Inches(4.98),
        Inches(12.03),
        Inches(1.78),
        ["Hạng mục cải tiến", "Vấn đề thực tế gặp phải", "Giải pháp đã triển khai"],
        [
            ["Tối ưu < 5s & cắt lặng PCM", "Tranh chấp micro Android & khoảng lặng làm chậm STT/LLM", "Tắt SpeechRecognition/preview ngầm trên mobile; khử DC + cắt lặng [850ms, 9950ms]; catalog song song"],
            ["Khôi phục âm vị “Ý bạn là: ...”", "STT nghe lệch thanh điệu (“cơm sượng hệt hai mưới nghìn”)", "phonetic-restorer.ts + 4 cổng an toàn (giữ phương ngữ 3 miền, cấm bịa số) + chuyển 0ms"],
            ["Phương ngữ 3 miền & 250 mapping", "“Đổ xăng”, “xăng đan”, “bữa ni”, “hôm tê”, “năm chục bạc”", "Migration 0006 (250 rules, longest-match) + chip tiền nhanh 20k..500k cho câu thiếu tiền"],
        ],
        col_widths=[Inches(3.2), Inches(4.1), Inches(4.73)],
        font_size=11,
    )
    add_notes(s11, "Thời lượng: 60 giây. Nêu minh họa thật: từ audio 3,0s (~146 KB) 'đá tô phở' chuẩn hóa thành 'Ăn phở', 'hôm thứ năm này' sửa đúng ở commit d0c1a8f.")

    # ------------------------------------------------------------------
    # SLIDE 12 — Giao diện sản phẩm thực tế
    # ------------------------------------------------------------------
    s12 = prs.slides.add_slide(blank)
    add_chrome(
        s12,
        12,
        "Chương 4  |  Sản phẩm thực tế",
        "Giao diện sản phẩm — Phong cách Sổ tay sống",
        "Khung chờ chèn 4 ảnh chụp màn hình thật từ Android (Redmi Note 15 5G) và 1 ảnh PC Admin trước buổi bảo vệ",
    )
    phone_slots = [
        ("1. Ghi âm /app/voice", "Sóng âm 16 cột, cảnh báo PCM, toggle nhập chữ"),
        ("2. Xem lại bản nháp", "Số tiền 50.000 VND, danh mục, nút Xác nhận lưu"),
        ("3. Ngân sách tháng", "Hạn mức 80% / 100%, chỉ tính giao dịch exact"),
        ("4. Báo cáo & Xuất CSV", "Biểu đồ Recharts, CsvExportSheet (, / ;)"),
    ]
    for i, (label, desc) in enumerate(phone_slots):
        x = Inches(0.65 + i * 2.38)
        add_rect(s12, x, Inches(1.66), Inches(2.15), Inches(4.45), fill_color=CARD_TINT, border_color=PRIMARY, radius=True, border_pt=1.2)
        add_textbox(s12, x + Inches(0.1), Inches(1.88), Inches(1.95), Inches(0.4), f"[CHÈN ẢNH\nANDROID #{i+1}]", size=12, bold=True, color=ACCENT, align=PP_ALIGN.CENTER)
        add_textbox(s12, x + Inches(0.12), Inches(3.25), Inches(1.91), Inches(0.5), label, size=12, bold=True, color=PRIMARY, align=PP_ALIGN.CENTER)
        add_textbox(s12, x + Inches(0.14), Inches(3.85), Inches(1.87), Inches(1.3), desc, size=10.5, color=MUTED, align=PP_ALIGN.CENTER, line_spacing=1.25)

    add_rect(s12, Inches(10.17), Inches(1.66), Inches(2.51), Inches(4.45), fill_color=SOFT_GREEN, border_color=PRIMARY, radius=True, border_pt=1.2)
    add_textbox(s12, Inches(10.29), Inches(1.95), Inches(2.27), Inches(0.6), "[CHÈN ẢNH\nPC /admin]", size=12, bold=True, color=ACCENT, align=PP_ALIGN.CENTER)
    add_textbox(s12, Inches(10.29), Inches(3.15), Inches(2.27), Inches(0.5), "5. Quản trị PC", size=12.5, bold=True, color=PRIMARY, align=PP_ALIGN.CENTER)
    add_textbox(s12, Inches(10.31), Inches(3.75), Inches(2.23), Inches(1.6), "Bảng ai_logs sạch PII,\ndanh mục mặc định,\nuser_roles, mapping\n(không lộ giao dịch cá nhân)", size=10.5, color=INK, align=PP_ALIGN.CENTER, line_spacing=1.28)

    add_badge(s12, Inches(0.65), Inches(6.30), Inches(12.03), Inches(0.46), "Production live: https://smart-wallet-td.vercel.app  |  Đã cập nhật logo Logo_khong_nen.png & bộ icon PWA maskable (PR #18)", bg=PRIMARY, size=11.5)
    add_notes(s12, "Thời lượng: 50 giây. Trước khi bảo vệ, chèn 4 ảnh chụp trực tiếp từ Redmi Note 15 5G và 1 ảnh màn hình /admin từ PC.")

    # ------------------------------------------------------------------
    # SLIDE 13 — Kiểm thử phần mềm và bảo mật 4 tầng
    # ------------------------------------------------------------------
    s13 = prs.slides.add_slide(blank)
    add_chrome(
        s13,
        13,
        "Chương 4  |  Kiểm thử & Bảo mật",
        "Kiểm thử phần mềm và bảo mật 4 tầng (01/01/2027)",
        "Vượt đủ cổng INV-11, RLS/E2E và kiểm thử thật trên Android #1 + PC Admin; giữ trung thực trạng thái iOS",
    )
    add_picture_fit(
        s13,
        FIG_DIR / "hinh_4_3_testing_pipeline.png",
        Inches(0.65),
        Inches(1.58),
        Inches(5.75),
        Inches(4.95),
        caption="Hình 4.3: Quy trình kiểm thử 4 tầng (tham chiếu Hình 4.2 hạ tầng 0 VNĐ)",
    )
    metrics = [
        ("130 / 130", "Unit & Integration Tests\n(27 files, Vitest PASS, 0 lỗi lint/TS/build)", PRIMARY),
        ("19 / 19", "Bảo mật RLS & Storage\n(SEC-01..SEC-07, 0 secret ở .next/static)", PRIMARY_LIGHT),
        ("16 / 16", "Kiểm thử API E2E\n(401, 403, idempotency 201/200, CSV BOM)", PRIMARY),
        ("< 3,5 s p95", "Độ trễ LLM B3 sau tối ưu\n(Dev p50 2,63 s / p95 3,44 s; OOS p95 2,87 s)", ACCENT),
    ]
    positions = [
        (Inches(6.68), Inches(1.58)),
        (Inches(9.78), Inches(1.58)),
        (Inches(6.68), Inches(3.28)),
        (Inches(9.78), Inches(3.28)),
    ]
    for (val, lbl, col), (px, py) in zip(metrics, positions):
        add_rect(s13, px, py, Inches(2.90), Inches(1.48), fill_color=CARD_BG, border_color=col, radius=True, border_pt=1.6)
        add_textbox(s13, px + Inches(0.15), py + Inches(0.18), Inches(2.60), Inches(0.55), val, size=24, bold=True, color=col, align=PP_ALIGN.CENTER)
        add_textbox(s13, px + Inches(0.15), py + Inches(0.76), Inches(2.60), Inches(0.62), lbl, size=10.5, color=INK, align=PP_ALIGN.CENTER, line_spacing=1.2)

    add_rect(s13, Inches(6.68), Inches(4.98), Inches(6.00), Inches(1.55), fill_color=SOFT_GREEN, border_color=PRIMARY, radius=True)
    add_bullets(
        s13,
        Inches(6.88),
        Inches(5.12),
        Inches(5.60),
        Inches(1.30),
        [
            ("Android #1 (PASS 10/10): ", "Redmi Note 15 5G, HyperOS 4.0.9.0, Chrome 159."),
            ("PC Admin (PASS): ", "Acer Nitro AN515-55, Windows 11 Pro."),
            ("iOS (D-03): ", "NEEDS REAL IPHONE VERIFICATION (chưa mượn máy thật)."),
        ],
        size=11.5,
        space_after=6,
    )
    add_notes(s13, "Thời lượng: 45 giây. Báo cáo số liệu kiểm thử mới nhất ngày 31/12/2026: 112/112 unit test (26 files), 19/19 RLS, 16/16 E2E, Android #1 & PC Admin PASS. Nhấn mạnh iOS chưa xác minh trên máy thật.")

    # ------------------------------------------------------------------
    # SLIDE 14 — Thiết kế thực nghiệm và chống rò rỉ
    # ------------------------------------------------------------------
    s14 = prs.slides.add_slide(blank)
    add_chrome(
        s14,
        14,
        "Chương 5  |  Giao thức đánh giá",
        "Thiết kế bộ dữ liệu và giao thức chống rò rỉ",
        "Chia tách người nói (speaker-disjoint) và khóa tập Test giữ kín chạy đúng một lần tại Gate 5",
    )
    add_picture_fit(
        s14,
        FIG_DIR / "hinh_5_1_eval_protocol.png",
        Inches(0.65),
        Inches(1.56),
        Inches(7.15),
        Inches(5.26),
        caption="Hình 5.1: Giao thức đánh giá tách tầng và chống rò rỉ dữ liệu (INV-10)",
    )
    add_rect(s14, Inches(8.05), Inches(1.56), Inches(4.63), Inches(5.00), fill_color=CARD_BG, radius=True)
    add_textbox(s14, Inches(8.30), Inches(1.78), Inches(4.13), Inches(0.36), "Cấu trúc bộ dữ liệu đã chốt (D-11)", size=14.5, bold=True, color=PRIMARY)
    add_bullets(
        s14,
        Inches(8.30),
        Inches(2.24),
        Inches(4.13),
        Inches(3.60),
        [
            ("100 clip giọng nói thật: ", "10 người × 10 clip (4 rõ, 3 tự nhiên, 3 khó), tách cứng 5 người Dev / 5 người Test."),
            ("Ngân hàng câu tách biệt: ", "kiểm tra trùng lặp 4-gram / Jaccard giữa Dev và Test."),
            ("50 câu biên (Edge-50): ", "báo cáo riêng, không gộp vào Test-50."),
            ("20 câu ngoài phạm vi (OOS-20): ", "kiểm tra hành vi reject an toàn, báo cáo riêng."),
            ("Khóa cứng INV-10: ", "eval:stt / eval:ai / export:research chặn tập Test khi thiếu cờ freeze."),
        ],
        size=12,
        space_after=9,
    )
    add_badge(s14, Inches(8.30), Inches(5.96), Inches(4.13), Inches(0.40), "Tham chiếu: Hình 3.14 (Đồng thuận A/B tách biệt)", bg=PRIMARY_LIGHT, size=10.5)
    add_notes(s14, "Thời lượng: 50 giây. Nhấn mạnh nguyên tắc trung thực học thuật INV-10: không dùng confidence tự khai của LLM, không gộp ca clarify/reject đúng vào lỗi, không bỏ mẫu lỗi kỹ thuật.")

    # ------------------------------------------------------------------
    # SLIDE 15 — Kết quả Ablation B0–B3 và an toàn OOS (Sơ bộ Dev)
    # ------------------------------------------------------------------
    s15 = prs.slides.add_slide(blank)
    add_chrome(
        s15,
        15,
        "Chương 5  |  Kết quả sơ bộ (Dev-50 & OOS-20)",
        "Kết quả Ablation B0–B3 và an toàn OOS (sơ bộ trên văn bản)",
        "Lưu ý trung thực: đây là kết quả trên Dev-50 & OOS-20; tập Test-50 giữ kín sẽ cập nhật sau Gate 5",
    )
    add_picture_fit(
        s15,
        FIG_DIR / "hinh_5_2_dev_ablation.png",
        Inches(0.65),
        Inches(1.56),
        Inches(6.05),
        Inches(3.75),
        caption="Hình 5.2: Ablation B0–B3 trên Dev-50 (văn bản)",
    )
    add_picture_fit(
        s15,
        FIG_DIR / "hinh_5_3_oos_safety.png",
        Inches(6.95),
        Inches(1.56),
        Inches(5.73),
        Inches(3.75),
        caption="Hình 5.3: An toàn từ chối trên OOS-20 (văn bản)",
    )
    add_table(
        s15,
        Inches(0.65),
        Inches(5.45),
        Inches(12.03),
        Inches(1.42),
        ["Cấu hình", "Nhóm (a) đúng", "Nhóm (b) làm rõ/từ chối đúng", "Nhóm (c) sai", "Nhóm (d) lỗi KT", "Tiền đúng", "Ngày đúng", "Danh mục đúng"],
        [
            ["B0 (Regex thuần)", "0/50", "6/50", "44/50", "0/50", "0/44", "44/44", "28/44"],
            ["B1 (LLM tự do)", "1/50", "0/50", "47/50", "2/50", "38/43", "4/43", "11/43"],
            ["B2 (LLM + Schema)", "24/50", "0/50", "26/50", "0/50", "34/44", "38/44", "30/44"],
            ["B3 (Pipeline đầy đủ)", "44/50", "6/50", "0/50", "0/50", "44/44 (100%)", "44/44", "44/44"],
        ],
        col_widths=[Inches(2.35), Inches(1.28), Inches(2.25), Inches(1.2), Inches(1.25), Inches(1.25), Inches(1.2), Inches(1.25)],
        font_size=10.5,
    )
    add_notes(s15, "Thời lượng: 75 giây. Nhấn mạnh B3 đạt 44/50 nhóm (a) + 6/50 nhóm (b) = 50/50 trên Dev-50 (p95 = 3.442 ms), 49/50 trên Edge-50 và 20/20 reject đúng trên OOS. LUÔN nói rõ đây là số liệu sơ bộ Dev/Edge/OOS văn bản, KHÔNG phải tập Test.")

    # ------------------------------------------------------------------
    # SLIDE 16 — Phân tích lỗi điển hình và khảo sát RQ3
    # ------------------------------------------------------------------
    s16 = prs.slides.add_slide(blank)
    add_chrome(
        s16,
        16,
        "Chương 5  |  Phân tích biên lỗi & Khảo sát RQ3",
        "Hoàn thiện 4 biên lỗi Dev-50, ca xung đột Edge-50 và khảo sát AB/BA",
        "Minh bạch cách khắc phục 4 biên lỗi Dev-50 và ca xung đột danh mục duy nhất trên Edge-50 (49/50)",
    )
    add_table(
        s16,
        Inches(0.65),
        Inches(1.60),
        Inches(6.55),
        Inches(4.35),
        ["Mã & Câu biên (Dev / Edge)", "Trạng thái B3", "Cơ chế xử lý tất định"],
        [
            ["DEV-023 (“Mới đóng tiền mạng wifi tháng mười hai...”)", "Đạt (exact T)", "Chuẩn hóa kỳ tháng trùng hiện tại & tiền tố “Mới/Vừa” về hôm nay."],
            ["DEV-035 (“...mua cái nồi cơm điện...”) & “xăng đan”", "Đạt (Nhà ở / Mua sắm)", "Thuật toán bao hàm cụm dài hơn (longest-match subsumption)."],
            ["DEV-038 (“...một chai rưỡi lận”) & DEV-045 (thiếu tiền)", "Đạt (extract / clarify)", "Nâng từ lóng rõ nghĩa; cứu câu đơn thiếu tiền sang clarify + chip tiền."],
            ["EDGE-042 (“Mua sách và uống cà phê tại quán cà phê sách 120k”)", "Xung đột (1/50 nhóm c)", "Tiền/ngày đúng; bật mappingConflict=true hiện cả Học tập & Ăn uống (D-10)."],
        ],
        col_widths=[Inches(2.85), Inches(1.45), Inches(2.25)],
        font_size=10.2,
    )
    add_badge(s16, Inches(0.65), Inches(6.14), Inches(6.55), Inches(0.46), "Edge-50 (B3): a=37/50, b=12/50, c=1/50 (98,0%)  |  OOS-20 (B3): reject đúng 20/20", bg=PRIMARY_LIGHT, size=10.5)

    add_picture_fit(
        s16,
        FIG_DIR / "hinh_5_4_abba_user_study.png",
        Inches(7.45),
        Inches(1.60),
        Inches(5.23),
        Inches(4.40),
        caption="Hình 5.4: Thiết kế khảo sát người dùng AB/BA (RQ3)",
    )
    add_badge(s16, Inches(7.45), Inches(6.14), Inches(5.23), Inches(0.46), "[DATA: RQ3] Chờ thu thập 5–10 tình nguyện viên (/app/study)", bg=ACCENT, size=10.5)
    add_notes(s16, "Thời lượng: 55 giây. Thể hiện sự trung thực học thuật khi mổ xẻ đúng 4 ca sai trên Dev-50 (DEV-023/035/038/045) và nhắc RQ3 đang chờ hoàn tất khảo sát AB/BA thật.")

    # ------------------------------------------------------------------
    # SLIDE 17 — Kết luận, hạn chế và hướng phát triển
    # ------------------------------------------------------------------
    s17 = prs.slides.add_slide(blank)
    add_chrome(
        s17,
        17,
        "Chương 6  |  Kết luận",
        "Kết luận, hạn chế thực tế và hướng phát triển",
        "Tổng kết những gì đã đạt được, thừa nhận giới hạn trung thực và lộ trình mở rộng sau luận văn",
    )
    cols = [
        (
            "Kết quả đã đạt được",
            PRIMARY,
            [
                "Hoàn thiện PWA Ví Thông Minh live (https://smart-wallet-td.vercel.app), ngân sách 0 VNĐ/tháng không thẻ.",
                "Pipeline AI 2 tầng < 5s, 250 mapping mặc định, phương ngữ 3 miền & khôi phục âm vị “Ý bạn là: ...” 0ms.",
                "Vượt 130/130 unit test (27 files), 19/19 RLS, 16/16 E2E; Android #1 & PC Admin PASS.",
                "Sơ bộ B3: Dev-50 đạt 50/50 (44a + 6b, p95 3,44 s), Edge-50 đạt 49/50 (98%), OOS-20 đạt 20/20.",
            ],
        ),
        (
            "5 hạn chế trung thực",
            ACCENT,
            [
                "iOS chưa xác minh trên iPhone thật (NEEDS REAL IPHONE VERIFICATION, D-03).",
                "Chưa hoàn tất thu 100 clip giọng nói thật & chạy tập Test-50 (Gate 5).",
                "Độ trễ nối tiếp STT + LLM ở mức TB 5,24 s (p95: 7,80 s) trên gói miễn phí.",
                "Chưa hỗ trợ nhiều giao dịch trong một câu nói.",
                "Quy mô mẫu nhỏ (100 clip, 5–10 khảo sát AB/BA), không suy rộng quá cỡ mẫu.",
            ],
        ),
        (
            "Hướng phát triển",
            PRIMARY_LIGHT,
            [
                "Mở chế độ tách nhiều giao dịch thành danh sách bản nháp hàng loạt (vẫn giữ bước xác nhận).",
                "Kiểm thử đầy đủ trên iPhone thật (Safari tab + Home Screen PWA).",
                "Khảo sát mô hình STT/LLM nhẹ cục bộ để giảm độ trễ mạng và phụ thuộc quota.",
                "Hoàn thiện phân tích lỗi theo vùng miền giọng nói và cập nhật bộ từ lóng theo phiên bản.",
            ],
        ),
    ]
    for i, (heading, col, bullets) in enumerate(cols):
        x = Inches(0.65 + i * 4.10)
        add_rect(s17, x, Inches(1.66), Inches(3.83), Inches(4.95), fill_color=CARD_BG, border_color=col, radius=True, border_pt=1.4)
        add_rect(s17, x, Inches(1.66), Inches(3.83), Inches(0.55), fill_color=col, border_color=None)
        add_textbox(s17, x + Inches(0.18), Inches(1.72), Inches(3.47), Inches(0.42), heading, size=14.5, bold=True, color=WHITE, valign=MSO_ANCHOR.MIDDLE)
        add_bullets(s17, x + Inches(0.20), Inches(2.40), Inches(3.43), Inches(4.0), bullets, size=12, space_after=10, line_spacing=1.28)
    add_notes(s17, "Thời lượng: 45 giây. Tóm tắt mạch lạc kết quả, hạn chế (nêu thẳng iOS + Gate 5 chưa chạy + độ trễ), và hướng phát triển thực tế.")

    # ------------------------------------------------------------------
    # SLIDE 18 — Cảm ơn và mời Hội đồng đặt câu hỏi
    # ------------------------------------------------------------------
    s18 = prs.slides.add_slide(blank)
    set_bg(s18, PRIMARY)
    add_rect(s18, Inches(1.1), Inches(0.95), Inches(11.13), Inches(5.6), fill_color=BG_PAPER, border_color=ACCENT, radius=True, border_pt=1.8)
    add_picture_fit(s18, LOGO_PATH, Inches(5.95), Inches(1.32), Inches(1.45), Inches(1.2), frame=False)
    add_textbox(
        s18,
        Inches(1.5),
        Inches(2.52),
        Inches(10.33),
        Inches(1.15),
        "Cảm ơn Quý Thầy/Cô trong Hội đồng\nđã lắng nghe!",
        size=34,
        bold=True,
        color=PRIMARY,
        align=PP_ALIGN.CENTER,
        line_spacing=1.2,
    )
    add_rect(s18, Inches(5.67), Inches(3.86), Inches(2.0), Inches(0.06), fill_color=ACCENT, border_color=None)
    add_textbox(
        s18,
        Inches(1.6),
        Inches(4.06),
        Inches(10.13),
        Inches(0.75),
        "Kính mời Quý Thầy/Cô đặt câu hỏi phản biện và góp ý cho đề tài.\nỨng dụng trực tuyến:  https://smart-wallet-td.vercel.app",
        size=15,
        color=INK,
        align=PP_ALIGN.CENTER,
        line_spacing=1.45,
    )
    add_rect(s18, Inches(5.2), Inches(4.98), Inches(2.93), Inches(1.22), fill_color=CARD_TINT, border_color=PRIMARY, radius=True, border_pt=1.2)
    add_textbox(
        s18,
        Inches(5.32),
        Inches(5.16),
        Inches(2.69),
        Inches(0.86),
        "[CHÈN MÃ QR]\nMở nhanh Ví Thông Minh\ntrên điện thoại",
        size=11.5,
        bold=True,
        color=PRIMARY,
        align=PP_ALIGN.CENTER,
        valign=MSO_ANCHOR.MIDDLE,
    )
    add_textbox(
        s18,
        Inches(1.1),
        Inches(6.78),
        Inches(11.13),
        Inches(0.32),
        "Nguyễn Thành Đạt (B2303806)  |  GVHD: ThS. Võ Huỳnh Trâm  |  Trường CNTT&TT, Đại học Cần Thơ",
        size=11,
        color=WHITE,
        align=PP_ALIGN.CENTER,
    )
    add_notes(s18, "Thời lượng: 15 giây. Cảm ơn Hội đồng; giữ sẵn video demo dự phòng và mã QR mở live PWA.")

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    prs.save(str(OUT_PATH))
    print(f"SAVED: {OUT_PATH} ({len(prs.slides)} slides, {OUT_PATH.stat().st_size:,} bytes)")


if __name__ == "__main__":
    build_deck()
