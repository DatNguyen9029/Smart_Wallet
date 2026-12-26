-- ============================================================================
-- Migration 0002: Seed 12 danh mục Whitelist mặc định & bảng Mapping tiếng Việt
-- Đồng bộ 100% với docs/ANNOTATION_GUIDELINES.md và 4 file data/*.csv
-- Idempotent: có thể chạy lại an toàn nhờ ON CONFLICT DO NOTHING
-- ============================================================================

-- 1. Seed 12 danh mục mặc định (9 Chi + 3 Thu)
INSERT INTO public.categories (user_id, name, type, is_default)
VALUES
  (NULL, 'Ăn uống', 'expense', true),
  (NULL, 'Di chuyển', 'expense', true),
  (NULL, 'Mua sắm', 'expense', true),
  (NULL, 'Hóa đơn & Tiện ích', 'expense', true),
  (NULL, 'Nhà ở & Sinh hoạt', 'expense', true),
  (NULL, 'Sức khỏe', 'expense', true),
  (NULL, 'Học tập', 'expense', true),
  (NULL, 'Giải trí', 'expense', true),
  (NULL, 'Chi khác', 'expense', true),
  (NULL, 'Lương & Trợ cấp', 'income', true),
  (NULL, 'Thưởng & Quà tặng', 'income', true),
  (NULL, 'Thu khác', 'income', true)
ON CONFLICT DO NOTHING;

-- 2. Seed bảng ánh xạ mặc định (merchant ưu tiên trước keyword — D-10)
WITH default_rules (match_type, pattern, category_name, category_type) AS (
  VALUES
    -- ================= MERCHANT RULES (Ưu tiên 1) =================
    ('merchant', 'GrabFood',          'Ăn uống',            'expense'),
    ('merchant', 'ShopeeFood',        'Ăn uống',            'expense'),
    ('merchant', 'Highlands Coffee',  'Ăn uống',            'expense'),
    ('merchant', 'Highlands',         'Ăn uống',            'expense'),
    ('merchant', 'Phúc Long',         'Ăn uống',            'expense'),
    ('merchant', 'Circle K',          'Ăn uống',            'expense'),
    ('merchant', 'Grab',              'Di chuyển',          'expense'),
    ('merchant', 'Xanh SM',           'Di chuyển',          'expense'),
    ('merchant', 'Be',                'Di chuyển',          'expense'),
    ('merchant', 'Shopee',            'Mua sắm',            'expense'),
    ('merchant', 'Lazada',            'Mua sắm',            'expense'),
    ('merchant', 'Tiki',              'Mua sắm',            'expense'),
    ('merchant', 'WinMart',           'Ăn uống',            'expense'),
    ('merchant', 'Bách Hóa Xanh',     'Nhà ở & Sinh hoạt',  'expense'),
    ('merchant', 'Long Châu',         'Sức khỏe',           'expense'),
    ('merchant', 'Pharmacity',        'Sức khỏe',           'expense'),
    ('merchant', 'Fahasa',            'Học tập',            'expense'),
    ('merchant', 'CGV',               'Giải trí',           'expense'),
    ('merchant', 'Lotte Cinema',      'Giải trí',           'expense'),
    ('merchant', 'Netflix',           'Giải trí',           'expense'),
    ('merchant', 'Spotify',           'Giải trí',           'expense'),
    ('merchant', 'Viettel',           'Hóa đơn & Tiện ích', 'expense'),
    ('merchant', 'VNPT',              'Hóa đơn & Tiện ích', 'expense'),
    ('merchant', 'FPT Telecom',       'Hóa đơn & Tiện ích', 'expense'),

    -- ================= KEYWORD RULES (Ưu tiên 2, khớp ranh giới từ tiếng Việt) =================
    -- Ăn uống
    ('keyword', 'phở',                'Ăn uống',            'expense'),
    ('keyword', 'bún',                'Ăn uống',            'expense'),
    ('keyword', 'hủ tiếu',            'Ăn uống',            'expense'),
    ('keyword', 'cơm',                'Ăn uống',            'expense'),
    ('keyword', 'xôi',                'Ăn uống',            'expense'),
    ('keyword', 'bánh mì',            'Ăn uống',            'expense'),
    ('keyword', 'cà phê',             'Ăn uống',            'expense'),
    ('keyword', 'bạc xỉu',            'Ăn uống',            'expense'),
    ('keyword', 'trà sữa',            'Ăn uống',            'expense'),
    ('keyword', 'lẩu',                'Ăn uống',            'expense'),
    ('keyword', 'buffet',             'Ăn uống',            'expense'),
    ('keyword', 'nhậu',               'Ăn uống',            'expense'),
    ('keyword', 'ăn vặt',             'Ăn uống',            'expense'),
    ('keyword', 'trái cây',           'Ăn uống',            'expense'),
    ('keyword', 'sữa tươi',           'Ăn uống',            'expense'),
    ('keyword', 'hải sản',            'Ăn uống',            'expense'),

    -- Di chuyển
    ('keyword', 'đổ xăng',            'Di chuyển',          'expense'),
    ('keyword', 'gửi xe',             'Di chuyển',          'expense'),
    ('keyword', 'xe buýt',            'Di chuyển',          'expense'),
    ('keyword', 'xe khách',           'Di chuyển',          'expense'),
    ('keyword', 'taxi',               'Di chuyển',          'expense'),
    ('keyword', 'thay nhớt',          'Di chuyển',          'expense'),
    ('keyword', 'sửa xe',             'Di chuyển',          'expense'),
    ('keyword', 'vá vỏ',              'Di chuyển',          'expense'),
    ('keyword', 'bơm bánh xe',        'Di chuyển',          'expense'),
    ('keyword', 'ắc quy',             'Di chuyển',          'expense'),
    ('keyword', 'vé máy bay',         'Di chuyển',          'expense'),

    -- Mua sắm
    ('keyword', 'giày',               'Mua sắm',            'expense'),
    ('keyword', 'dép',                'Mua sắm',            'expense'),
    ('keyword', 'áo khoác',           'Mua sắm',            'expense'),
    ('keyword', 'áo sơ mi',           'Mua sắm',            'expense'),
    ('keyword', 'balo',               'Mua sắm',            'expense'),
    ('keyword', 'tai nghe',           'Mua sắm',            'expense'),
    ('keyword', 'bàn phím',           'Mua sắm',            'expense'),
    ('keyword', 'đồng hồ',            'Mua sắm',            'expense'),
    ('keyword', 'laptop',             'Mua sắm',            'expense'),

    -- Hóa đơn & Tiện ích
    ('keyword', 'tiền điện',          'Hóa đơn & Tiện ích', 'expense'),
    ('keyword', 'tiền nước',          'Hóa đơn & Tiện ích', 'expense'),
    ('keyword', 'wifi',               'Hóa đơn & Tiện ích', 'expense'),
    ('keyword', 'internet',           'Hóa đơn & Tiện ích', 'expense'),
    ('keyword', 'thẻ điện thoại',     'Hóa đơn & Tiện ích', 'expense'),
    ('keyword', 'cước di động',       'Hóa đơn & Tiện ích', 'expense'),
    ('keyword', '4g',                 'Hóa đơn & Tiện ích', 'expense'),
    ('keyword', 'data',               'Hóa đơn & Tiện ích', 'expense'),
    ('keyword', 'rác thải',           'Hóa đơn & Tiện ích', 'expense'),

    -- Nhà ở & Sinh hoạt
    ('keyword', 'tiền trọ',           'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'phòng trọ',          'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'thuê nhà',           'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'thuê phòng',         'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'phí quản lý',        'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'nước giặt',          'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'nước rửa chén',      'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'giấy vệ sinh',       'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'khăn giấy',          'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'nồi cơm điện',       'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'máy giặt',           'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'tủ lạnh',            'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'quạt điện',          'Nhà ở & Sinh hoạt',  'expense'),
    ('keyword', 'ấm siêu tốc',        'Nhà ở & Sinh hoạt',  'expense'),

    -- Sức khỏe
    ('keyword', 'thuốc',              'Sức khỏe',           'expense'),
    ('keyword', 'khám răng',          'Sức khỏe',           'expense'),
    ('keyword', 'khám mắt',           'Sức khỏe',           'expense'),
    ('keyword', 'xét nghiệm',         'Sức khỏe',           'expense'),
    ('keyword', 'vitamin',            'Sức khỏe',           'expense'),
    ('keyword', 'khẩu trang',         'Sức khỏe',           'expense'),
    ('keyword', 'tập gym',            'Sức khỏe',           'expense'),
    ('keyword', 'tập bơi',            'Sức khỏe',           'expense'),

    -- Học tập
    ('keyword', 'học phí',            'Học tập',            'expense'),
    ('keyword', 'giáo trình',         'Học tập',            'expense'),
    ('keyword', 'sách giáo khoa',     'Học tập',            'expense'),
    ('keyword', 'in tài liệu',        'Học tập',            'expense'),
    ('keyword', 'photo',              'Học tập',            'expense'),
    ('keyword', 'khóa học',           'Học tập',            'expense'),
    ('keyword', 'lệ phí thi',         'Học tập',            'expense'),
    ('keyword', 'tập vở',             'Học tập',            'expense'),

    -- Giải trí
    ('keyword', 'xem phim',           'Giải trí',           'expense'),
    ('keyword', 'coi phim',           'Giải trí',           'expense'),
    ('keyword', 'karaoke',            'Giải trí',           'expense'),
    ('keyword', 'bi a',               'Giải trí',           'expense'),
    ('keyword', 'hòa nhạc',           'Giải trí',           'expense'),

    -- Chi khác
    ('keyword', 'mừng cưới',          'Chi khác',           'expense'),
    ('keyword', 'cắt tóc',            'Chi khác',           'expense'),
    ('keyword', 'căn cước',           'Chi khác',           'expense'),
    ('keyword', 'ủng hộ',             'Chi khác',           'expense'),

    -- Thu nhập
    ('keyword', 'lương',              'Lương & Trợ cấp',    'income'),
    ('keyword', 'học bổng',           'Lương & Trợ cấp',    'income'),
    ('keyword', 'trợ cấp',            'Lương & Trợ cấp',    'income'),
    ('keyword', 'tiền sinh hoạt',     'Lương & Trợ cấp',    'income'),
    ('keyword', 'thưởng',             'Thưởng & Quà tặng',  'income'),
    ('keyword', 'hoàn tiền',          'Thưởng & Quà tặng',  'income'),
    ('keyword', 'lì xì',              'Thưởng & Quà tặng',  'income'),
    ('keyword', 'trả nợ',             'Thu khác',           'income'),
    ('keyword', 'bán lại',            'Thu khác',           'income'),
    ('keyword', 'thanh lý',           'Thu khác',           'income')
)
INSERT INTO public.category_mappings (user_id, match_type, pattern, category_id, is_default)
SELECT NULL, r.match_type, r.pattern, c.id, true
FROM default_rules r
JOIN public.categories c
  ON c.is_default = true
 AND c.name = r.category_name
 AND c.type = r.category_type
ON CONFLICT DO NOTHING;
