import type { AgentAvatar } from "../../shared/agents.ts";
import type { ACCESSORIES } from "./accessories.tsx";
import type { EYES, MOUTHS } from "./faces.tsx";
import type { Hair } from "./hair.ts";
import type { MARKS } from "./marks.tsx";
import type { OUTFITS } from "./outfits.tsx";
import type { SKINS } from "./skins.ts";
import { afro, curls, curlytop, locs } from "./curlyHair.tsx";
import { beanie, beret, cap, hijab } from "./headwear.tsx";
import { bob, cat, long, shaggy, waves } from "./looseHair.tsx";
import { beard, bowl, buzz, curtains, mohawk, pixie, quiff, sidepart, spiky, tousled } from "./shortHair.tsx";
import { braids, buns, ponytail, puffs, ringlets, sidebraid, topbun, topknot, twintails } from "./tiedHair.tsx";

type Look = {
  hair: Hair;
  skin: keyof typeof SKINS;
  outfit: keyof typeof OUTFITS;
  eyes: keyof typeof EYES;
  mouth: keyof typeof MOUTHS;
  hasLashes?: boolean;
  mark?: keyof typeof MARKS;
  accessory?: keyof typeof ACCESSORIES;
};

export const CAST: Record<AgentAvatar, Look> = {
  bob: { hair: bob, skin: "fair", outfit: "scallop", eyes: "happy", mouth: "open", hasLashes: true },
  twintails: { hair: twintails, skin: "fair", outfit: "turtleneck", eyes: "open", mouth: "cat", hasLashes: true },
  long: { hair: long, skin: "light", outfit: "scallop", eyes: "calm", mouth: "smile", hasLashes: true },
  ponytail: { hair: ponytail, skin: "tan", outfit: "hoodie", eyes: "wink", mouth: "open", hasLashes: true },
  buns: { hair: buns, skin: "light", outfit: "crew", eyes: "open", mouth: "smile", hasLashes: true },
  braids: {
    hair: braids,
    skin: "fair",
    outfit: "shirt",
    eyes: "open",
    mouth: "smile",
    hasLashes: true,
    accessory: "glasses",
  },
  curls: { hair: curls, skin: "brown", outfit: "turtleneck", eyes: "happy", mouth: "open", hasLashes: true },
  waves: { hair: waves, skin: "tan", outfit: "scallop", eyes: "open", mouth: "smile", hasLashes: true },
  pixie: {
    hair: pixie,
    skin: "light",
    outfit: "hoodie",
    eyes: "wink",
    mouth: "smirk",
    hasLashes: true,
    accessory: "earrings",
  },
  topbun: {
    hair: topbun,
    skin: "fair",
    outfit: "turtleneck",
    eyes: "happy",
    mouth: "smile",
    hasLashes: true,
    mark: "freckles",
  },
  puffs: { hair: puffs, skin: "deep", outfit: "crew", eyes: "open", mouth: "open", hasLashes: true },
  hijab: { hair: hijab, skin: "tan", outfit: "crew", eyes: "open", mouth: "smile", hasLashes: true },
  beret: { hair: beret, skin: "light", outfit: "turtleneck", eyes: "calm", mouth: "cat", hasLashes: true },
  cat: { hair: cat, skin: "fair", outfit: "scallop", eyes: "open", mouth: "cat", hasLashes: true },
  sidebraid: { hair: sidebraid, skin: "brown", outfit: "shirt", eyes: "happy", mouth: "smile", hasLashes: true },
  ringlets: { hair: ringlets, skin: "light", outfit: "scallop", eyes: "open", mouth: "open", hasLashes: true },
  tousled: { hair: tousled, skin: "fair", outfit: "hoodie", eyes: "open", mouth: "smile", accessory: "headset" },
  spiky: { hair: spiky, skin: "light", outfit: "crew", eyes: "happy", mouth: "open" },
  sidepart: { hair: sidepart, skin: "fair", outfit: "shirt", eyes: "open", mouth: "smile", accessory: "glasses" },
  curlytop: { hair: curlytop, skin: "brown", outfit: "hoodie", eyes: "happy", mouth: "open" },
  quiff: { hair: quiff, skin: "tan", outfit: "turtleneck", eyes: "wink", mouth: "smirk" },
  bowl: { hair: bowl, skin: "fair", outfit: "crew", eyes: "open", mouth: "cat", mark: "freckles" },
  curtains: { hair: curtains, skin: "light", outfit: "turtleneck", eyes: "open", mouth: "smirk" },
  locs: { hair: locs, skin: "deep", outfit: "hoodie", eyes: "open", mouth: "open" },
  buzz: { hair: buzz, skin: "brown", outfit: "crew", eyes: "open", mouth: "smile", mark: "plaster" },
  beanie: { hair: beanie, skin: "fair", outfit: "hoodie", eyes: "calm", mouth: "smile" },
  cap: { hair: cap, skin: "tan", outfit: "crew", eyes: "wink", mouth: "open" },
  mohawk: { hair: mohawk, skin: "light", outfit: "turtleneck", eyes: "open", mouth: "smirk", accessory: "earrings" },
  topknot: { hair: topknot, skin: "tan", outfit: "shirt", eyes: "happy", mouth: "smile" },
  shaggy: { hair: shaggy, skin: "fair", outfit: "crew", eyes: "open", mouth: "cat" },
  afro: { hair: afro, skin: "deep", outfit: "turtleneck", eyes: "happy", mouth: "open" },
  beard: { hair: beard, skin: "light", outfit: "shirt", eyes: "open", mouth: "open", mark: "beard" },
};
