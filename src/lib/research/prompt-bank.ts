/**
 * Ngân hàng 100 câu ghi âm tiếng Việt chia sẵn 10 lô x 10 câu (5 dev + 5 test speaker-disjoint).
 * Sinh tự động từ data/sentence_bank_dev.csv & data/sentence_bank_test.csv.
 * CHỈ chứa { id, difficulty, text } — tuyệt đối KHÔNG chứa nhãn vàng (amount/category/date/outcome).
 */

import type { ResearchPromptSentence } from "./research-utils";

export interface ResearchPromptBatch {
  batchIndex: number;
  split: "dev" | "test";
  prompts: ResearchPromptSentence[];
}

export const RESEARCH_PROMPT_BATCHES: ResearchPromptBatch[] = [
  {
    "batchIndex": 0,
    "split": "dev",
    "prompts": [
      {
        "id": "DEV-001",
        "difficulty": "clear",
        "text": "Sáng nay tôi ăn phở bò hết bốn mươi lăm nghìn đồng"
      },
      {
        "id": "DEV-002",
        "difficulty": "clear",
        "text": "Hôm nay tôi đổ xăng xe máy hết sáu mươi nghìn đồng"
      },
      {
        "id": "DEV-003",
        "difficulty": "clear",
        "text": "Hôm qua tôi đóng tiền điện tháng này hết bốn trăm hai mươi nghìn đồng"
      },
      {
        "id": "DEV-004",
        "difficulty": "clear",
        "text": "Tôi vừa mua một đôi giày thể thao giá năm trăm năm mươi nghìn đồng"
      },
      {
        "id": "DEV-021",
        "difficulty": "natural",
        "text": "Trưa nay ăn cơm sườn với canh chua hết bốn lăm ngàn"
      },
      {
        "id": "DEV-022",
        "difficulty": "natural",
        "text": "Hôm qua gọi Grab từ trường về nhà mất ba hai ngàn"
      },
      {
        "id": "DEV-023",
        "difficulty": "natural",
        "text": "Mới đóng tiền mạng wifi tháng mười hai hai trăm hai mươi ngàn"
      },
      {
        "id": "DEV-036",
        "difficulty": "hard",
        "text": "Tối qua đi nhậu với tụi bạn chia tiền hết hai xị"
      },
      {
        "id": "DEV-037",
        "difficulty": "hard",
        "text": "Sáng nay tạt qua Circle K mua bánh mì hết ba lăm cành"
      },
      {
        "id": "DEV-038",
        "difficulty": "hard",
        "text": "Hôm kia sửa bộ phanh xe máy hết một chai rưỡi lận"
      }
    ]
  },
  {
    "batchIndex": 1,
    "split": "test",
    "prompts": [
      {
        "id": "TEST-001",
        "difficulty": "clear",
        "text": "Bữa sáng hôm nay mình ăn hủ tiếu nam vang giá bốn mươi hai nghìn"
      },
      {
        "id": "TEST-002",
        "difficulty": "clear",
        "text": "Buổi chiều mình mua vé xe buýt tháng tốn bảy mươi ba nghìn"
      },
      {
        "id": "TEST-003",
        "difficulty": "clear",
        "text": "Vừa rồi mình thanh toán cước di động trả sau hai trăm mười nghìn"
      },
      {
        "id": "TEST-004",
        "difficulty": "clear",
        "text": "Ngày hôm qua mình đặt mua balo đựng laptop giá bốn trăm sáu mươi nghìn"
      },
      {
        "id": "TEST-021",
        "difficulty": "natural",
        "text": "Chiều nay làm ly bạc xỉu với cái bánh ngọt hết sáu lăm ngàn"
      },
      {
        "id": "TEST-022",
        "difficulty": "natural",
        "text": "Sáng qua bắt xe Be ra bến xe hết bốn mươi tám ngàn"
      },
      {
        "id": "TEST-023",
        "difficulty": "natural",
        "text": "Mới nạp gói data bốn G xài cả tháng hết một trăm ba mươi ngàn"
      },
      {
        "id": "TEST-036",
        "difficulty": "hard",
        "text": "Tối qua đi ăn buffet nướng ở quán mới hết ba xị rưỡi"
      },
      {
        "id": "TEST-037",
        "difficulty": "hard",
        "text": "Sáng nay mua ổ bánh mì thịt ở WinMart hết hai mươi tám cành"
      },
      {
        "id": "TEST-038",
        "difficulty": "hard",
        "text": "Hôm qua thay bình ắc quy xe máy hết đúng bốn lít"
      }
    ]
  },
  {
    "batchIndex": 2,
    "split": "dev",
    "prompts": [
      {
        "id": "DEV-005",
        "difficulty": "clear",
        "text": "Chiều nay tôi mua thuốc cảm cúm ở tiệm thuốc hết tám mươi lăm nghìn đồng"
      },
      {
        "id": "DEV-006",
        "difficulty": "clear",
        "text": "Hôm nay tôi đóng tiền phòng trọ hết hai triệu năm trăm nghìn đồng"
      },
      {
        "id": "DEV-007",
        "difficulty": "clear",
        "text": "Sáng nay tôi in tài liệu môn học hết hai mươi lăm nghìn đồng"
      },
      {
        "id": "DEV-008",
        "difficulty": "clear",
        "text": "Tối qua tôi đi xem phim rạp hết một trăm hai mươi nghìn đồng"
      },
      {
        "id": "DEV-024",
        "difficulty": "natural",
        "text": "Tối qua mua cái tai nghe trên Shopee hết hai trăm rưỡi"
      },
      {
        "id": "DEV-025",
        "difficulty": "natural",
        "text": "Sáng nay đi trà sữa Highlands tốn năm lăm ngàn"
      },
      {
        "id": "DEV-026",
        "difficulty": "natural",
        "text": "Hôm kia thay nhớt xe máy ở tiệm gần ngã tư hết một trăm mốt"
      },
      {
        "id": "DEV-039",
        "difficulty": "hard",
        "text": "Đầu tháng đóng tiền nhà trọ hết hai củ tám rồi"
      },
      {
        "id": "DEV-040",
        "difficulty": "hard",
        "text": "Chiều nay chốt cái áo khoác gió ngoài tiệm hết ba lít"
      },
      {
        "id": "DEV-041",
        "difficulty": "hard",
        "text": "Mới nhận lương gia sư dạy kèm tháng này ba củ hai"
      }
    ]
  },
  {
    "batchIndex": 3,
    "split": "test",
    "prompts": [
      {
        "id": "TEST-005",
        "difficulty": "clear",
        "text": "Buổi sáng mình mua băng gạc và thuốc sát trùng hết năm mươi hai nghìn"
      },
      {
        "id": "TEST-006",
        "difficulty": "clear",
        "text": "Ngày hôm qua mình sắm nước rửa chén cùng giấy vệ sinh chín mươi hai nghìn"
      },
      {
        "id": "TEST-007",
        "difficulty": "clear",
        "text": "Vừa rồi mình nộp lệ phí thi chứng chỉ tin học sáu trăm mười nghìn"
      },
      {
        "id": "TEST-008",
        "difficulty": "clear",
        "text": "Buổi tối mình mua vé xem hòa nhạc sinh viên một trăm sáu mươi nghìn"
      },
      {
        "id": "TEST-024",
        "difficulty": "natural",
        "text": "Hôm kia săn được đôi dép tổ ong trên Tiki giá chín mươi hai ngàn"
      },
      {
        "id": "TEST-025",
        "difficulty": "natural",
        "text": "Trưa nay ghé quán cơm tấm gần cổng sau tốn ba mươi tám ngàn"
      },
      {
        "id": "TEST-026",
        "difficulty": "natural",
        "text": "Hôm qua bơm bánh xe với tăng sên hết hai lăm ngàn"
      },
      {
        "id": "TEST-039",
        "difficulty": "hard",
        "text": "Hôm bữa thanh toán tiền thuê nhà nguyên tháng ba củ hai"
      },
      {
        "id": "TEST-040",
        "difficulty": "hard",
        "text": "Chiều nay tậu cái đồng hồ đeo tay hết một chai hai"
      },
      {
        "id": "TEST-041",
        "difficulty": "hard",
        "text": "Mới nhận lương phục vụ quán cà phê tháng rồi hai củ rưỡi"
      }
    ]
  },
  {
    "batchIndex": 4,
    "split": "dev",
    "prompts": [
      {
        "id": "DEV-009",
        "difficulty": "clear",
        "text": "Hôm nay tôi nhận lương làm thêm được hai triệu đồng"
      },
      {
        "id": "DEV-010",
        "difficulty": "clear",
        "text": "Hôm qua tôi được thưởng hoàn thành bài nhóm ba trăm nghìn đồng"
      },
      {
        "id": "DEV-011",
        "difficulty": "clear",
        "text": "Hôm nay tôi bán lại bàn học cũ thu về bốn trăm nghìn đồng"
      },
      {
        "id": "DEV-012",
        "difficulty": "clear",
        "text": "Hôm qua tôi đi mừng cưới bạn hết năm trăm nghìn đồng"
      },
      {
        "id": "DEV-027",
        "difficulty": "natural",
        "text": "Mới gia hạn gói Spotify nghe nhạc tháng này năm mươi chín ngàn"
      },
      {
        "id": "DEV-028",
        "difficulty": "natural",
        "text": "Hôm qua nhận được tiền hoàn tiền mua hàng tám mươi ngàn"
      },
      {
        "id": "DEV-029",
        "difficulty": "natural",
        "text": "Tuần rồi tôi có đi cắt tóc hết bảy mươi ngàn"
      },
      {
        "id": "DEV-042",
        "difficulty": "hard",
        "text": "Hôm bữa đi đánh bi a với nhóm hết một xị hai"
      },
      {
        "id": "DEV-043",
        "difficulty": "hard",
        "text": "Mua vé tập bơi ở hồ bơi thành phố hết bốn chục cành"
      },
      {
        "id": "DEV-044",
        "difficulty": "hard",
        "text": "Mới gửi xe ở bãi siêu thị hết năm cành"
      }
    ]
  },
  {
    "batchIndex": 5,
    "split": "test",
    "prompts": [
      {
        "id": "TEST-009",
        "difficulty": "clear",
        "text": "Vừa rồi mình được nhận học bổng khuyến khích học tập bốn triệu hai trăm"
      },
      {
        "id": "TEST-010",
        "difficulty": "clear",
        "text": "Ngày hôm qua mình nhận quà lì xì sinh nhật năm trăm ba mươi nghìn"
      },
      {
        "id": "TEST-011",
        "difficulty": "clear",
        "text": "Buổi chiều mình thanh lý chiếc quạt máy cũ thu được hai trăm sáu mươi nghìn"
      },
      {
        "id": "TEST-012",
        "difficulty": "clear",
        "text": "Hôm kia mình nộp phí làm lại thẻ căn cước hết bảy mươi tư nghìn"
      },
      {
        "id": "TEST-027",
        "difficulty": "natural",
        "text": "Tối qua rủ bạn đi hát karaoke chia đều mỗi đứa một trăm bảy mươi ngàn"
      },
      {
        "id": "TEST-028",
        "difficulty": "natural",
        "text": "Mới nhận tiền thưởng cuộc thi ý tưởng sinh viên năm trăm ngàn"
      },
      {
        "id": "TEST-029",
        "difficulty": "natural",
        "text": "Mấy hôm trước mình mới mua bộ móc phơi đồ hết năm mươi lăm ngàn"
      },
      {
        "id": "TEST-042",
        "difficulty": "hard",
        "text": "Hôm kia đặt vé CGV coi phim hành động hết chín lăm cành"
      },
      {
        "id": "TEST-043",
        "difficulty": "hard",
        "text": "Tuần trước có mua hộp khẩu trang y tế hết năm chục cành"
      },
      {
        "id": "TEST-044",
        "difficulty": "hard",
        "text": "Mới bắt Xanh SM đi sân bay hết hai xị"
      }
    ]
  },
  {
    "batchIndex": 6,
    "split": "dev",
    "prompts": [
      {
        "id": "DEV-013",
        "difficulty": "clear",
        "text": "Trưa nay tôi uống cà phê sữa đá hết ba mươi nghìn đồng"
      },
      {
        "id": "DEV-014",
        "difficulty": "clear",
        "text": "Hôm kia tôi đi xe khách về quê hết một trăm năm mươi nghìn đồng"
      },
      {
        "id": "DEV-015",
        "difficulty": "clear",
        "text": "Hôm nay tôi nạp thẻ điện thoại hết một trăm nghìn đồng"
      },
      {
        "id": "DEV-016",
        "difficulty": "clear",
        "text": "Hôm qua tôi mua nước giặt quần áo hết một trăm bốn mươi nghìn đồng"
      },
      {
        "id": "DEV-030",
        "difficulty": "natural",
        "text": "Sáng nay mua mấy hộp sữa tươi uống dần hết chín mươi lăm ngàn"
      },
      {
        "id": "DEV-031",
        "difficulty": "natural",
        "text": "Hôm qua đóng tiền nước sinh hoạt hết bảy mươi lăm ngàn"
      },
      {
        "id": "DEV-032",
        "difficulty": "natural",
        "text": "Bạn cùng lớp mới trả nợ tiền ăn chung một trăm rưỡi"
      },
      {
        "id": "DEV-045",
        "difficulty": "hard",
        "text": "Sáng nay tôi ghé quán quen ăn bún bò với bạn thân"
      },
      {
        "id": "DEV-046",
        "difficulty": "hard",
        "text": "Hôm qua tôi vừa đổ hai lít xăng ở cây xăng đầu đường"
      },
      {
        "id": "DEV-047",
        "difficulty": "hard",
        "text": "Hôm nay có khoản năm trăm ngàn liên quan tới anh Hùng"
      }
    ]
  },
  {
    "batchIndex": 7,
    "split": "test",
    "prompts": [
      {
        "id": "TEST-013",
        "difficulty": "clear",
        "text": "Đêm qua mình mua trái cây tươi ngoài chợ hết một trăm mười lăm nghìn"
      },
      {
        "id": "TEST-014",
        "difficulty": "clear",
        "text": "Vừa rồi mình vá vỏ xe đạp điện hết ba mươi bảy nghìn"
      },
      {
        "id": "TEST-015",
        "difficulty": "clear",
        "text": "Hôm kia mình nộp tiền thu gom rác thải hàng tháng ba mươi ba nghìn"
      },
      {
        "id": "TEST-016",
        "difficulty": "clear",
        "text": "Buổi sáng mình đặt bộ bàn phím cơ trên Lazada giá bảy trăm sáu mươi nghìn"
      },
      {
        "id": "TEST-030",
        "difficulty": "natural",
        "text": "Tối nay đặt lẩu gà lá é ăn chung hết hai trăm bốn mươi ngàn"
      },
      {
        "id": "TEST-031",
        "difficulty": "natural",
        "text": "Hôm kia đóng tiền tập gym theo tháng hết ba trăm rưỡi"
      },
      {
        "id": "TEST-032",
        "difficulty": "natural",
        "text": "Nhóm học chung vừa chuyển lại tiền in bài hai trăm mười ngàn"
      },
      {
        "id": "TEST-045",
        "difficulty": "hard",
        "text": "Trưa nay mình đi siêu thị mua ít đồ ăn trưa cho phòng"
      },
      {
        "id": "TEST-046",
        "difficulty": "hard",
        "text": "Buổi sáng mình ghé cây xăng đổ ba lít xăng đầy bình"
      },
      {
        "id": "TEST-047",
        "difficulty": "hard",
        "text": "Hôm qua phát sinh hai trăm năm mươi ngàn với bạn Lan"
      }
    ]
  },
  {
    "batchIndex": 8,
    "split": "dev",
    "prompts": [
      {
        "id": "DEV-017",
        "difficulty": "clear",
        "text": "Sáng nay tôi mua hai quyển giáo trình lập trình hết một trăm tám mươi nghìn đồng"
      },
      {
        "id": "DEV-018",
        "difficulty": "clear",
        "text": "Hôm nay gia đình gửi tiền sinh hoạt cho tôi ba triệu đồng"
      },
      {
        "id": "DEV-019",
        "difficulty": "clear",
        "text": "Hôm kia tôi đi khám răng định kỳ hết ba trăm năm mươi nghìn đồng"
      },
      {
        "id": "DEV-020",
        "difficulty": "clear",
        "text": "Tối nay tôi đặt áo khoác mùa đông hết ba trăm hai mươi nghìn đồng"
      },
      {
        "id": "DEV-033",
        "difficulty": "natural",
        "text": "Chiều nay đi photo tập bài giảng hết mười tám ngàn"
      },
      {
        "id": "DEV-034",
        "difficulty": "natural",
        "text": "Hôm kia mua lọ vitamin tổng hợp hết hai trăm tám mươi ngàn"
      },
      {
        "id": "DEV-035",
        "difficulty": "natural",
        "text": "Tháng trước tôi có mua cái nồi cơm điện hết sáu trăm ngàn"
      },
      {
        "id": "DEV-048",
        "difficulty": "hard",
        "text": "Chiều nay tôi mua ba chai nước khoáng mang về phòng"
      },
      {
        "id": "DEV-049",
        "difficulty": "hard",
        "text": "Mới đi ăn vặt ngoài công viên tốn hết mấy xị luôn"
      },
      {
        "id": "DEV-050",
        "difficulty": "hard",
        "text": "Ngày mai tôi sẽ đóng tiền học phí tiếng Anh ba triệu đồng"
      }
    ]
  },
  {
    "batchIndex": 9,
    "split": "test",
    "prompts": [
      {
        "id": "TEST-017",
        "difficulty": "clear",
        "text": "Ngày hôm qua mình đăng ký khóa học lập trình trực tuyến tám trăm bảy mươi nghìn"
      },
      {
        "id": "TEST-018",
        "difficulty": "clear",
        "text": "Vừa rồi công ty chuyển khoản lương thực tập ba triệu sáu trăm nghìn"
      },
      {
        "id": "TEST-019",
        "difficulty": "clear",
        "text": "Ngày hôm qua mình ghé phòng khám xét nghiệm máu tổng quát bốn trăm mười nghìn"
      },
      {
        "id": "TEST-020",
        "difficulty": "clear",
        "text": "Vừa rồi mình thanh toán phí quản lý khu nhà hết hai trăm lẻ năm nghìn"
      },
      {
        "id": "TEST-033",
        "difficulty": "natural",
        "text": "Sáng nay mua tập vở với bút bi ở nhà sách hết sáu mươi hai ngàn"
      },
      {
        "id": "TEST-034",
        "difficulty": "natural",
        "text": "Dạo gần đây có gửi quà ủng hộ quỹ lớp một trăm ngàn"
      },
      {
        "id": "TEST-035",
        "difficulty": "natural",
        "text": "Hôm qua gia hạn tài khoản Netflix chung tốn bảy mươi tám ngàn"
      },
      {
        "id": "TEST-048",
        "difficulty": "hard",
        "text": "Tối qua mình mua hai chai trà xanh ở tiệm tạp hóa"
      },
      {
        "id": "TEST-049",
        "difficulty": "hard",
        "text": "Hôm nay sửa cái điện thoại mà tốn đâu đó vài xị"
      },
      {
        "id": "TEST-050",
        "difficulty": "hard",
        "text": "Tuần sau mình sẽ thanh toán tiền vé máy bay hai triệu đồng"
      }
    ]
  }
];

export function getResearchBatchByIndex(index: number): ResearchPromptBatch {
  const safe = Number.isFinite(index) && index >= 0 ? Math.floor(index) : 0;
  return RESEARCH_PROMPT_BATCHES[safe % RESEARCH_PROMPT_BATCHES.length];
}
