// Ember Isle — tuning constants. One job: every number the game balances on.
export const CFG = {
  viewW: 1280,
  viewH: 720,
  worldW: 2400,
  worldH: 1800,
  dayLength: 75,          // seconds per full day (day + night)
  daylightEnd: 0.55,      // fraction of the day that is daylight
  winDay: 4,              // reaching dawn of day 4 wins the run
  playerSpeed: 185,
  playerRadius: 18,
  gatherRange: 150,       // mouse reach from the player
  swingTime: 0.34,
  axeDamage: 26,
  wolfHp: 52,
  wolfSpeed: 132,
  wolfDamage: 8,
  wolfAttackCd: 1.0,
  wolfFearRadius: 175,    // wolves will not step inside a lit campfire's glow
  campfireHeal: 1.2,      // hp per second near a lit campfire
  shelterHeal: 2.0,       // hp per second resting by your shelter at night
  hungerDrain: 100 / 165, // hunger points per second
  starveDps: 2.5,
  berryHunger: 26,
  berryHeal: 6,
  costs: {
    campfire: { wood: 5, stone: 3 },
    wall: { wood: 4 },
    shelter: { wood: 8, stone: 4 },
  },
  scorePerGather: 2,
  scorePerWolf: 25,
  scorePerDay: 100,
};

// What each node kind yields, and how tough it is to harvest.
export const NODES = {
  tree:  { hp: 3, yield: { wood: 2 },   label: 'Wood' },
  rock:  { hp: 4, yield: { stone: 2 },  label: 'Stone' },
  bush:  { hp: 2, yield: { berry: 3 },  label: 'Berries' },
  grass: { hp: 1, yield: { fibre: 2 },  label: 'Fibre' },
};

export const CRAFT_NAMES = { 1: 'campfire', 2: 'wall', 3: 'shelter' };
export const CRAFT_LABELS = {
  campfire: 'Campfire — light, warmth, wolves keep away',
  wall: 'Log Wall — blocks wolves',
  shelter: 'Shelter — rest here to heal at night',
};
