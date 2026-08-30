/**
 * ZIP code -> state -> regional buying profile.
 *
 * There is no free public API for live new-car dealer inventory, so
 * "availability" here is *modeled*, not looked up: it reflects documented
 * regional sales patterns (AWD take-rates in the snow belt, public DC-fast-
 * charger density, pickup market share, CARB-state EV distribution). The UI
 * states this plainly. Swap `regionProfile()` for a real inventory feed and
 * the rest of the app keeps working.
 */
(function (PUC) {
  'use strict';

  /** ZIP3 range -> USPS state code. Ranges are inclusive. */
  var ZIP3_RANGES = [
    [6, 9, 'PR'], [10, 27, 'MA'], [28, 29, 'RI'], [30, 38, 'NH'],
    [39, 49, 'ME'], [50, 59, 'VT'], [60, 69, 'CT'], [70, 89, 'NJ'],
    [100, 149, 'NY'], [150, 196, 'PA'], [197, 199, 'DE'], [200, 205, 'DC'],
    [206, 219, 'MD'], [220, 246, 'VA'], [247, 268, 'WV'], [270, 289, 'NC'],
    [290, 299, 'SC'], [300, 319, 'GA'], [320, 349, 'FL'], [350, 369, 'AL'],
    [370, 385, 'TN'], [386, 397, 'MS'], [398, 399, 'GA'], [400, 427, 'KY'],
    [430, 459, 'OH'], [460, 479, 'IN'], [480, 499, 'MI'], [500, 528, 'IA'],
    [530, 549, 'WI'], [550, 567, 'MN'], [570, 577, 'SD'], [580, 588, 'ND'],
    [590, 599, 'MT'], [600, 629, 'IL'], [630, 658, 'MO'], [660, 679, 'KS'],
    [680, 693, 'NE'], [700, 714, 'LA'], [716, 729, 'AR'], [730, 749, 'OK'],
    [750, 799, 'TX'], [800, 816, 'CO'], [820, 831, 'WY'], [832, 838, 'ID'],
    [840, 847, 'UT'], [850, 865, 'AZ'], [870, 884, 'NM'], [889, 898, 'NV'],
    [900, 961, 'CA'], [967, 968, 'HI'], [970, 979, 'OR'], [980, 994, 'WA'],
    [995, 999, 'AK'],
  ];

  var STATE_NAME = {
    AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California',
    CO: 'Colorado', CT: 'Connecticut', DC: 'Washington, D.C.', DE: 'Delaware',
    FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
    IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
    ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan',
    MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
    NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
    NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota',
    OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', PR: 'Puerto Rico',
    RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee',
    TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
    WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  };

  /**
   * Per-state profile.
   *   snow   0..1  how much real winter weather argues for AWD/ground clearance
   *   ev     0..1  public fast-charging density + EV market share + dealer stock
   *   truck  0..1  pickup market share / how normal a truck is here
   *   urban  0..1  how much of the population parks in tight city spaces
   *   heat   0..1  sustained high heat (matters for battery + A/C, black paint)
   */
  var STATES = {
    AK: { snow: 1.0, ev: 0.2, truck: 0.95, urban: 0.2, heat: 0.0 },
    AL: { snow: 0.05, ev: 0.35, truck: 0.85, urban: 0.3, heat: 0.85 },
    AR: { snow: 0.2, ev: 0.3, truck: 0.9, urban: 0.25, heat: 0.8 },
    AZ: { snow: 0.15, ev: 0.7, truck: 0.6, urban: 0.55, heat: 1.0 },
    CA: { snow: 0.15, ev: 1.0, truck: 0.4, urban: 0.8, heat: 0.7 },
    CO: { snow: 0.85, ev: 0.8, truck: 0.65, urban: 0.5, heat: 0.4 },
    CT: { snow: 0.7, ev: 0.7, truck: 0.35, urban: 0.6, heat: 0.35 },
    DC: { snow: 0.4, ev: 0.85, truck: 0.15, urban: 1.0, heat: 0.6 },
    DE: { snow: 0.4, ev: 0.6, truck: 0.4, urban: 0.5, heat: 0.55 },
    FL: { snow: 0.0, ev: 0.75, truck: 0.6, urban: 0.7, heat: 0.95 },
    GA: { snow: 0.1, ev: 0.6, truck: 0.65, urban: 0.5, heat: 0.85 },
    HI: { snow: 0.0, ev: 0.6, truck: 0.5, urban: 0.6, heat: 0.8 },
    IA: { snow: 0.8, ev: 0.3, truck: 0.75, urban: 0.25, heat: 0.5 },
    ID: { snow: 0.8, ev: 0.45, truck: 0.85, urban: 0.3, heat: 0.5 },
    IL: { snow: 0.7, ev: 0.65, truck: 0.5, urban: 0.7, heat: 0.5 },
    IN: { snow: 0.6, ev: 0.4, truck: 0.65, urban: 0.4, heat: 0.5 },
    KS: { snow: 0.5, ev: 0.3, truck: 0.8, urban: 0.3, heat: 0.65 },
    KY: { snow: 0.4, ev: 0.35, truck: 0.75, urban: 0.3, heat: 0.65 },
    LA: { snow: 0.0, ev: 0.3, truck: 0.85, urban: 0.4, heat: 0.95 },
    MA: { snow: 0.8, ev: 0.8, truck: 0.3, urban: 0.75, heat: 0.35 },
    MD: { snow: 0.45, ev: 0.8, truck: 0.35, urban: 0.7, heat: 0.6 },
    ME: { snow: 0.95, ev: 0.45, truck: 0.65, urban: 0.2, heat: 0.2 },
    MI: { snow: 0.9, ev: 0.5, truck: 0.6, urban: 0.45, heat: 0.4 },
    MN: { snow: 1.0, ev: 0.55, truck: 0.6, urban: 0.45, heat: 0.4 },
    MO: { snow: 0.45, ev: 0.4, truck: 0.75, urban: 0.4, heat: 0.7 },
    MS: { snow: 0.05, ev: 0.2, truck: 0.9, urban: 0.2, heat: 0.9 },
    MT: { snow: 0.95, ev: 0.3, truck: 0.95, urban: 0.15, heat: 0.35 },
    NC: { snow: 0.2, ev: 0.6, truck: 0.6, urban: 0.45, heat: 0.75 },
    ND: { snow: 1.0, ev: 0.25, truck: 0.9, urban: 0.2, heat: 0.35 },
    NE: { snow: 0.75, ev: 0.35, truck: 0.8, urban: 0.3, heat: 0.55 },
    NH: { snow: 0.9, ev: 0.5, truck: 0.6, urban: 0.25, heat: 0.25 },
    NJ: { snow: 0.55, ev: 0.85, truck: 0.3, urban: 0.85, heat: 0.5 },
    NM: { snow: 0.35, ev: 0.4, truck: 0.85, urban: 0.3, heat: 0.8 },
    NV: { snow: 0.3, ev: 0.8, truck: 0.65, urban: 0.6, heat: 0.9 },
    NY: { snow: 0.8, ev: 0.8, truck: 0.35, urban: 0.8, heat: 0.4 },
    OH: { snow: 0.65, ev: 0.45, truck: 0.6, urban: 0.45, heat: 0.5 },
    OK: { snow: 0.3, ev: 0.35, truck: 0.9, urban: 0.3, heat: 0.8 },
    OR: { snow: 0.4, ev: 0.85, truck: 0.5, urban: 0.55, heat: 0.4 },
    PA: { snow: 0.7, ev: 0.55, truck: 0.5, urban: 0.55, heat: 0.45 },
    PR: { snow: 0.0, ev: 0.3, truck: 0.5, urban: 0.7, heat: 0.9 },
    RI: { snow: 0.7, ev: 0.65, truck: 0.3, urban: 0.7, heat: 0.35 },
    SC: { snow: 0.1, ev: 0.5, truck: 0.7, urban: 0.4, heat: 0.85 },
    SD: { snow: 0.95, ev: 0.25, truck: 0.9, urban: 0.2, heat: 0.4 },
    TN: { snow: 0.25, ev: 0.5, truck: 0.75, urban: 0.4, heat: 0.75 },
    TX: { snow: 0.1, ev: 0.6, truck: 0.95, urban: 0.6, heat: 0.95 },
    UT: { snow: 0.8, ev: 0.65, truck: 0.75, urban: 0.5, heat: 0.6 },
    VA: { snow: 0.35, ev: 0.7, truck: 0.5, urban: 0.55, heat: 0.65 },
    VT: { snow: 1.0, ev: 0.6, truck: 0.55, urban: 0.15, heat: 0.2 },
    WA: { snow: 0.45, ev: 0.95, truck: 0.5, urban: 0.6, heat: 0.35 },
    WI: { snow: 0.9, ev: 0.4, truck: 0.6, urban: 0.4, heat: 0.4 },
    WV: { snow: 0.6, ev: 0.25, truck: 0.85, urban: 0.15, heat: 0.5 },
    WY: { snow: 0.95, ev: 0.3, truck: 0.95, urban: 0.1, heat: 0.35 },
  };

  var DEFAULT_PROFILE = { snow: 0.4, ev: 0.55, truck: 0.6, urban: 0.5, heat: 0.55 };

  /** @returns {string|null} USPS state code for a 5-digit ZIP, or null. */
  PUC.zipToState = function (zip) {
    if (!/^\d{5}$/.test(String(zip || '').trim())) return null;
    var zip3 = parseInt(String(zip).slice(0, 3), 10);
    for (var i = 0; i < ZIP3_RANGES.length; i++) {
      if (zip3 >= ZIP3_RANGES[i][0] && zip3 <= ZIP3_RANGES[i][1]) {
        return ZIP3_RANGES[i][2];
      }
    }
    return null;
  };

  /**
   * @param {string} zip
   * @returns {{state:string|null, stateName:string, known:boolean,
   *            snow:number, ev:number, truck:number, urban:number, heat:number}}
   */
  PUC.regionProfile = function (zip) {
    var state = PUC.zipToState(zip);
    var base = (state && STATES[state]) || DEFAULT_PROFILE;
    return Object.assign({}, base, {
      state: state,
      stateName: (state && STATE_NAME[state]) || 'the U.S.',
      known: !!(state && STATES[state]),
    });
  };

  /**
   * How plausible is it that a local dealer has this car on the lot, and how
   * well does it suit the local climate?
   *
   * @returns {{score:number, notes:string[]}} score is a 0.6..1.15 multiplier.
   */
  PUC.availability = function (carItem, region) {
    var score = 1.0;
    var notes = [];

    // --- Powertrain vs. local infrastructure ---
    if (carItem.powertrain === 'ev') {
      var evAdj = (region.ev - 0.55) * 0.45; // +/- ~0.2
      score += evAdj;
      if (region.ev >= 0.8) {
        notes.push('Dense fast-charging network in ' + region.stateName + ' — easy EV ownership.');
      } else if (region.ev <= 0.35) {
        notes.push(
          'Sparse public fast charging in ' +
            region.stateName +
            '. Workable only if you can charge at home.'
        );
      }
      if (region.heat >= 0.9) {
        notes.push('Extreme summer heat trims real-world range and battery life.');
      }
      if (region.snow >= 0.85) {
        notes.push('Expect 20-30% less range on the coldest winter days.');
      }
    }
    if (carItem.powertrain === 'hybrid' && region.urban >= 0.6) {
      score += 0.05;
      notes.push('Stop-and-go traffic here is exactly where a hybrid saves the most.');
    }

    // --- Weather vs. drivetrain ---
    if (region.snow >= 0.7) {
      if (carItem.drive === 'AWD' || carItem.drive === '4WD') {
        score += 0.1;
        notes.push('Standard all-wheel drive is a real advantage in ' + region.stateName + ' winters.');
      } else if (carItem.awdAvailable) {
        notes.push(
          'Add the optional ' +
            (carItem.body === 'truck' ? '4WD' : 'AWD') +
            ' — worth it at this latitude.'
        );
      } else if (carItem.drive === 'RWD') {
        score -= 0.22;
        notes.push('Rear-wheel drive with no AWD option; needs dedicated snow tires here.');
      } else {
        score -= 0.06;
        notes.push('Front-drive only. Fine with winter tires, but AWD isn’t offered.');
      }
      if (carItem.body === 'convertible') {
        score -= 0.12;
        notes.push('A convertible in ' + region.stateName + ' is a 5-month-a-year car.');
      }
    }
    if (region.snow <= 0.15 && carItem.body === 'convertible') {
      score += 0.1;
      notes.push('Year-round top-down weather in ' + region.stateName + '.');
    }
    if (region.snow <= 0.15 && (carItem.drive === 'AWD' || carItem.drive === '4WD')) {
      notes.push('AWD is standard here but you’ll rarely need it — costs a little fuel economy.');
    }

    // --- Local market for the body style ---
    if (carItem.body === 'truck') {
      score += (region.truck - 0.6) * 0.3;
      if (region.truck >= 0.85) {
        notes.push('Truck country — huge local inventory and strong trade-in values.');
      } else if (region.urban >= 0.8) {
        score -= 0.1;
        notes.push('Street parking a full-size pickup in a dense metro is genuinely hard.');
      }
    }
    if (region.urban >= 0.8 && carItem.firstTimer.parkability <= 0.4) {
      score -= 0.08;
      notes.push('Tight city parking; this one is a handful in a garage.');
    }
    if (region.urban >= 0.8 && carItem.firstTimer.parkability >= 0.85) {
      score += 0.06;
      notes.push('Small enough to park anywhere in a dense city.');
    }

    // Brand distribution edge cases worth flagging honestly.
    if (carItem.make === 'Tesla' && region.ev <= 0.35) {
      notes.push('Nearest Tesla service center may be a long drive.');
    }
    if (carItem.make === 'Genesis' && region.urban <= 0.25) {
      score -= 0.08;
      notes.push('Genesis has few rural dealers — service could mean a road trip.');
    }
    if (carItem.make === 'Subaru' && region.snow >= 0.7) {
      score += 0.05;
      notes.push('Subaru’s strongest region; dealers stock these deep.');
    }

    return { score: Math.max(0.6, Math.min(1.15, score)), notes: notes };
  };
})((window.PUC = window.PUC || {}));
