"""
Kết xuất bản thảo Luận văn tốt nghiệp Ví Thông Minh (Smart Wallet) sang Microsoft Word (.docx)
theo quy chuẩn Trường CNTT&TT, Đại học Cần Thơ:
  - Khổ A4 (210 x 297 mm), lề trái 3,5 cm, phải 2,0 cm, trên 2,5 cm, dưới 2,5 cm
  - Font Times New Roman 13 pt (gán đầy đủ ascii / hAnsi / cs / eastAsia), giãn dòng 1.35
  - Bảng Word native theo chuẩn booktabs (kẻ ngang trên / dưới tiêu đề / đáy, lặp tiêu đề w:tblHeader, w:cantSplit)
  - Nhúng tự động 21 hình PNG (19 sơ đồ UML/KTPM + 2 biểu đồ thực nghiệm 300 DPI) theo thứ tự tăng dần nghiêm ngặt
  - Trường Mục lục tự động Word (TOC) ở phần đầu báo cáo
"""

from pathlib import Path
import re
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Cm, Pt, RGBColor
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
THESIS_DIR = ROOT / "docs" / "thesis"
FIG_DIR = THESIS_DIR / "figures"
OUT_DOCX = THESIS_DIR / "BAO_CAO_LUAN_VAN_VI_THONG_MINH_DRAFT.docx"

PRINTABLE_WIDTH_CM = 15.5  # 21.0 - 3.5 - 2.0
FONT_NAME = "Times New Roman"

# Ánh xạ thứ tự khối Mermaid trong từng chương sang file PNG tương ứng
CHAPTER_MERMAID_MAP = {
    "chuong_3_phan_tich_thiet_ke.md": [
        ("hinh_3_1_architecture.png", "Hình 3.1. Kiến trúc tổng thể và bốn biên tin cậy của hệ thống Ví Thông Minh"),
        ("hinh_3_4_activity_ai.png", "Hình 3.4. Sơ đồ hoạt động luồng nhập giao dịch AI và phân nhánh ba trạng thái"),
        ("hinh_3_5_sequence_confirm.png", "Hình 3.5. Sơ đồ tuần tự luồng Voice AI và xác nhận lưu idempotent"),
        ("hinh_3_6_state_draft.png", "Hình 3.6. Sơ đồ máy trạng thái vòng đời bản nháp giao dịch AI"),
        ("hinh_3_7_class_adapter.png", "Hình 3.7. Sơ đồ lớp kiến trúc Adapter và bộ quy tắc xác định"),
        ("hinh_3_8_erd_schemas.png", "Hình 3.8. Sơ đồ thực thể kết hợp các bảng cốt lõi hai schema public và research"),
    ],
    "chuong_4_trien_khai_kiem_thu.md": [
        ("hinh_4_1_wav_pipeline.png", "Hình 4.1. Luồng tiền xử lý âm thanh WAV PCM 16-bit 16 kHz mono trên trình duyệt"),
    ],
    "chuong_5_khung_thuc_nghiem.md": [
        ("hinh_5_1_eval_protocol.png", "Hình 5.1. Sơ đồ giao thức đánh giá tách tầng speaker-disjoint và khóa Gate 5"),
    ],
}

# Hình chèn theo neo mục/tiêu đề (giữ thứ tự đánh số tăng dần nghiêm ngặt 3.1..3.14, 4.1..4.3, 5.1..5.4)
ANCHOR_FIGURES = {
    "chuong_3_phan_tich_thiet_ke.md": {
        "## 3.4. Thiết kế quy trình AI hai tầng": [
            ("hinh_3_2_uc_overview.png", "Hình 3.2. Sơ đồ Use Case tổng quát 18 ca sử dụng và các tác nhân của hệ thống Ví Thông Minh"),
            ("hinh_3_3_uc_ai_flow.png", "Hình 3.3. Sơ đồ Use Case phân rã cụm Nhập giao dịch bằng AI (UC-03 đến UC-06)"),
        ],
        "### 3.6.2. Luồng quy tắc xác định và kiểm soát ngân sách, xuất CSV": [
            ("hinh_3_9_uc_finance_core.png", "Hình 3.9. Sơ đồ Use Case cụm Quản lý thu chi, ngân sách và báo cáo (UC-07 đến UC-13)"),
            ("hinh_3_10_uc_admin_research.png", "Hình 3.10. Sơ đồ Use Case phân hệ Quản trị PC và Thực nghiệm nghiên cứu (UC-14 đến UC-18)"),
        ],
        "### 3.6.3. Xác thực phân quyền SSR/RLS và luồng đồng thuận nghiên cứu": [
            ("hinh_3_11_activity_rules_engine.png", "Hình 3.11. Sơ đồ hoạt động bộ quy tắc xác định DeterministicRulesEngine"),
            ("hinh_3_12_activity_budget_csv.png", "Hình 3.12. Sơ đồ hoạt động kiểm soát ngân sách tháng và xuất CSV an toàn"),
        ],
        "## 3.7. Thiết kế hợp đồng API và chuẩn hóa mã lỗi": [
            ("hinh_3_13_sequence_auth_rls.png", "Hình 3.13. Sơ đồ tuần tự xác thực SSR, kiểm tra quyền Admin và cô lập RLS"),
            ("hinh_3_14_activity_research_consent.png", "Hình 3.14. Sơ đồ hoạt động thu mẫu nghiên cứu với đồng thuận A/B tách biệt và rút dữ liệu"),
        ],
    },
    "chuong_4_trien_khai_kiem_thu.md": {
        "## 4.4. Kết quả kiểm thử phần mềm toàn diện": [
            ("hinh_4_2_deployment_topology.png", "Hình 4.2. Sơ đồ triển khai vật lý và cấu trúc chi phí 0 VNĐ/tháng của hệ thống"),
        ],
        "Trước hết, Bảng 4.3": [
            ("hinh_4_3_testing_pipeline.png", "Hình 4.3. Quy trình kiểm thử xác minh bốn tầng độc lập theo bất biến INV-11"),
        ],
    },
    "chuong_5_khung_thuc_nghiem.md": {
        "## 5.4. Khung bảng kết quả chính thức": [
            ("hinh_5_2_dev_ablation.png", "Hình 5.2. So sánh hiệu năng Ablation B0 đến B3 trên tập phát triển (Dev, n = 50)"),
            ("hinh_5_3_oos_safety.png", "Hình 5.3. Phân bố bốn nhóm kết quả trên Dev-50 và tỷ lệ từ chối đúng trên OOS-20"),
        ],
        "## 5.5. Thảo luận kết quả": [
            ("hinh_5_4_abba_user_study.png", "Hình 5.4. Thiết kế khảo sát người dùng đối chứng chéo AB/BA cho câu hỏi nghiên cứu RQ3"),
        ],
    },
}


def set_run_font(run, name: str = FONT_NAME, size_pt: float = 13, bold: bool = False, italic: bool = False, color=None):
    run.font.name = name
    run.font.size = Pt(size_pt)
    run.bold = bold
    run.italic = italic
    if color is not None:
        run.font.color.rgb = color
    rPr = run._r.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rFonts.set(qn(attr), name)


def add_page_number_field(paragraph):
    run = paragraph.add_run()
    set_run_font(run, size_pt=11, color=RGBColor(0x33, 0x41, 0x55))
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = " PAGE "
    fld_sep = OxmlElement("w:fldChar")
    fld_sep.set(qn("w:fldCharType"), "separate")
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    run._r.append(fld_begin)
    run._r.append(instr)
    run._r.append(fld_sep)
    run._r.append(fld_end)


def add_toc_field(doc: Document):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(6)
    run = p.add_run()
    set_run_font(run, size_pt=12)
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = ' TOC \\o "1-3" \\h \\z \\u '
    fld_sep = OxmlElement("w:fldChar")
    fld_sep.set(qn("w:fldCharType"), "separate")
    hint = p.add_run("(Mở tệp bằng Microsoft Word, nhấn Ctrl + A rồi nhấn F9 để cập nhật Mục lục và số trang tự động.)")
    set_run_font(hint, size_pt=11, italic=True, color=RGBColor(0x64, 0x74, 0x8B))
    run_end = p.add_run()
    set_run_font(run_end, size_pt=12)
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    run._r.append(fld_begin)
    run._r.append(instr)
    run._r.append(fld_sep)
    run_end._r.append(fld_end)


def configure_section_margins(section):
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    section.left_margin = Cm(3.5)
    section.right_margin = Cm(2.0)
    section.top_margin = Cm(2.5)
    section.bottom_margin = Cm(2.5)
    section.header_distance = Cm(1.25)
    section.footer_distance = Cm(1.25)


def set_cell_margins(cell, top=60, bottom=60, left=80, right=80):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement("w:tcMar")
    for edge, val in (("top", top), ("bottom", bottom), ("left", left), ("right", right)):
        node = OxmlElement(f"w:{edge}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tcMar.append(node)
    tcPr.append(tcMar)


def apply_booktabs_borders(table):
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        '  <w:top w:val="single" w:sz="10" w:space="0" w:color="0F172A"/>'
        '  <w:bottom w:val="single" w:sz="10" w:space="0" w:color="0F172A"/>'
        '  <w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
        '  <w:left w:val="none"/>'
        '  <w:right w:val="none"/>'
        '  <w:insideV w:val="none"/>'
        '</w:tblBorders>'
    )
    old = tblPr.find(qn("w:tblBorders"))
    if old is not None:
        tblPr.remove(old)
    tblPr.append(borders)


def set_row_borders(row, bottom_sz="8", bottom_color="0F172A"):
    for cell in row.cells:
        tcPr = cell._tc.get_or_add_tcPr()
        tcBorders = parse_xml(
            f'<w:tcBorders {nsdecls("w")}>'
            f'  <w:bottom w:val="single" w:sz="{bottom_sz}" w:space="0" w:color="{bottom_color}"/>'
            '</w:tcBorders>'
        )
        old = tcPr.find(qn("w:tcBorders"))
        if old is not None:
            tcPr.remove(old)
        tcPr.append(tcBorders)


def set_row_flags(row, is_header=False):
    trPr = row._tr.get_or_add_trPr()
    trPr.append(OxmlElement("w:cantSplit"))
    if is_header:
        trPr.append(OxmlElement("w:tblHeader"))


def clean_md_links(text: str) -> str:
    # Chuyển [label](file:///...) -> label
    return re.sub(r"\[([^\]]+)\]\((?:file:///|https?://)[^)]+\)", r"\1", text)


def add_inline_formatted(paragraph, raw_text: str, size_pt: float = 13, base_bold: bool = False, base_italic: bool = False):
    text = clean_md_links(raw_text)
    pattern = re.compile(r"(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\$[^$]+\$)")
    pos = 0
    for m in pattern.finditer(text):
        if m.start() > pos:
            r = paragraph.add_run(text[pos : m.start()])
            set_run_font(r, size_pt=size_pt, bold=base_bold, italic=base_italic)
        tok = m.group(0)
        if tok.startswith("**") and tok.endswith("**"):
            # Xử lý lồng nhau (ví dụ **Người dùng (`User`)**) để không lộ dấu backtick
            add_inline_formatted(paragraph, tok[2:-2], size_pt=size_pt, base_bold=True, base_italic=base_italic)
        elif tok.startswith("`") and tok.endswith("`"):
            r = paragraph.add_run(tok[1:-1])
            set_run_font(r, name="Consolas", size_pt=max(7.5, size_pt - 1.5), bold=base_bold, color=RGBColor(0x0F, 0x17, 0x2A))
        elif tok.startswith("*") and tok.endswith("*"):
            add_inline_formatted(paragraph, tok[1:-1], size_pt=size_pt, base_bold=base_bold, base_italic=True)
        elif tok.startswith("$") and tok.endswith("$"):
            r = paragraph.add_run(tok[1:-1].replace("\\text", "").replace("\\", ""))
            set_run_font(r, size_pt=size_pt, bold=base_bold, italic=True)
        pos = m.end()
    if pos < len(text):
        r = paragraph.add_run(text[pos:])
        set_run_font(r, size_pt=size_pt, bold=base_bold, italic=base_italic)


def add_picture_with_caption(doc: Document, filename: str, caption: str, max_width_cm: float = 15.2, max_height_cm: float = 19.5):
    img_path = FIG_DIR / filename
    if not img_path.exists():
        p = doc.add_paragraph()
        r = p.add_run(f"[THIẾU HÌNH ẢNH: {filename}]")
        set_run_font(r, size_pt=11, italic=True, color=RGBColor(0xDC, 0x26, 0x26))
        return

    with Image.open(img_path) as im:
        w_px, h_px = im.size
        dpi_info = im.info.get("dpi")
    if dpi_info and float(dpi_info[0]) >= 250.0:
        natural_w_cm = (w_px / float(dpi_info[0])) * 2.54
    else:
        natural_w_cm = (w_px / 288.0) * 2.54
    ratio = h_px / max(1, w_px)
    width_cm = min(max_width_cm, natural_w_cm * 1.05)
    height_cm = width_cm * ratio
    if height_cm > max_height_cm:
        height_cm = max_height_cm
        width_cm = height_cm / ratio

    p_img = doc.add_paragraph()
    p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_img.paragraph_format.space_before = Pt(8)
    p_img.paragraph_format.space_after = Pt(4)
    p_img.paragraph_format.keep_with_next = True
    p_img.add_run().add_picture(str(img_path), width=Cm(width_cm))

    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_cap.paragraph_format.space_before = Pt(2)
    p_cap.paragraph_format.space_after = Pt(10)
    r = p_cap.add_run(caption)
    set_run_font(r, size_pt=11, italic=True, color=RGBColor(0x33, 0x41, 0x55))


def compute_col_widths(rows: list[list[str]], total_cm: float = PRINTABLE_WIDTH_CM) -> list[float]:
    n_cols = len(rows[0])
    weights = []
    for c in range(n_cols):
        lens = [len(clean_md_links(r[c])) if c < len(r) else 0 for r in rows]
        avg_len = sum(lens) / max(1, len(lens))
        max_len = max(lens) if lens else 1
        weights.append(max(4.0, min(42.0, avg_len * 0.65 + max_len * 0.35)))
    total_w = sum(weights)
    return [total_cm * (w / total_w) for w in weights]


def add_markdown_table(doc: Document, table_lines: list[str], caption: str | None = None):
    rows = []
    for idx, line in enumerate(table_lines):
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if idx == 1 and all(re.match(r"^:?-{2,}:?$", c.replace(" ", "")) for c in cells):
            continue
        rows.append(cells)
    if not rows or not rows[0]:
        return

    n_cols = max(len(r) for r in rows)
    normalized_rows = [r + [""] * (n_cols - len(r)) for r in rows]
    col_widths_cm = compute_col_widths(normalized_rows)

    if caption:
        p_cap = doc.add_paragraph()
        p_cap.paragraph_format.space_before = Pt(8)
        p_cap.paragraph_format.space_after = Pt(3)
        p_cap.paragraph_format.keep_with_next = True
        r = p_cap.add_run(caption)
        set_run_font(r, size_pt=11, bold=True, color=RGBColor(0x0F, 0x17, 0x2A))

    table = doc.add_table(rows=len(normalized_rows), cols=n_cols)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    apply_booktabs_borders(table)

    tblPr = table._tbl.tblPr
    total_dxa = int(round(PRINTABLE_WIDTH_CM * 567))
    old_tblW = tblPr.find(qn("w:tblW"))
    if old_tblW is not None:
        tblPr.remove(old_tblW)
    tblPr.append(parse_xml(f'<w:tblW {nsdecls("w")} w:w="{total_dxa}" w:type="dxa"/>'))
    tblLayout = parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>')
    tblPr.append(tblLayout)

    # Ghi đè chính xác w:tblGrid/w:gridCol theo đơn vị dxa (1 cm ≈ 567 dxa) để Word/LibreOffice không ép cột hẹp
    col_dxa = [max(450, int(round(w * 567))) for w in col_widths_cm]
    old_grid = table._tbl.find(qn("w:tblGrid"))
    if old_grid is not None:
        table._tbl.remove(old_grid)
    new_grid = OxmlElement("w:tblGrid")
    for w_dxa in col_dxa:
        gc = OxmlElement("w:gridCol")
        gc.set(qn("w:w"), str(w_dxa))
        new_grid.append(gc)
    tblPr.addnext(new_grid)

    font_size = 7.5 if n_cols >= 11 else (8.5 if n_cols >= 9 else (9.5 if n_cols >= 7 else 10.5))

    for r_idx, row_data in enumerate(normalized_rows):
        row = table.rows[r_idx]
        is_hdr = r_idx == 0
        set_row_flags(row, is_header=is_hdr)
        if is_hdr:
            set_row_borders(row, bottom_sz="8", bottom_color="0F172A")
        for c_idx, val in enumerate(row_data):
            cell = row.cells[c_idx]
            tcPr = cell._tc.get_or_add_tcPr()
            old_tcW = tcPr.find(qn("w:tcW"))
            if old_tcW is not None:
                tcPr.remove(old_tcW)
            tcPr.append(parse_xml(f'<w:tcW {nsdecls("w")} w:w="{col_dxa[c_idx]}" w:type="dxa"/>'))
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            set_cell_margins(cell, top=45, bottom=45, left=45, right=45)
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.15
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            add_inline_formatted(p, val, size_pt=font_size, base_bold=is_hdr)

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(4)


def add_cover_page(doc: Document, is_inner: bool = False):
    p_top = doc.add_paragraph()
    p_top.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_top.paragraph_format.space_before = Pt(18)
    p_top.paragraph_format.space_after = Pt(4)
    r1 = p_top.add_run("BỘ GIÁO DỤC VÀ ĐÀO TẠO\nTRƯỜNG ĐẠI HỌC CẦN THƠ\n")
    set_run_font(r1, size_pt=13, bold=False)
    r2 = p_top.add_run("TRƯỜNG CÔNG NGHỆ THÔNG TIN VÀ TRUYỀN THÔNG")
    set_run_font(r2, size_pt=13, bold=True)

    p_line = doc.add_paragraph()
    p_line.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_line.paragraph_format.space_after = Pt(40)
    rl = p_line.add_run("─────────────────────")
    set_run_font(rl, size_pt=11, color=RGBColor(0x0F, 0x76, 0x6E))

    p_type = doc.add_paragraph()
    p_type.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_type.paragraph_format.space_before = Pt(16)
    p_type.paragraph_format.space_after = Pt(14)
    rt = p_type.add_run("LUẬN VĂN TỐT NGHIỆP ĐẠI HỌC\nNGÀNH KỸ THUẬT PHẦN MỀM")
    set_run_font(rt, size_pt=14, bold=True)

    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_title.paragraph_format.space_before = Pt(24)
    p_title.paragraph_format.space_after = Pt(24)
    p_title.paragraph_format.line_spacing = 1.4
    rtitle = p_title.add_run(
        "XÂY DỰNG ỨNG DỤNG PWA\n"
        "QUẢN LÝ CHI TIÊU CÁ NHÂN TÍCH HỢP AI\n"
        "NHẬN DẠNG GIỌNG NÓI VÀ TRÍCH XUẤT\n"
        "THÔNG TIN GIAO DỊCH TIẾNG VIỆT"
    )
    set_run_font(rtitle, size_pt=15.5, bold=True, color=RGBColor(0x0F, 0x17, 0x2A))

    p_sub = doc.add_paragraph()
    p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_sub.paragraph_format.space_after = Pt(64 if not is_inner else 54)
    rsub = p_sub.add_run("(Bản thảo hoàn thiện chờ số liệu kiểm thử thiết bị mở rộng Gate 4 và tập Test Gate 5)")
    set_run_font(rsub, size_pt=11, italic=True, color=RGBColor(0x47, 0x55, 0x69))

    tbl = doc.add_table(rows=4, cols=2)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    tblPr = tbl._tbl.tblPr
    tblPr.append(parse_xml(f'<w:tblBorders {nsdecls("w")}><w:top w:val="none"/><w:bottom w:val="none"/><w:left w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders>'))
    info = [
        ("Giảng viên hướng dẫn:", "ThS. Võ Huỳnh Trâm"),
        ("Sinh viên thực hiện:", "Nguyễn Thành Đạt"),
        ("Mã số sinh viên:", "B2303806"),
        ("Lớp:", "K49 Kỹ thuật phần mềm"),
    ]
    for idx, (k, v) in enumerate(info):
        c0, c1 = tbl.rows[idx].cells[0], tbl.rows[idx].cells[1]
        c0.width = Cm(6.0)
        c1.width = Cm(8.0)
        p0, p1 = c0.paragraphs[0], c1.paragraphs[0]
        p0.paragraph_format.space_after = Pt(6)
        p1.paragraph_format.space_after = Pt(6)
        rk = p0.add_run(k)
        rv = p1.add_run(v)
        set_run_font(rk, size_pt=13, bold=True)
        set_run_font(rv, size_pt=13, bold=False)

    p_bot = doc.add_paragraph()
    p_bot.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_bot.paragraph_format.space_before = Pt(90)
    rb = p_bot.add_run("Cần Thơ, tháng 12 năm 2026")
    set_run_font(rb, size_pt=13, bold=True)
    doc.add_page_break()


def add_front_matter(doc: Document):
    # Lời cảm ơn
    h = doc.add_heading("LỜI CẢM ƠN", level=1)
    h.alignment = WD_ALIGN_PARAGRAPH.CENTER
    for run in h.runs:
        set_run_font(run, size_pt=14, bold=True, color=RGBColor(0x0F, 0x17, 0x2A))
    for para in [
        "Trong quá trình thực hiện luận văn tốt nghiệp, em xin gửi lời cảm ơn chân thành đến cô ThS. Võ Huỳnh Trâm, giảng viên hướng dẫn, đã tận tình định hướng đề tài, góp ý chuyên môn về kiến trúc kiểm soát trí tuệ nhân tạo, tính trung thực học thuật và quy trình đánh giá thực nghiệm.",
        "Em cũng xin trân trọng cảm ơn quý Thầy, Cô Trường Công nghệ thông tin và Truyền thông, Đại học Cần Thơ đã trang bị nền tảng kiến thức ngành Kỹ thuật phần mềm trong suốt quá trình học tập.",
        "Cuối cùng, em xin cảm ơn gia đình, bạn bè và các tình nguyện viên đã đồng hành, hỗ trợ kiểm thử thiết bị thực tế để hoàn thiện sản phẩm Ví Thông Minh.",
    ]:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.line_spacing = 1.35
        p.paragraph_format.first_line_indent = Cm(1.0)
        p.paragraph_format.space_after = Pt(6)
        add_inline_formatted(p, para, size_pt=13)
    doc.add_page_break()

    # Lời cam đoan
    h2 = doc.add_heading("LỜI CAM ĐOAN", level=1)
    h2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    for run in h2.runs:
        set_run_font(run, size_pt=14, bold=True, color=RGBColor(0x0F, 0x17, 0x2A))
    for para in [
        "Tôi xin cam đoan đây là công trình nghiên cứu và triển khai phần mềm do chính tôi thực hiện dưới sự hướng dẫn khoa học của ThS. Võ Huỳnh Trâm. Mọi số liệu kiểm thử phần mềm, kiểm thử bảo mật và kết quả thử nghiệm sơ bộ nêu trong báo cáo đều phản ánh trung thực đầu ra từ các kịch bản kiểm tra thực tế trên mã nguồn.",
        "Đối với các hạng mục chưa hoàn tất thu thập thực địa tại thời điểm kết xuất bản thảo (kiểm thử thiết bị iPhone thật, đánh giá tập kiểm thử 50 clip giữ kín tại Gate 5 và khảo sát người dùng AB/BA), báo cáo giữ nguyên nhãn chờ dữ liệu thực tế và tuyệt đối không bịa đặt số liệu. Các tài liệu tham khảo đều được trích dẫn đầy đủ nguồn gốc theo chuẩn IEEE.",
    ]:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.line_spacing = 1.35
        p.paragraph_format.first_line_indent = Cm(1.0)
        p.paragraph_format.space_after = Pt(6)
        add_inline_formatted(p, para, size_pt=13)
    doc.add_page_break()

    # Tóm tắt tiếng Việt + Abstract tiếng Anh
    h3 = doc.add_heading("TÓM TẮT", level=1)
    h3.alignment = WD_ALIGN_PARAGRAPH.CENTER
    for run in h3.runs:
        set_run_font(run, size_pt=14, bold=True, color=RGBColor(0x0F, 0x17, 0x2A))
    p_vi = doc.add_paragraph()
    p_vi.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p_vi.paragraph_format.line_spacing = 1.35
    p_vi.paragraph_format.first_line_indent = Cm(1.0)
    add_inline_formatted(
        p_vi,
        "Luận văn xây dựng Ví Thông Minh (Smart Wallet), ứng dụng web tiến bộ đa nền tảng (Cross-platform PWA) quản lý chi tiêu cá nhân tích hợp trí tuệ nhân tạo nhận dạng giọng nói và trích xuất thông tin giao dịch tiếng Việt trong ràng buộc ngân sách vận hành 0 VNĐ/tháng. Hệ thống tách rời tầng nhận dạng tiếng nói (Whisper Large v3 Turbo) và tầng trích xuất cấu trúc (Llama 3.3 70B Instruct JSON Mode) trên Cloudflare Workers AI Free, kết nối qua Vercel Functions (Node.js 24.x, vùng sin1) với cơ sở dữ liệu PostgreSQL bật Row Level Security trên Supabase Free (ap-southeast-1). Mọi đầu ra của mô hình ngôn ngữ lớn đều qua xác thực Zod và bộ quy tắc xác định phía máy chủ (chuẩn hóa số tiền, từ lóng, ngày và thứ trong tuần theo múi giờ Asia/Ho_Chi_Minh, ánh xạ danh mục ưu tiên merchant trước keyword và chuẩn hóa ghi chú), phân nhánh minh bạch thành extract, clarify hoặc reject và bắt buộc người dùng xác nhận lưu chống trùng theo request_id. Bản thảo ghi nhận đầy đủ 18 ca sử dụng, 12 sơ đồ kỹ thuật và biểu đồ, kết quả kiểm thử tự động (61/61 unit tests, 19/19 RLS, 16/16 API E2E và Production sin1) cùng kết quả ablation sơ bộ trên tập phát triển Dev-50 và OOS-20; tập kiểm thử 50 clip giữ kín đang được khóa chờ mốc đóng băng Gate 5.",
        size_pt=13,
    )
    p_kw = doc.add_paragraph()
    p_kw.paragraph_format.space_before = Pt(8)
    add_inline_formatted(p_kw, "**Từ khóa:** PWA, quản lý chi tiêu cá nhân, nhận dạng giọng nói tiếng Việt, trích xuất thông tin có cấu trúc, con người trong vòng lặp, Row Level Security.", size_pt=12)

    h4 = doc.add_heading("ABSTRACT", level=1)
    h4.alignment = WD_ALIGN_PARAGRAPH.CENTER
    h4.paragraph_format.space_before = Pt(18)
    for run in h4.runs:
        set_run_font(run, size_pt=14, bold=True, color=RGBColor(0x0F, 0x17, 0x2A))
    p_en = doc.add_paragraph()
    p_en.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p_en.paragraph_format.line_spacing = 1.35
    p_en.paragraph_format.first_line_indent = Cm(1.0)
    add_inline_formatted(
        p_en,
        "This thesis presents Smart Wallet, a cross-platform Progressive Web App (PWA) for personal expense management integrating Vietnamese speech recognition and structured transaction extraction under a strict zero-cost operating budget (0 VND/month). The architecture decouples speech-to-text (Whisper Large v3 Turbo) from structured JSON extraction (Llama 3.3 70B Instruct) on Cloudflare Workers AI Free, orchestrated by Next.js Route Handlers on Vercel Functions (Node.js 24.x, sin1) and backed by Supabase Free PostgreSQL with Row Level Security (ap-southeast-1). Every LLM output is validated by Zod and deterministic server-side rules for Vietnamese money, ambiguous slang, Asia/Ho_Chi_Minh relative dates and weekdays, merchant-first category mapping, and colloquial note normalization, producing explicit extract, clarify, or reject outcomes with mandatory human confirmation and idempotent persistence. Automated verification passes 61/61 unit tests, 19/19 RLS checks, and live production E2E tests. Preliminary ablation on Dev-50 and OOS-20 confirms the value of deterministic rules, while the held-out 50-clip test set remains locked until Gate 5.",
        size_pt=13,
    )
    p_enkw = doc.add_paragraph()
    p_enkw.paragraph_format.space_before = Pt(8)
    add_inline_formatted(p_enkw, "**Keywords:** Progressive Web App, personal finance, Vietnamese ASR, structured information extraction, human-in-the-loop, Row Level Security.", size_pt=12)
    doc.add_page_break()

    # Danh mục chữ viết tắt
    h_abb = doc.add_heading("DANH MỤC CHỮ VIẾT TẮT", level=1)
    h_abb.alignment = WD_ALIGN_PARAGRAPH.CENTER
    for run in h_abb.runs:
        set_run_font(run, size_pt=14, bold=True, color=RGBColor(0x0F, 0x17, 0x2A))
    abb_lines = [
        "| Chữ viết tắt | Thuật ngữ tiếng Anh | Giải nghĩa tiếng Việt |",
        "|---|---|---|",
        "| ASR / STT | Automatic Speech Recognition / Speech-to-Text | Nhận dạng tiếng nói tự động sang văn bản |",
        "| CER | Character Error Rate | Tỷ lệ lỗi ký tự |",
        "| CSV | Comma-Separated Values | Định dạng tệp dữ liệu phân cách bằng dấu phẩy |",
        "| ERD | Entity-Relationship Diagram | Sơ đồ thực thể kết hợp |",
        "| GVHD | Supervisor | Giảng viên hướng dẫn |",
        "| IQR | Interquartile Range | Khoảng tứ phân vị |",
        "| JWT | JSON Web Token | Mã thông báo xác thực phiên |",
        "| LLM | Large Language Model | Mô hình ngôn ngữ lớn |",
        "| OOS | Out-of-Scope | Ngoài phạm vi xử lý |",
        "| PWA | Progressive Web App | Ứng dụng web tiến bộ đa nền tảng |",
        "| RLS | Row Level Security | Cơ chế bảo mật theo từng dòng dữ liệu |",
        "| SSR | Server-Side Rendering | Kết xuất và xác thực phía máy chủ |",
        "| TTL | Time To Live | Thời gian tồn tại tối đa của dữ liệu tạm |",
        "| UML | Unified Modeling Language | Ngôn ngữ mô hình hóa thống nhất |",
        "| WER | Word Error Rate | Tỷ lệ lỗi từ (theo âm tiết tiếng Việt) |",
        "| ZDR | Zero Data Retention | Chính sách không lưu giữ dữ liệu sau suy luận |",
    ]
    add_markdown_table(doc, abb_lines)
    doc.add_page_break()

    # Mục lục tự động Word
    h_toc = doc.add_heading("MỤC LỤC", level=1)
    h_toc.alignment = WD_ALIGN_PARAGRAPH.CENTER
    for run in h_toc.runs:
        set_run_font(run, size_pt=14, bold=True, color=RGBColor(0x0F, 0x17, 0x2A))
    add_toc_field(doc)
    doc.add_page_break()


def render_markdown_file(doc: Document, md_filename: str, override_text: str | None = None, custom_h1_prefix: str | None = None):
    text = override_text if override_text is not None else (THESIS_DIR / md_filename).read_text(encoding="utf-8")
    lines = text.splitlines()
    mermaid_queue = list(CHAPTER_MERMAID_MAP.get(md_filename, []))
    mermaid_idx = 0
    anchor_map = ANCHOR_FIGURES.get(md_filename, {})

    i = 0
    while i < len(lines):
        raw = lines[i]
        stripped = raw.strip()

        if not stripped:
            i += 1
            continue

        # Bỏ đường kẻ ngang markdown ---
        if stripped == "---":
            i += 1
            continue

        # Kiểm tra khối code / mermaid
        if stripped.startswith("```"):
            lang = stripped[3:].strip().lower()
            i += 1
            code_lines = []
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code_lines.append(lines[i])
                i += 1
            i += 1  # bỏ dòng ``` đóng
            if lang == "mermaid" and mermaid_idx < len(mermaid_queue):
                fig_file, fig_cap = mermaid_queue[mermaid_idx]
                mermaid_idx += 1
                add_picture_with_caption(doc, fig_file, fig_cap)
            else:
                p_code = doc.add_paragraph()
                p_code.paragraph_format.left_indent = Cm(0.8)
                p_code.paragraph_format.space_before = Pt(4)
                p_code.paragraph_format.space_after = Pt(6)
                p_code.paragraph_format.line_spacing = 1.1
                r = p_code.add_run("\n".join(code_lines))
                set_run_font(r, name="Consolas", size_pt=9, color=RGBColor(0x1E, 0x29, 0x3B))
            continue

        # Công thức toán học display $$...$$
        if stripped.startswith("$$"):
            formula = stripped.strip("$").strip()
            if formula == "\\mathrm{WER} = \\frac{S + D + I}{N}":
                formula_text = "WER = (S + D + I) / N"
            elif "Macro\\text{-}F1" in formula:
                formula_text = "Macro-F1 = (1 / |C|) × ∑ [ (2 × P_c × R_c) / (P_c + R_c) ], với c thuộc C"
            else:
                formula_text = formula
            p_eq = doc.add_paragraph()
            p_eq.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p_eq.paragraph_format.space_before = Pt(6)
            p_eq.paragraph_format.space_after = Pt(6)
            r = p_eq.add_run(formula_text)
            set_run_font(r, size_pt=12.5, italic=True, bold=True, color=RGBColor(0x0F, 0x17, 0x2A))
            i += 1
            continue

        # Chèn hình theo neo tiêu đề (ví dụ Hình 3.2, 3.3 trước 3.3; Hình 5.2, 5.3 trước 5.4)
        for prefix, figs in anchor_map.items():
            if stripped.startswith(prefix):
                for fig_file, fig_cap in figs:
                    add_picture_with_caption(doc, fig_file, fig_cap)
                break

        # Tiêu đề # / ## / ###
        if stripped.startswith("# "):
            title = ((custom_h1_prefix or "") + stripped[2:].strip()).replace("`", "")
            h = doc.add_heading(title, level=1)
            h.paragraph_format.space_before = Pt(4)
            h.paragraph_format.space_after = Pt(10)
            h.paragraph_format.keep_with_next = True
            for run in h.runs:
                set_run_font(run, size_pt=15, bold=True, color=RGBColor(0x0F, 0x17, 0x2A))
            i += 1
            continue
        if stripped.startswith("## "):
            h = doc.add_heading(stripped[3:].strip().replace("`", ""), level=2)
            h.paragraph_format.space_before = Pt(12)
            h.paragraph_format.space_after = Pt(6)
            h.paragraph_format.keep_with_next = True
            for run in h.runs:
                set_run_font(run, size_pt=13.5, bold=True, color=RGBColor(0x0F, 0x17, 0x2A))
            i += 1
            continue
        if stripped.startswith("### "):
            h = doc.add_heading(stripped[4:].strip().replace("`", ""), level=3)
            h.paragraph_format.space_before = Pt(9)
            h.paragraph_format.space_after = Pt(4)
            h.paragraph_format.keep_with_next = True
            for run in h.runs:
                set_run_font(run, size_pt=13, bold=True, italic=True, color=RGBColor(0x0F, 0x17, 0x2A))
            i += 1
            continue

        # Bảng Markdown -> Bảng Word native booktabs
        if stripped.startswith("|") and i + 1 < len(lines) and lines[i + 1].strip().startswith("|"):
            tbl_lines = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                tbl_lines.append(lines[i])
                i += 1
            add_markdown_table(doc, tbl_lines)
            continue

        # Danh sách gạch đầu dòng / đánh số
        bullet_m = re.match(r"^[-*]\s+(.*)$", stripped)
        num_m = re.match(r"^(\d+\.)\s+(.*)$", stripped)
        if bullet_m or num_m:
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.line_spacing = 1.3
            p.paragraph_format.left_indent = Cm(0.9)
            p.paragraph_format.first_line_indent = Cm(-0.4)
            p.paragraph_format.space_after = Pt(3)
            marker = "• " if bullet_m else f"{num_m.group(1)} "
            content = bullet_m.group(1) if bullet_m else num_m.group(2)
            rm = p.add_run(marker)
            set_run_font(rm, size_pt=13, bold=bool(num_m))
            add_inline_formatted(p, content, size_pt=13)
            i += 1
            continue

        # Đoạn văn thường
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.line_spacing = 1.35
        p.paragraph_format.first_line_indent = Cm(1.0)
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(5)
        add_inline_formatted(p, stripped, size_pt=13)
        i += 1


def extract_use_case_specs_for_appendix_f() -> str:
    raw = (THESIS_DIR / "dac_ta_use_case.md").read_text(encoding="utf-8")
    # Chỉ lấy phần 1..4 (trước mục 5 chứa sơ đồ Mermaid đã nhúng vào Chương 3, 4, 5)
    cut = raw.find("## 5. Bộ 8 sơ đồ kỹ thuật chuẩn")
    body = raw[:cut].strip() if cut != -1 else raw
    # Thay tiêu đề cấp 1 thành Phụ lục F
    body = re.sub(r"^# .+", "# Phụ lục F. Đặc tả chi tiết 18 Use Cases của hệ thống", body, count=1)
    return body


def main():
    doc = Document()

    # Thiết lập style Normal mặc định
    normal = doc.styles["Normal"]
    normal.font.name = FONT_NAME
    normal.font.size = Pt(13)
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), FONT_NAME)
    normal._element.rPr.rFonts.set(qn("w:cs"), FONT_NAME)

    # Section 1: Phần bìa (không đánh số trang)
    sec0 = doc.sections[0]
    configure_section_margins(sec0)
    add_cover_page(doc, is_inner=False)
    add_cover_page(doc, is_inner=True)

    # Section 2: Phần đầu + nội dung chính (đánh số trang footer)
    sec1 = doc.add_section(WD_SECTION.NEW_PAGE)
    configure_section_margins(sec1)
    sec1.footer.is_linked_to_previous = False
    pf = sec1.footer.paragraphs[0]
    pf.alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_page_number_field(pf)

    add_front_matter(doc)

    ordered_files = [
        "chuong_1_mo_dau.md",
        "chuong_2_co_so_ly_thuyet.md",
        "chuong_3_phan_tich_thiet_ke.md",
        "chuong_4_trien_khai_kiem_thu.md",
        "chuong_5_khung_thuc_nghiem.md",
        "chuong_6_ket_luan.md",
        "tai_lieu_tham_khao.md",
        "phu_luc.md",
    ]
    for idx, fname in enumerate(ordered_files):
        render_markdown_file(doc, fname)
        if idx < len(ordered_files) - 1:
            doc.add_page_break()

    doc.add_page_break()
    render_markdown_file(
        doc,
        "dac_ta_use_case.md",
        override_text=extract_use_case_specs_for_appendix_f(),
    )

    doc.save(str(OUT_DOCX))
    print(f"PASS | Đã xuất Word: {OUT_DOCX} ({OUT_DOCX.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
