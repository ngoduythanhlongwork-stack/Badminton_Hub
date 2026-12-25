import { playersPerSide, type Format } from "./court";
import type { AnalysisStats } from "./stats";

/*
 * Plain-word remarks for one player, from fixed rules over the measured numbers. Each remark quotes
 * the number it comes from, so a player can check it against the court drawing. The rules read
 * positions only: nothing here judges a stroke, a shot choice or who won the rally.
 */

export type Insight = {
  /** "good": worth keeping. "improve": something to try. "note": context for reading the numbers. */
  tone: "good" | "improve" | "note";
  title: string;
  body: string;
};

/** Seen less than this share of the clip, a player's numbers are mostly bridged gaps. */
const SEEN_ENOUGH = 0.7;
const BACK_HEAVY = 0.6;
const FRONT_HEAVY = 0.5;
const BALANCED_MIDDLE = 0.45;
const ONE_SIDED = 0.68;
const FIXED_FORMATION = 0.8;
const TOO_CLOSE = 2.2;
const TOO_FAR = 4.6;
/** Share of the own half visited: singles players cover it alone, doubles players share it. */
const COVERAGE = { SINGLES: { narrow: 0.45, wide: 0.7 }, DOUBLES: { narrow: 0.3, wide: 0.55 } };

function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
}

function metres(value: number): string {
  return `${value.toFixed(1).replace(".", ",")} m`;
}

export function insightsFor(slot: number, stats: AnalysisStats, format: Format): Insight[] {
  const player = stats.players[slot];
  if (!player || player.seen === 0) {
    return [
      {
        tone: "note",
        title: "Không tìm thấy người này trong video",
        body: "Kiểm tra lại bốn góc sân đã đánh dấu và thể thức đã chọn, rồi phân tích lại.",
      },
    ];
  }

  const doubles = format === "DOUBLES";
  const insights: Insight[] = [];

  if (player.depth.back >= BACK_HEAVY) {
    insights.push({
      tone: "improve",
      title: "Ở cuối sân nhiều",
      body: `Đứng ở một phần ba cuối sân ${percent(player.depth.back)} thời gian. Sau mỗi lần lùi về cuối sân, thử bước lên giữa sân sớm hơn để kịp đón cầu ngắn.`,
    });
  } else if (player.depth.front >= FRONT_HEAVY) {
    insights.push(
      doubles
        ? {
            tone: "note",
            title: "Chơi sát lưới nhiều",
            body: `Ở một phần ba sát lưới ${percent(player.depth.front)} thời gian. Vị trí này hợp với vai đánh lưới; cầu bổng ra sau sẽ do đồng đội đón, nên thống nhất trước với nhau.`,
          }
        : {
            tone: "improve",
            title: "Đứng sát lưới nhiều",
            body: `Ở một phần ba sát lưới ${percent(player.depth.front)} thời gian. Đứng đó lâu dễ bị ép cầu ra cuối sân; thử lùi về giữa sân sau mỗi cú bỏ nhỏ.`,
          },
    );
  } else if (player.depth.middle >= BALANCED_MIDDLE) {
    insights.push({
      tone: "good",
      title: "Giữ vị trí giữa sân tốt",
      body: `Ở giữa sân ${percent(player.depth.middle)} thời gian, từ đó lên lưới hay lùi về cuối sân đều gần.`,
    });
  }

  const sideShare = Math.max(player.lateral.left, player.lateral.right);
  if (sideShare >= ONE_SIDED) {
    const side = player.lateral.left > player.lateral.right ? "trái" : "phải";
    const other = side === "trái" ? "phải" : "trái";
    insights.push(
      doubles
        ? {
            tone: "note",
            title: `Giữ nửa sân bên ${side}`,
            body: `Ở nửa sân bên ${side} ${percent(sideShare)} thời gian (trái, phải tính theo sân mô phỏng).`,
          }
        : {
            tone: "improve",
            title: `Lệch về bên ${side}`,
            body: `Ở nửa sân bên ${side} ${percent(sideShare)} thời gian (trái, phải tính theo sân mô phỏng), nên bên ${other} hay bị trống. Thử về lại giữa sân sau mỗi cú đánh.`,
          },
    );
  }

  const limits = COVERAGE[format];
  if (player.coverage < limits.narrow) {
    insights.push({
      tone: "improve",
      title: "Di chuyển trong vùng hẹp",
      body: `Chỉ có mặt ở ${percent(player.coverage)} diện tích nửa sân của mình. Xem phần sáng trên sân mô phỏng để biết vùng nào ít khi tới.`,
    });
  } else if (player.coverage >= limits.wide) {
    insights.push({
      tone: "good",
      title: "Phủ sân rộng",
      body: `Có mặt ở ${percent(player.coverage)} diện tích nửa sân của mình.`,
    });
  }

  if (doubles) {
    const pair = stats.pairs[Math.floor(slot / playersPerSide(format))];
    if (pair) {
      if (1 - pair.frontBack >= FIXED_FORMATION) {
        insights.push({
          tone: "improve",
          title: "Hai người gần như luôn đứng song song",
          body: `Đứng song song với đồng đội ${percent(1 - pair.frontBack)} thời gian. Khi một người đánh từ cuối sân, người còn lại thử lên lưới (đội hình trước–sau) để giữ thế tấn công.`,
        });
      } else if (pair.frontBack >= FIXED_FORMATION) {
        insights.push({
          tone: "improve",
          title: "Hai người gần như luôn đứng trước–sau",
          body: `Đứng trước–sau với đồng đội ${percent(pair.frontBack)} thời gian. Khi phải đỡ cầu, thử dàn ngang để mỗi người giữ một nửa sân.`,
        });
      } else {
        insights.push({
          tone: "good",
          title: "Có đổi đội hình với đồng đội",
          body: `Trước–sau ${percent(pair.frontBack)} thời gian, song song ${percent(1 - pair.frontBack)} thời gian.`,
        });
      }
      if (pair.spacing < TOO_CLOSE) {
        insights.push({
          tone: "improve",
          title: "Đứng gần đồng đội",
          body: `Trung bình cách đồng đội ${metres(pair.spacing)}. Hai người đứng gần nhau thì phần sân còn lại bị trống.`,
        });
      } else if (pair.spacing > TOO_FAR) {
        insights.push({
          tone: "improve",
          title: "Đứng xa đồng đội",
          body: `Trung bình cách đồng đội ${metres(pair.spacing)}. Khoảng giữa hai người rộng thì cầu đánh vào giữa khó đỡ.`,
        });
      }
    }
  }

  if (player.seen < SEEN_ENOUGH) {
    insights.push({
      tone: "note",
      title: "Số liệu của người này kém tin cậy",
      body: `Chỉ nhìn thấy trong ${percent(player.seen)} thời gian, phần còn lại bị che hoặc ra khỏi khung hình nên vị trí là ước lượng.`,
    });
  }

  return insights;
}
