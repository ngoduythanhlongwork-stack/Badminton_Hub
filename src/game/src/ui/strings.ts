import type { Difficulty } from "../sim/ai";
import type { Grade } from "../sim/player";
import type { PointReason } from "../sim/world";

export type CharacterId = "ti-lua" | "anh-hai";

export const CHARACTERS: Record<CharacterId, { name: string; blurb: string; color: string }> = {
  "ti-lua": { name: "Tí Lửa", blurb: "Nhỏ con, nhanh chân, thích đập cầu.", color: "#e4572e" },
  "anh-hai": { name: "Anh Hai", blurb: "Điềm tĩnh, chắc tay, đánh đâu ra đó.", color: "#2c4f9e" },
};

export const GRADE_TEXT: Record<Grade, string> = {
  perfect: "Chuẩn!",
  good: "Tốt",
  early: "Sớm",
  late: "Trễ",
  miss: "Hụt",
};

export const REASON_TEXT: Record<PointReason, string> = {
  in: "Cầu trong sân",
  out: "Cầu ra ngoài",
  net: "Cầu mắc lưới",
  serviceFault: "Giao cầu hỏng",
};

export const DIFFICULTY_TEXT: Record<Difficulty, string> = { easy: "Dễ", normal: "Vừa" };

export const FORMAT_TEXT = {
  quick: { name: "Đánh nhanh", detail: "1 game 11 điểm" },
  full: { name: "Đủ luật", detail: "3 game 21 điểm" },
} as const;

export const TEXT = {
  title: "SÂN NHÀ",
  tagline: "Một cây vợt, một khoảng sân, một trận không nhường.",
  preview: "Bản thử: hình khối tạm, chưa có nhân vật và sân trường.",
  quickPlay: "Đánh nhanh",
  enter: "Vào trận",
  back: "Quay lại",
  character: "Nhân vật",
  difficulty: "Đối thủ",
  format: "Trận",
  paused: "Tạm dừng",
  resume: "Tiếp tục",
  controls: "Điều khiển",
  soundOn: "Âm thanh: bật",
  soundOff: "Âm thanh: tắt",
  quit: "Về màn hình chính",
  won: "Bạn thắng!",
  lost: "Bạn thua",
  rematch: "Đánh lại",
  change: "Đổi nhân vật",
  realMatch: "Muốn đánh thật? Tìm kèo trên Badminton Hub",
  game: "Game",
  pointTo: "Điểm cho",
  wonGame: "thắng game",
  wonMatch: "thắng trận",
  serving: "đang giao cầu",
  serveKeyboard: "Bạn giao cầu. Bấm I để giao cao, U để giao ngắn.",
  serveTouch: "Bạn giao cầu. Chạm Phông để giao cao, Bỏ nhỏ để giao ngắn.",
  noWebgl: "Trình duyệt này không bật được đồ họa 3D (WebGL), nên game chưa chạy được ở đây.",
  pause: "Tạm dừng",
} as const;

export const GUIDE = {
  keyboard: [
    ["W A S D / mũi tên", "Di chuyển"],
    ["I", "Phông cầu (cao, sâu)"],
    ["U", "Bỏ nhỏ"],
    ["J", "Đánh ngang"],
    ["L", "Đập cầu"],
    ["Esc", "Tạm dừng"],
  ],
  touch: [
    ["Ngón trái", "Kéo để di chuyển"],
    ["Ngón phải", "Bốn nút đánh cầu"],
  ],
  tips: ["Chạy vào vòng vàng. Khi vòng sáng lên là bấm được.", "Giữ hướng lúc vợt chạm cầu để chọn điểm rơi."],
} as const;
