import type { Build } from "./pose";

export type CharacterId = "ti-lua" | "anh-hai" | "ut-mai" | "chi-sen" | "ly-tong-vy" | "lam-dan";

/** Colours and shapes that tell the two characters apart; the rig turns these into meshes. */
export interface Look {
  build: Build;
  skin: number;
  hair: number;
  hairStyle: "spiky" | "crew" | "swept" | "ponytail" | "bob";
  shirt: number;
  shirtTrim: number;
  collar: boolean;
  shorts: number;
  shoes: number;
  socks: number;
  racket: number;
  wristband: number | null;
  /** The colour of the eyes. */
  iris: number;
  /** The sole of the shoe. */
  sole: number;
  /** What is printed on the shirt: flame strokes, a polo's placket, coloured shoulders or a chevron. */
  pattern: "slash" | "polo" | "yoke" | "vee";
  /** What is written on the back of the shirt, and in what colour. One or two characters are drawn large. */
  back: string;
  backInk: number;
  /** A sweatband round the head, for those who wear one. */
  headband?: number;
  /** A short skirt over the shorts, in the same colour. */
  skirt?: boolean;
  /** Longer lashes and finer brows. */
  lashes?: boolean;
  /** How thick the limbs and trunk are drawn, relative to a slim adult. */
  bulk: number;
  headRadius: number;
}

export const LOOKS: Record<CharacterId, Look> = {
  // Tí Lửa: young, small and wiry; orange-red T-shirt, black shorts, white shoes, orange racket.
  "ti-lua": {
    build: { thigh: 0.39, shin: 0.4, hipHalf: 0.085, torso: 0.43, shoulderHalf: 0.165, upperArm: 0.25, forearm: 0.24, neck: 0.2, racket: 0.56, stance: 0.2, cheer: "jump" },
    skin: 0xe9b98a,
    hair: 0x1c1512,
    hairStyle: "spiky",
    shirt: 0xe8512a,
    shirtTrim: 0xffd36b,
    collar: false,
    shorts: 0x1b1b1f,
    shoes: 0xf5f2ea,
    socks: 0xf5f2ea,
    racket: 0xf08a24,
    wristband: null,
    iris: 0x4a2a14,
    sole: 0xe8512a,
    pattern: "slash",
    back: "7",
    backInk: 0xffd36b,
    bulk: 0.86,
    headRadius: 0.142,
  },
  // Anh Hai: about forty, broad and a little heavy; indigo polo, grey shorts, wristband, blue racket.
  "anh-hai": {
    build: { thigh: 0.44, shin: 0.45, hipHalf: 0.105, torso: 0.5, shoulderHalf: 0.215, upperArm: 0.29, forearm: 0.27, neck: 0.22, racket: 0.56, stance: 0.24, cheer: "nod" },
    skin: 0xd9a273,
    hair: 0x17120f,
    hairStyle: "crew",
    shirt: 0x27357e,
    shirtTrim: 0xf4ecd6,
    collar: true,
    shorts: 0x7b8087,
    shoes: 0x2b3a67,
    socks: 0xf5f2ea,
    racket: 0x2f6fd0,
    wristband: 0xf4ecd6,
    iris: 0x3a2413,
    sole: 0xf4ecd6,
    pattern: "polo",
    back: "2",
    backInk: 0xf4ecd6,
    bulk: 1.12,
    headRadius: 0.146,
  },
  // Út Mai: a girl in her teens, light and quick; apricot-blossom yellow shirt with leaf-green trim, white skirt,
  // hair tied up in a tail. Made up, name and looks both.
  "ut-mai": {
    build: { thigh: 0.4, shin: 0.41, hipHalf: 0.09, torso: 0.43, shoulderHalf: 0.156, upperArm: 0.25, forearm: 0.24, neck: 0.2, racket: 0.56, stance: 0.2, cheer: "jump" },
    skin: 0xeec19b,
    hair: 0x1f1613,
    hairStyle: "ponytail",
    shirt: 0xf5c02a,
    shirtTrim: 0x2f8a55,
    collar: false,
    shorts: 0xfaf6ec,
    shoes: 0xfaf6ec,
    socks: 0xfaf6ec,
    racket: 0x2f8a55,
    wristband: 0x2f8a55,
    iris: 0x4a2a14,
    sole: 0xf5c02a,
    pattern: "vee",
    back: "9",
    backInk: 0x2f8a55,
    skirt: true,
    lashes: true,
    bulk: 0.84,
    headRadius: 0.14,
  },
  // Chị Sen: a woman of about thirty, steady and tireless; lotus-pink shirt with cream shoulders, deep green skirt,
  // hair cut to the jaw. Made up, name and looks both.
  "chi-sen": {
    build: { thigh: 0.43, shin: 0.44, hipHalf: 0.099, torso: 0.46, shoulderHalf: 0.172, upperArm: 0.27, forearm: 0.255, neck: 0.21, racket: 0.56, stance: 0.22, cheer: "nod" },
    skin: 0xe2af86,
    hair: 0x191210,
    hairStyle: "bob",
    shirt: 0xe2608c,
    shirtTrim: 0xfdf3e3,
    collar: false,
    shorts: 0x1f4d3d,
    shoes: 0xfdf3e3,
    socks: 0xfdf3e3,
    racket: 0xe2608c,
    wristband: null,
    iris: 0x3a2413,
    sole: 0xe2608c,
    pattern: "yoke",
    back: "4",
    backInk: 0xfdf3e3,
    skirt: true,
    lashes: true,
    bulk: 0.92,
    headRadius: 0.141,
  },
  // The two tournament players. The names are real players' (see ui/strings.ts); the looks are invented and are
  // not theirs: no real face, no real kit, and colours kept away from any national team's.
  // The first: lean and long in the leg; white shirt with a teal band, navy shorts, headband.
  "ly-tong-vy": {
    build: { thigh: 0.43, shin: 0.44, hipHalf: 0.092, torso: 0.47, shoulderHalf: 0.19, upperArm: 0.28, forearm: 0.26, neck: 0.21, racket: 0.56, stance: 0.22, cheer: "jump" },
    skin: 0xe0ad7f,
    hair: 0x15110f,
    hairStyle: "swept",
    shirt: 0xf2f4f5,
    shirtTrim: 0x13a89e,
    collar: false,
    shorts: 0x18243f,
    shoes: 0x13a89e,
    socks: 0xf5f2ea,
    racket: 0xc8e03a,
    wristband: 0x13a89e,
    headband: 0x13a89e,
    iris: 0x3d2716,
    sole: 0xf5f2ea,
    pattern: "yoke",
    back: "SÂN CẦU",
    backInk: 0x13a89e,
    bulk: 0.95,
    headRadius: 0.138,
  },
  // The second: tall and broad in the shoulder; purple polo with gold trim, black shorts.
  "lam-dan": {
    build: { thigh: 0.45, shin: 0.46, hipHalf: 0.1, torso: 0.5, shoulderHalf: 0.21, upperArm: 0.3, forearm: 0.275, neck: 0.22, racket: 0.56, stance: 0.24, cheer: "nod" },
    skin: 0xd6a074,
    hair: 0x120f0d,
    hairStyle: "crew",
    shirt: 0x6a2c91,
    shirtTrim: 0xf2c230,
    collar: true,
    shorts: 0x16161a,
    shoes: 0x16161a,
    socks: 0x16161a,
    racket: 0x8d49c4,
    wristband: 0xf2c230,
    iris: 0x33200f,
    sole: 0xf2c230,
    pattern: "vee",
    back: "SÂN CẦU",
    backInk: 0xf2c230,
    bulk: 1.04,
    headRadius: 0.142,
  },
};
