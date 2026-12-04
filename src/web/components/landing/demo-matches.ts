/**
 * Illustrative matches for the landing page. Not real games, venues or people:
 * every place they render is labelled "Ví dụ minh họa". Replace with live data
 * only through the matches API, never by editing these into "real" examples.
 */
export type DemoMatch = {
  id: string;
  start: string;
  end: string;
  district: string;
  distance: string;
  format: string;
  level: string;
  openSlots: number;
  capacity: number;
  feePerPerson: string;
  host: string;
  hostRecord: string;
  reasons: string[];
};

export const featuredMatch: DemoMatch = {
  id: "demo-q10",
  start: "19:00",
  end: "21:00",
  district: "Quận 10",
  distance: "1,5 km",
  format: "Đánh đôi",
  level: "Trung bình",
  openSlots: 2,
  capacity: 8,
  feePerPerson: "60.000 đ",
  host: "Khoa",
  hostRecord: "14/14 kèo diễn ra đúng hẹn",
  reasons: ["Cùng trình độ", "Cách 1,5 km", "Đúng giờ bạn hay chơi"],
};

export const otherMatches: DemoMatch[] = [
  {
    id: "demo-bt",
    start: "18:30",
    end: "20:30",
    district: "Bình Thạnh",
    distance: "3,2 km",
    format: "Đôi nam nữ",
    level: "Trung bình+",
    openSlots: 1,
    capacity: 6,
    feePerPerson: "75.000 đ",
    host: "Thảo",
    hostRecord: "9/10 kèo diễn ra đúng hẹn",
    reasons: [],
  },
  {
    id: "demo-pn",
    start: "20:00",
    end: "22:00",
    district: "Phú Nhuận",
    distance: "2,4 km",
    format: "Đánh đôi",
    level: "Mới chơi+",
    openSlots: 4,
    capacity: 8,
    feePerPerson: "50.000 đ",
    host: "Quân",
    hostRecord: "6/6 kèo diễn ra đúng hẹn",
    reasons: [],
  },
];

export type DemoRosterEntry = { name: string; status: "received" | "reported" | "unpaid" };

export const demoRoster: DemoRosterEntry[] = [
  { name: "Minh", status: "received" },
  { name: "Thảo", status: "received" },
  { name: "Hà", status: "reported" },
  { name: "Tuấn", status: "reported" },
  { name: "Long", status: "unpaid" },
  { name: "Vy", status: "received" },
];
