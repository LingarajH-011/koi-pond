// Everything you are likely to tweak lives here.

// The five koi (image file name in src/assets/koi, relative size: 1 = base size, scales with the screen).
// One big, two normal, two small.
export const FISH = [
  { img: 'koi',   size: 1.0,  name: 'orange koi' },   // big
  { img: 'asagi', size: 1.3,  name: 'blue asagi' },   // normal
  { img: 'gold',  size: 1.3,  name: 'golden' },       // normal
  { img: 'black', size: 0.78, name: 'black & gold' },  // small
  { img: 'white', size: 0.78, name: 'white' },        // small
];

// Link pills. `fish` = index in FISH the pill floats next to, `offset` = px from the fish.
export const PILLS = [
  { label: 'ask me anything', fish: 0, offset: [14, -26], action: 'ask' },
  { label: 'time tracker',    fish: 1, offset: [14, -26] },
  { label: 'socials',         fish: 2, offset: [14, -26] },
  { label: 'make your own',   fish: 3, offset: [14, -26] },
  { label: 'where i’ve been', fish: 4, offset: [14, -26] },
  { label: 'photobooth',      fish: 0, offset: [-80, 26] },
];

// Headline on/off and link pills on/off.
export const UI = { showTitle: true, showPills: false };

export const SITE = { name: 'Lingaraj', subtitle: '' };   // subtitle is shown only if not empty

export const CFG = {
  worldHeight: 10,          // world units = screen height. Everything scales from this.
  maxPixelRatio: 1.75,
  fish: {
    sizeByWidth: 0.26,      // fish length <= 26% of world width ...
    sizeByHeight: 0.46,     // ... and <= 46% of world height (times FISH[].size)
    speed: [0.35, 0.55],    // idle cruising speed (world units / second)
    maxTurnRate: 1.8,       // rad/s absolute cap on changing heading
    minTurnRadius: 0.2,     // tightest turn as a fraction of body length (bigger = wider, lazier turns)
    spineSegments: 20,      // body is a chain of this many points that follows the head
    tailWave: 0.08,         // tail sway as a fraction of body length
    offscreenChance: 0.25,   // chance that a new roaming target is just outside the screen
    offscreenTime: [0.8, 1.6],   // max seconds a fish may stay with its head off-screen before it turns back
    offscreenDistance: [0.4, 0.9], // max distance (world units) its head may go past the edge before it turns back
    returnTurnRadius: 0.1,    // tighter turn (fraction of length) when swimming back on screen
    returnSpeedBoost: 2.3,     // and a little faster
    separation: 0.36,       // keep (L1+L2)*this apart from other fish
    waypointEvery: [9, 16], // seconds between new roaming targets
  },
  food: {
    pellets: 5, lifetime: 25,
    fishPerDrop: [1, 3],    // random count of fish that respond to each drop
    maxSpeed: 2.3,          // sprint speed toward food; eases down as it arrives
    eatDistance: 0.32,
  },
  plants: { count: 8, hoverRadius: 1.9, hoverPush: 2.6, glideFriction: 1.5, maxGlideSpeed: 6 },
  water: { maxRipples: 20, rain: [2, 4.5], hoverRippleEvery: 0.16 },
};
