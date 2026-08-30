/**
 * The matcher.
 *
 * Pokemon party -> a 10-axis "desire vector" -> cosine-similarity against every
 * 2026 car under the budget ceiling -> adjusted for regional availability, how
 * forgiving the car is for a first-time buyer, and how well it uses the budget
 * -> greedily de-duplicated so you don't get three versions of the same car.
 */
(function (PUC) {
  'use strict';

  /** Rough national averages used for the out-the-door estimate. */
  var DESTINATION_FEE = 1400;
  var TAX_AND_FEES_RATE = 0.085;
  var APR = 0.075;
  var TERM_MONTHS = 60;
  var DOWN_PAYMENT_RATE = 0.1;

  function dot(a, b) {
    return PUC.AXES.reduce(function (sum, ax) {
      return sum + (a[ax] || 0) * (b[ax] || 0);
    }, 0);
  }

  function norm(v) {
    return Math.sqrt(dot(v, v));
  }

  /**
   * Average the party's vibe vectors, then rescale so the strongest axis is 1.
   * Rescaling keeps a 1-Pokemon party and a 6-Pokemon party on the same footing.
   *
   * @param {Array<{mon:object, vibe:{vec:object, reasons:string[]}}>} party
   */
  PUC.desireVector = function (party) {
    var vec = {};
    PUC.AXES.forEach(function (ax) {
      vec[ax] = 0;
    });
    if (!party.length) return vec;

    party.forEach(function (member) {
      PUC.AXES.forEach(function (ax) {
        vec[ax] += member.vibe.vec[ax] / party.length;
      });
    });

    var max = Math.max.apply(
      null,
      PUC.AXES.map(function (ax) {
        return vec[ax];
      })
    );
    if (max > 0) {
      PUC.AXES.forEach(function (ax) {
        vec[ax] = vec[ax] / max;
      });
    }
    return vec;
  };

  /** Which party member pushed hardest on this axis? */
  function championOf(party, axis) {
    var best = null;
    party.forEach(function (m) {
      if (!best || m.vibe.vec[axis] > best.vibe.vec[axis]) best = m;
    });
    return best && best.vibe.vec[axis] > 0.15 ? best.mon.displayName : null;
  }

  /** Monthly payment on an amortized loan. */
  function monthlyPayment(principal) {
    var r = APR / 12;
    return (principal * r) / (1 - Math.pow(1 + r, -TERM_MONTHS));
  }

  /** @returns {{outTheDoor:number, monthly:number, down:number}} */
  PUC.costEstimate = function (msrp) {
    var outTheDoor = Math.round((msrp + DESTINATION_FEE) * (1 + TAX_AND_FEES_RATE));
    var down = Math.round(outTheDoor * DOWN_PAYMENT_RATE);
    return {
      outTheDoor: outTheDoor,
      down: down,
      monthly: Math.round(monthlyPayment(outTheDoor - down)),
    };
  };

  /**
   * @param {object} opts
   * @param {Array} opts.party    [{mon, vibe}]
   * @param {number} opts.budget  hard MSRP ceiling in USD
   * @param {string} opts.zip
   * @param {number} opts.count   how many recommendations to return
   * @returns {{picks:Array, desire:object, region:object, considered:number,
   *            overBudget:number, topAxes:string[]}}
   */
  PUC.recommend = function (opts) {
    var party = opts.party;
    var budget = opts.budget;
    var count = opts.count || 3;
    var region = PUC.regionProfile(opts.zip);
    var desire = PUC.desireVector(party);
    var desireNorm = norm(desire) || 1;

    var topAxes = PUC.AXES.slice()
      .sort(function (a, b) {
        return desire[b] - desire[a];
      })
      .filter(function (ax) {
        return desire[ax] > 0.25;
      })
      .slice(0, 3);

    var affordable = [];
    var overBudget = 0;

    PUC.CARS.forEach(function (carItem) {
      if (carItem.msrp > budget) {
        overBudget++;
        return;
      }

      var sim = dot(desire, carItem.vibes) / (desireNorm * (norm(carItem.vibes) || 1));
      var avail = PUC.availability(carItem, region);

      // First-time-buyer forgiveness: insurance cost, reliability, parking.
      var ft = carItem.firstTimer;
      var forgiveness = ft.insurance * 0.45 + ft.reliability * 0.4 + ft.parkability * 0.15;

      // Budget usage: reward cars that use the budget well, warn near the top.
      var usage = carItem.msrp / budget;
      var budgetFit = 1.0;
      if (usage > 0.95) budgetFit = 0.94; // destination + tax will bust the ceiling
      else if (usage >= 0.6) budgetFit = 1.04; // good use of available money
      else if (usage < 0.35) budgetFit = 0.97; // leaving a lot on the table

      var score = (sim * 0.7 + forgiveness * 0.3) * avail.score * budgetFit;

      affordable.push({
        car: carItem,
        similarity: sim,
        forgiveness: forgiveness,
        availability: avail,
        budgetFit: budgetFit,
        usage: usage,
        rawScore: score,
      });
    });

    affordable.sort(function (a, b) {
      return b.rawScore - a.rawScore;
    });

    // Greedy pick with a diversity penalty so the list isn't three Mazdas.
    var picks = [];
    var seenMakes = {};
    var seenBodies = {};
    var pool = affordable.slice();

    while (picks.length < count && pool.length) {
      var bestIdx = 0;
      var bestAdj = -Infinity;
      for (var i = 0; i < pool.length; i++) {
        var c = pool[i];
        var penalty = 1;
        if (seenMakes[c.car.make]) penalty *= 0.82;
        if (seenBodies[c.car.body]) penalty *= 0.9;
        var adj = c.rawScore * penalty;
        if (adj > bestAdj) {
          bestAdj = adj;
          bestIdx = i;
        }
      }
      var chosen = pool.splice(bestIdx, 1)[0];
      seenMakes[chosen.car.make] = true;
      seenBodies[chosen.car.body] = true;
      // Never claim a perfect match — 98 is the ceiling.
      chosen.match = Math.min(98, Math.round(Math.max(0, chosen.rawScore) * 100));
      chosen.reasons = explain(chosen, party, desire);
      chosen.cost = PUC.costEstimate(chosen.car.msrp);
      picks.push(chosen);
    }

    // The diversity penalty decides *which* cars make the list; it must not
    // leave the list itself out of order (a #2 scoring below #3 reads as a bug).
    picks.sort(function (a, b) {
      return b.rawScore - a.rawScore;
    });

    return {
      picks: picks,
      desire: desire,
      region: region,
      topAxes: topAxes,
      considered: affordable.length,
      overBudget: overBudget,
    };
  };

  /**
   * Build the "why this car" bullets: the axes where the party's wants and the
   * car's character overlap most, attributed to the Pokemon that drove them.
   */
  function explain(entry, party, desire) {
    var carItem = entry.car;
    var contributions = PUC.AXES.map(function (ax) {
      return { axis: ax, value: (desire[ax] || 0) * (carItem.vibes[ax] || 0) };
    })
      .filter(function (c) {
        return c.value > 0.12;
      })
      .sort(function (a, b) {
        return b.value - a.value;
      })
      .slice(0, 3);

    var bullets = contributions.map(function (c) {
      var who = championOf(party, c.axis);
      var phrase = AXIS_PHRASE[c.axis](carItem);
      return who ? who + ' → ' + phrase : phrase;
    });

    if (!bullets.length) {
      bullets.push('Nothing in your party pulls strongly in any one direction, so this is the best all-rounder in budget.');
    }

    // First-time-buyer notes worth saying out loud.
    if (carItem.firstTimer.insurance <= 0.45) {
      bullets.push('⚠︎ Insurance warning: sporty + young driver is the most expensive combination there is. Get a quote before you commit.');
    }
    if (carItem.firstTimer.reliability >= 0.9) {
      bullets.push('Reliability is a strong point — cheap to keep running past 150k miles.');
    }
    if (entry.usage > 0.95) {
      bullets.push('⚠︎ At ' + Math.round(entry.usage * 100) + '% of your ceiling, destination and tax will push this past your limit.');
    }
    return bullets;
  }

  /** One sentence per axis, specialised to the car. */
  var AXIS_PHRASE = {
    perf: function (c) {
      return c.hp + ' hp' + (c.drive === 'RWD' ? ' sent to the rear wheels' : '') + ' is the fun you’re after';
    },
    eff: function (c) {
      return c.powertrain === 'ev'
        ? c.rangeMi + ' miles of range and no gas station, ever'
        : c.mpg + ' mpg keeps running costs low';
    },
    rug: function (c) {
      // Pickups and body-on-frame SUVs option 4WD, not AWD — say the right thing.
      var optional = c.body === 'truck' ? 'Optional 4WD' : 'Available AWD';
      return (c.drive === 'AWD' || c.drive === '4WD' ? 'Standard ' + c.drive : optional) +
        ' handles bad roads and bad weather';
    },
    cute: function (c) {
      return 'Small, charming and easy to park anywhere';
    },
    lux: function (c) {
      return 'The cabin feels more expensive than the sticker suggests';
    },
    prac: function (c) {
      return c.seats + ' seats and real cargo space for actual life';
    },
    tech: function (c) {
      return c.powertrain === 'ev'
        ? 'Fully electric, with the screens and software to match'
        : 'Big screens and a full suite of driver assists';
    },
    open: function (c) {
      return c.body === 'convertible'
        ? 'The roof folds away in seconds'
        : 'Open-air options: removable panels or a huge sunroof';
    },
    sneak: function (c) {
      return 'Clean, low-key styling that doesn’t shout';
    },
    tough: function (c) {
      return 'Genuine road presence — this thing has mass';
    },
  };
})((window.PUC = window.PUC || {}));
