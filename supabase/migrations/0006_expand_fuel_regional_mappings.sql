-- ============================================================================
-- Migration 0006: Mở rộng bảng ánh xạ xăng dầu, thương hiệu phổ biến & phương ngữ Bắc - Trung - Nam
-- Dự án: Ví Thông Minh (Smart Wallet) — Cross-platform PWA
-- Lý do:
--   1. Khắc phục triệt để các biến thể "xăng" / "tiền xăng" / "bơm xăng" / "châm xăng" / "Petrolimex" / "PVOIL"
--      (kèm "xăng đan" -> "Mua sắm" để thuật toán longest-match subsumption không khớp nhầm từ đơn "xăng").
--   2. Mở rộng từ vựng chi tiêu đời thường 3 miền (Bắc - Trung - Nam) cho tầng deterministic mapping (D-10).
-- Idempotent: kiểm tra NOT EXISTS + ON CONFLICT DO NOTHING trên ux_mappings_default_pattern.
-- ============================================================================

WITH expanded_rules (match_type, pattern, category_name, category_type) AS (
  VALUES
    -- ================= MERCHANT RULES (Ưu tiên 1) =================
    ('merchant', 'Petrolimex',        'Di chuyển',          'expense'),
    ('merchant', 'PVOIL',             'Di chuyển',          'expense'),
    ('merchant', 'Comeco',            'Di chuyển',          'expense'),
    ('merchant', 'Mipec',             'Di chuyển',          'expense'),
    ('merchant', 'Mai Linh',          'Di chuyển',          'expense'),
    ('merchant', 'Phương Trang',      'Di chuyển',          'expense'),
    ('merchant', 'FUTA',              'Di chuyển',          'expense'),
    ('merchant', 'Gojek',             'Di chuyển',          'expense'),
    ('merchant', 'The Coffee House',  'Ăn uống',            'expense'),
    ('merchant', 'Katinat',           'Ăn uống',            'expense'),
    ('merchant', 'Trung Nguyên',      'Ăn uống',            'expense'),
    ('merchant', 'Mixue',             'Ăn uống',            'expense'),
    ('merchant', 'KFC',               'Ăn uống',            'expense'),
    ('merchant', 'Jollibee',          'Ăn uống',            'expense'),
    ('merchant', 'Lotteria',          'Ăn uống',            'expense'),
    ('merchant', 'FamilyMart',        'Ăn uống',            'expense'),
    ('merchant', 'GS25',              'Ăn uống',            'expense'),
    ('merchant', '7-Eleven',          'Ăn uống',            'expense'),
    ('merchant', 'Co.opmart',         'Ăn uống',            'expense'),
    ('merchant', 'TikTok Shop',       'Mua sắm',            'expense'),
    ('merchant', 'An Khang',          'Sức khỏe',           'expense'),
    ('merchant', 'EVN',               'Hóa đơn & Tiện ích', 'expense'),
    ('merchant', 'MobiFone',          'Hóa đơn & Tiện ích', 'expense'),
    ('merchant', 'VinaPhone',         'Hóa đơn & Tiện ích', 'expense'),

    -- ================= KEYWORD RULES (Ưu tiên 2, khớp ranh giới từ tiếng Việt) =================
    -- Di chuyển (xăng dầu & phương ngữ 3 miền)
    ('keyword', 'xăng',               'Di chuyển',          'expense'),
    ('keyword', 'tiền xăng',          'Di chuyển',          'expense'),
    ('keyword', 'bơm xăng',           'Di chuyển',          'expense'),
    ('keyword', 'châm xăng',          'Di chuyển',          'expense'),
    ('keyword', 'mua xăng',           'Di chuyển',          'expense'),
    ('keyword', 'đổ đầy bình',        'Di chuyển',          'expense'),
    ('keyword', 'cây xăng',           'Di chuyển',          'expense'),
    ('keyword', 'trạm xăng',          'Di chuyển',          'expense'),
    ('keyword', 'dầu diesel',         'Di chuyển',          'expense'),
    ('keyword', 'gởi xe',             'Di chuyển',          'expense'),
    ('keyword', 'giữ xe',             'Di chuyển',          'expense'),
    ('keyword', 'rửa xe',             'Di chuyển',          'expense'),
    ('keyword', 'vá xe',              'Di chuyển',          'expense'),
    ('keyword', 'vá lốp',             'Di chuyển',          'expense'),
    ('keyword', 'thay lốp',           'Di chuyển',          'expense'),
    ('keyword', 'thay ruột xe',       'Di chuyển',          'expense'),
    ('keyword', 'bơm xe',             'Di chuyển',          'expense'),
    ('keyword', 'phanh xe',           'Di chuyển',          'expense'),
    ('keyword', 'thắng xe',           'Di chuyển',          'expense'),
    ('keyword', 'xe ôm',              'Di chuyển',          'expense'),
    ('keyword', 'vé xe',              'Di chuyển',          'expense'),
    ('keyword', 'vé tàu',             'Di chuyển',          'expense'),
    ('keyword', 'trạm thu phí',       'Di chuyển',          'expense'),
    ('keyword', 'sạc xe điện',        'Di chuyển',          'expense'),

    -- Ăn uống (món ăn đặc trưng Bắc - Trung - Nam)
    ('keyword', 'cơm tấm',            'Ăn uống',            'expense'),
    ('keyword', 'cơm sườn',           'Ăn uống',            'expense'),
    ('keyword', 'cơm gà',             'Ăn uống',            'expense'),
    ('keyword', 'cơm chiên',          'Ăn uống',            'expense'),
    ('keyword', 'cơm rang',           'Ăn uống',            'expense'),
    ('keyword', 'bún bò',             'Ăn uống',            'expense'),
    ('keyword', 'bún chả',            'Ăn uống',            'expense'),
    ('keyword', 'bún riêu',           'Ăn uống',            'expense'),
    ('keyword', 'bún đậu',            'Ăn uống',            'expense'),
    ('keyword', 'mì quảng',           'Ăn uống',            'expense'),
    ('keyword', 'cao lầu',            'Ăn uống',            'expense'),
    ('keyword', 'bánh canh',          'Ăn uống',            'expense'),
    ('keyword', 'bánh xèo',           'Ăn uống',            'expense'),
    ('keyword', 'bánh cuốn',          'Ăn uống',            'expense'),
    ('keyword', 'bánh ướt',           'Ăn uống',            'expense'),
    ('keyword', 'bánh tráng',         'Ăn uống',            'expense'),
    ('keyword', 'cháo',               'Ăn uống',            'expense'),
    ('keyword', 'miến',               'Ăn uống',            'expense'),
    ('keyword', 'gỏi cuốn',           'Ăn uống',            'expense'),
    ('keyword', 'ốc',                 'Ăn uống',            'expense'),
    ('keyword', 'cafe',               'Ăn uống',            'expense'),
    ('keyword', 'nước mía',           'Ăn uống',            'expense'),
    ('keyword', 'nước cam',           'Ăn uống',            'expense'),
    ('keyword', 'sinh tố',            'Ăn uống',            'expense'),
    ('keyword', 'nước ngọt',          'Ăn uống',            'expense'),
    ('keyword', 'nước khoáng',        'Ăn uống',            'expense'),
    ('keyword', 'nước suối',          'Ăn uống',            'expense'),
    ('keyword', 'nước lọc',           'Ăn uống',            'expense'),
    ('keyword', 'khoai lang',         'Ăn uống',            'expense'),
    ('keyword', 'kẹo cao su',         'Ăn uống',            'expense'),
    ('keyword', 'ăn sáng',            'Ăn uống',            'expense'),
    ('keyword', 'ăn trưa',            'Ăn uống',            'expense'),
    ('keyword', 'ăn tối',             'Ăn uống',            'expense'),
    ('keyword', 'ăn khuya',           'Ăn uống',            'expense'),

    -- Mua sắm ("xăng đan" bao hàm "xăng" để không bị bắt nhầm sang Di chuyển)
    ('keyword', 'xăng đan',           'Mua sắm',            'expense'),
    ('keyword', 'quần jean',          'Mua sắm',            'expense'),
    ('keyword', 'quần tây',           'Mua sắm',            'expense'),
    ('keyword', 'áo thun',            'Mua sắm',            'expense'),
    ('keyword', 'đôi vớ',             'Mua sắm',            'expense'),
    ('keyword', 'đôi tất',            'Mua sắm',            'expense'),
    ('keyword', 'mỹ phẩm',            'Mua sắm',            'expense'),
    ('keyword', 'sữa rửa mặt',        'Mua sắm',            'expense'),
    ('keyword', 'kem chống nắng',     'Mua sắm',            'expense'),
    ('keyword', 'chuột máy tính',     'Mua sắm',            'expense'),
    ('keyword', 'sạc dự phòng',       'Mua sắm',            'expense'),
    ('keyword', 'cáp sạc',            'Mua sắm',            'expense'),
    ('keyword', 'ốp lưng',            'Mua sắm',            'expense'),
    ('keyword', 'màn hình điện thoại','Mua sắm',            'expense'),

    -- Hóa đơn & Tiện ích
    ('keyword', 'tiền mạng',          'Hóa đơn & Tiện ích', 'expense'),
    ('keyword', 'mạng wifi',          'Hóa đơn & Tiện ích', 'expense'),
    ('keyword', 'cước internet',      'Hóa đơn & Tiện ích', 'expense'),
    ('keyword', 'nạp điện thoại',     'Hóa đơn & Tiện ích', 'expense'),
    ('keyword', '5g',                 'Hóa đơn & Tiện ích', 'expense'),
    ('keyword', 'tiền điện nước',     'Hóa đơn & Tiện ích', 'expense'),

    -- Nhà ở & Sinh hoạt
    ('keyword', 'nhà trọ',            'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'tiền nhà',           'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'tiền phòng',         'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'thuê trọ',           'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'bàn chải đánh răng', 'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'kem đánh răng',      'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'dầu gội',            'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'sữa tắm',            'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'bột giặt',           'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'nước xả',            'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'bình gas',           'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'đổi gas',            'Nhà ở & Sinh hoạt',  'expense'),

    -- Sức khỏe
    ('keyword', 'khám bệnh',          'Sức khỏe',           'expense'),
    ('keyword', 'viện phí',           'Sức khỏe',           'expense'),
    ('keyword', 'tiêm phòng',         'Sức khỏe',           'expense'),
    ('keyword', 'nha khoa',           'Sức khỏe',           'expense'),

    -- Học tập
    ('keyword', 'sách',               'Học tập',            'expense'),
    ('keyword', 'học thêm',           'Học tập',            'expense'),
    ('keyword', 'văn phòng phẩm',     'Học tập',            'expense'),

    -- Giải trí
    ('keyword', 'vé phim',            'Giải trí',           'expense'),
    ('keyword', 'bóng đá',            'Giải trí',           'expense'),
    ('keyword', 'cầu lông',           'Giải trí',           'expense'),

    -- Chi khác
    ('keyword', 'hớt tóc',            'Chi khác',           'expense'),
    ('keyword', 'ăn cưới',            'Chi khác',           'expense'),
    ('keyword', 'đám giỗ',            'Chi khác',           'expense'),
    ('keyword', 'phúng điếu',         'Chi khác',           'expense'),
    ('keyword', 'lì xì đám cưới',     'Chi khác',           'expense'),

    -- Thu nhập
    ('keyword', 'lãnh lương',         'Lương & Trợ cấp',    'income'),
    ('keyword', 'bán sách cũ',        'Thu khác',           'income'),
    ('keyword', 'bán điện thoại',     'Thu khác',           'income')
)
INSERT INTO public.category_mappings (user_id, match_type, pattern, category_id, is_default)
SELECT NULL, r.match_type, r.pattern, c.id, true
FROM expanded_rules r
JOIN public.categories c
  ON c.is_default = true
 AND c.name = r.category_name
 AND c.type = r.category_type
WHERE NOT EXISTS (
  SELECT 1
  FROM public.category_mappings cm
  WHERE cm.is_default = true
    AND cm.match_type = r.match_type
    AND lower(cm.pattern) = lower(r.pattern)
    AND cm.category_id = c.id
)
ON CONFLICT DO NOTHING;
