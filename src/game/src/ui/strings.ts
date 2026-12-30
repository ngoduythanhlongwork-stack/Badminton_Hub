import type { Difficulty } from "../sim/ai";
import type { Grade } from "../sim/player";
import type { PointReason } from "../sim/world";
import type { Venue } from "../venue";

export type CharacterId = "ti-lua" | "anh-hai" | "ut-mai" | "chi-sen" | "ly-tong-vy" | "lam-dan";

export const CHARACTERS: Record<CharacterId, { name: string; blurb: string; color: string }> = {
  "ti-lua": { name: "Tí Lửa", blurb: "Nhỏ con, nhanh chân, thích đập cầu.", color: "#e4572e" },
  "anh-hai": { name: "Anh Hai", blurb: "Điềm tĩnh, chắc tay, đánh đâu ra đó.", color: "#2c4f9e" },
  // The two women are made up, names and looks both (owner's request of 2026-12-30).
  "ut-mai": { name: "Út Mai", blurb: "Lanh lẹ, khéo tay, bỏ nhỏ sát lưới.", color: "#e0a80b" },
  "chi-sen": { name: "Chị Sen", blurb: "Dẻo dai, bền bỉ, không bỏ quả nào.", color: "#d9507f" },
  // The two tournament players carry the names of two real players, by the owner's decision (2026-12-25). Only the
  // names: how they look is made up (render/character/looks.ts) and is nobody's likeness. Whether the names may be
  // used is the owner's to clear with the players before the game is shown to the public.
  "ly-tong-vy": { name: "Lý Tông Vỹ", blurb: "Tuyển thủ. Cứu mọi cầu, phản công như chớp.", color: "#13a89e" },
  "lam-dan": { name: "Lâm Đan", blurb: "Tuyển thủ. Lì đòn, cú đập như sấm.", color: "#6a2c91" },
};

/** Who stands across the net from each character: the yard's two play each other, so do the two women, and so do the two tournament players. */
export const FOE: Record<CharacterId, CharacterId> = {
  "ti-lua": "anh-hai",
  "anh-hai": "ti-lua",
  "ut-mai": "chi-sen",
  "chi-sen": "ut-mai",
  "ly-tong-vy": "lam-dan",
  "lam-dan": "ly-tong-vy",
};

export const VENUE_TEXT: Record<Venue, { name: string; detail: string }> = {
  yard: { name: "Sân trường", detail: "Nền xi măng dưới tán phượng." },
  arena: { name: "Nhà thi đấu", detail: "Thảm đấu, trọng tài, khán đài kín chỗ." },
};

export const GRADE_TEXT: Record<Grade, string> = {
  perfect: "Chuẩn!",
  good: "Tốt",
  early: "Sớm",
  late: "Trễ",
  miss: "Hụt",
};

/** Shown in place of the grade when the shuttle was reached by a dive. */
export const SAVE_TEXT = "Cứu cầu!";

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
  /** The name breaks here and nowhere else where it does not fit on one line. */
  title: ["HUYỀN THOẠI", "SÂN CẦU"],
  tagline: "Từ sân trường tới nhà thi đấu lớn, một cây vợt không nhường ai.",
  quickPlay: "Đánh nhanh",
  exit: "Thoát",
  exitTo: "Thoát về trang chủ Badminton Hub",
  enter: "Vào trận",
  back: "Quay lại",
  character: "Nhân vật",
  venue: "Sân",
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
  change: "Đổi nhân vật, đổi sân",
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
  tips: [
    "Chạy vào vòng vàng. Khi vòng sáng lên là bấm được.",
    "Giữ hướng lúc vợt chạm cầu để chọn điểm rơi.",
    "Cầu thấp hơi xa tầm: cứ bấm, nhân vật tự lao người cứu cầu.",
  ],
} as const;
