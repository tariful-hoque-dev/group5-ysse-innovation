/** Every number the engine uses lives here, so it can be tuned and explained in one place. */
export const CONFIG = {
  /** A phone this many metres from its registered home, on top of the error of both places, has left home. */
  homeM: 300,
  duplicate: {
    /** Weights add up to 1. */
    weight: { distance: 0.4, time: 0.15, danger: 0.15, text: 0.15, people: 0.15 },
    linkAt: 0.67,
    reviewAt: 0.6,
    /** A vague report is shown for review only when one case fits clearly better than the rest. */
    clearLead: 0.05,
    /** Only incidents this close and this recent are compared. */
    maxDistanceM: 2500,
    maxHours: 8,
    /** Below this distance two reports count as the same spot. */
    sameSpotM: 120,
    zeroAtM: 500,
    /** Two vague locations can never link by themselves; a person must look. */
    vagueRadiusM: 700,
    /** Wider than any union: only the district is known. Then only the same phone or the same ID can tell that two reports are one case. */
    wideM: 9000,
  },
  reliability: {
    start: 45,
    registeredId: 22,
    idPhoneMismatch: -25,
    unknownId: -8,
    secondSource: 16,
    thirdSource: 8,
    gps: 8,
    waterFits: 10,
    waterDoesNotFit: -12,
    locationMismatch: -15,
    copiedText: -18,
    contradiction: -12,
    noDetails: -10,
    socialPost: -8,
    trustedChannel: 14,
    /** A photo helps, but an old photo can be sent again, so it counts little. */
    photo: 6,
    disputed: -15,
    confirmedByCall: 40,
    /** Below this value, call before sending a boat. */
    verifyBelow: 45,
  },
  priority: {
    severity: {
      drowning: 10,
      building: 9,
      medical: 8.5,
      trapped: 6.5,
      food: 2.5,
      other: 3,
    } as Record<string, number>,
    /** Extra severity by water level: 0 dry, 1 ankle, 2 knee, 3 waist, 4 chest, 5 roof. */
    water: [-1, 0, 0.5, 1.5, 3, 3.5],
    child: 0.6,
    elderly: 0.5,
    sick: 1.2,
    /** Waiting adds this much of the score per hour, up to the cap. */
    waitPerHour: 0.18,
    waitCap: 1.1,
    /** Added to travel minutes so a very close team does not distort the score. */
    fixedMinutes: 20,
    unknownTravelMinutes: 60,
    /** Turns the raw value into 0-100 for reading; the order does not change. */
    scale: 1.6,
    defaultPeople: 4,
    /** A large number in an unchecked report counts only up to here until somebody confirms it. */
    uncheckedPeople: 20,
  },
  /** Names for the priority number, for people who have to read it fast. Danger to life is never called less than high. */
  band: { critical: 60, high: 40, medium: 20 },
  /** What one person needs. Water follows the Sphere handbook (at least 2.5 to 3 litres to drink a day); the rest is our own choice. */
  supply: { waterLitres: 3, foodPacks: 2, orsPerSick: 6, orsPerChild: 2, jacketFromWater: 3 },
  team: {
    /** Speeds are km/h in flood conditions: our assumption, not a measured value. */
    boatSpeed: 9,
    footSpeed: 3,
    road: { truck: [32, 28, 24, 20, 15], ambulance: [40, 34, 28, 22, 14] } as Record<string, number[]>,
    /** Boats rarely move in a straight line. */
    boatDetour: 1.35,
    /** Deepest water each kind can work in, and the shallowest for boats. */
    maxWater: { truck: 3, ambulance: 2, foot: 2, boat: 5 } as Record<string, number>,
    boatMinWater: 2,
    /** A road vehicle must reach a road this close to the people. */
    roadReachM: 900,
    boardingMinutes: 12,
    /** Straight metres. A team further away is not offered: Feni itself is about 62 km long. */
    maxReachM: 75000,
    /** Where we have no road map: longer than a straight line by this much, at the speed of a small road. */
    guessDetour: 1.4,
  },
  allocation: {
    /** A boat with no first aid box still brings a sick person to safety. This value means: wait about 8 minutes longer for a team that has one, not more. */
    noMedkit: 0.7,
    /** Ask before moving a team that is already on its way. */
    moveOnlyIfBetterBy: 1.6,
    askLocationAboveM: 800,
  },
  silence: {
    /** Points per household, by what we know about it. */
    delivered: 0.15,
    undelivered: 0.7,
    unknown: 0.35,
    minHouseholds: 3,
    checkAt: 0.45,
    urgentAt: 0.6,
    stepMinutes: [20, 20, 30],
  },
  /** Points for the area picture. Our own choice, to be tuned with rescue teams. */
  area: { severe: 4, severeMax: 40, people: 1, peopleMax: 15, weak: 2, weakMax: 15, unchecked: 5, river: 10, quietUrgent: 15, quietCheck: 8, longWait: 5, high: 50, medium: 20 },
  queue: { batch: 100, maxAttempts: 3, retrySeconds: [10, 60, 300] },
  forwarderQuietMinutes: 15,
  staleWaterHours: 12,
} as const
