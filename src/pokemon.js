/**
 * Pokemon data layer.
 *
 * Live data comes from PokeAPI (https://pokeapi.co) — free, no key, CORS-open.
 * A small offline roster is bundled so the site still works with no network.
 * Every Pokemon is reduced to a 10-axis "vibe vector" that the matcher in
 * recommend.js compares against the car vibes.
 */
(function (PUC) {
  'use strict';

  var API = 'https://pokeapi.co/api/v2';

  PUC.AXES = ['perf', 'eff', 'rug', 'cute', 'lux', 'prac', 'tech', 'open', 'sneak', 'tough'];

  PUC.AXIS_LABEL = {
    perf: 'performance',
    eff: 'efficiency',
    rug: 'all-weather ruggedness',
    cute: 'compact charm',
    lux: 'refinement',
    prac: 'practicality',
    tech: 'tech & electrification',
    open: 'open-air driving',
    sneak: 'understated & sleek',
    tough: 'size & presence',
  };

  /**
   * Type -> vibe weights, with the reasoning that produced them. The `why`
   * string is shown to the user so the recommendation never feels arbitrary.
   */
  PUC.TYPE_VIBES = {
    normal: {
      v: { prac: 0.6, eff: 0.5, cute: 0.3, sneak: 0.35 },
      why: 'dependable and unfussy — a car you never have to think about',
    },
    fire: {
      v: { perf: 0.9, tough: 0.45, open: 0.3 },
      why: 'wants power, noise and heat',
    },
    water: {
      v: { sneak: 0.6, eff: 0.6, lux: 0.45, prac: 0.35 },
      why: 'wants something smooth, quiet and flowing',
    },
    electric: {
      v: { tech: 0.95, eff: 0.8, perf: 0.5 },
      why: 'literally an EV person',
    },
    grass: {
      v: { eff: 0.9, cute: 0.45, rug: 0.35 },
      why: 'low-emissions, low-impact, happiest outdoors',
    },
    ice: {
      v: { rug: 0.55, lux: 0.5, sneak: 0.5, eff: 0.35 },
      why: 'built for winter, cool and composed',
    },
    fighting: {
      v: { perf: 0.8, tough: 0.7, rug: 0.4 },
      why: 'raw muscle over finesse',
    },
    poison: {
      v: { sneak: 0.8, perf: 0.4, tech: 0.35 },
      why: 'blacked-out trim and a little menace',
    },
    ground: {
      v: { rug: 0.9, tough: 0.8, prac: 0.45 },
      why: 'dirt, gravel and towing',
    },
    flying: {
      v: { open: 0.9, perf: 0.6, sneak: 0.3 },
      why: 'roof off, wind in, low weight',
    },
    psychic: {
      v: { tech: 0.9, lux: 0.6, sneak: 0.4 },
      why: 'screens, sensors and driver assists',
    },
    bug: {
      v: { cute: 0.6, eff: 0.6, prac: 0.45 },
      why: 'small, efficient and a bit quirky',
    },
    rock: {
      v: { tough: 0.9, rug: 0.7, prac: 0.3 },
      why: 'heavy, solid, body-on-frame',
    },
    ghost: {
      v: { sneak: 0.9, tech: 0.4, lux: 0.35 },
      why: 'murdered-out and quiet as a rumour',
    },
    dragon: {
      v: { perf: 0.85, lux: 0.7, tough: 0.5 },
      why: 'flagship power with flagship polish',
    },
    dark: {
      v: { sneak: 0.85, perf: 0.5, tough: 0.4 },
      why: 'stealth aesthetic, no badges, no chrome',
    },
    steel: {
      v: { tough: 0.8, rug: 0.6, prac: 0.5, lux: 0.3 },
      why: 'engineered to survive being owned',
    },
    fairy: {
      v: { cute: 0.9, lux: 0.5, eff: 0.45, open: 0.3 },
      why: 'charming, pastel and small',
    },
  };

  /** Official Pokemon "color" -> a paint color you can actually order. */
  var COLOR_PAINT = {
    red: ['Soul Red Crystal', 'Rapid Red', 'Supersonic Red'],
    blue: ['Blue Flame', 'Wind Chill Pearl', 'Deep Ocean Blue'],
    yellow: ['Cyber Yellow', 'Lightning Yellow', 'Sunburst'],
    green: ['Zeus Silver Green', 'Eruption Green', 'Cactus Grey'],
    black: ['Jet Black Mica', 'Shadow Black', 'Midnight Black'],
    brown: ['Bronze Metallic', 'Terra Bronze', 'Canyon Brown'],
    purple: ['Ultra Violet', 'Amethyst Grey', 'Plum Crazy'],
    gray: ['Machine Grey', 'Cement', 'Ash Grey'],
    white: ['Rhodium White', 'Blizzard Pearl', 'Wind Chill Pearl'],
    pink: ['Rose Gold', 'Cherry Blossom', 'Dragonfruit'],
  };

  PUC.paintFor = function (color) {
    var list = COLOR_PAINT[color] || COLOR_PAINT.white;
    return list[0];
  };

  /** Bundled fallback roster: works with zero network. */
  var FALLBACK = {
    pikachu: { id: 25, types: ['electric'], stats: [35, 55, 40, 50, 50, 90], color: 'yellow', legendary: false, height: 4, weight: 60 },
    charizard: { id: 6, types: ['fire', 'flying'], stats: [78, 84, 78, 109, 85, 100], color: 'red', legendary: false, height: 17, weight: 905 },
    bulbasaur: { id: 1, types: ['grass', 'poison'], stats: [45, 49, 49, 65, 65, 45], color: 'green', legendary: false, height: 7, weight: 69 },
    squirtle: { id: 7, types: ['water'], stats: [44, 48, 65, 50, 64, 43], color: 'blue', legendary: false, height: 5, weight: 90 },
    blastoise: { id: 9, types: ['water'], stats: [79, 83, 100, 85, 105, 78], color: 'blue', legendary: false, height: 16, weight: 855 },
    venusaur: { id: 3, types: ['grass', 'poison'], stats: [80, 82, 83, 100, 100, 80], color: 'green', legendary: false, height: 20, weight: 1000 },
    eevee: { id: 133, types: ['normal'], stats: [55, 55, 50, 45, 65, 55], color: 'brown', legendary: false, height: 3, weight: 65 },
    snorlax: { id: 143, types: ['normal'], stats: [160, 110, 65, 65, 110, 30], color: 'black', legendary: false, height: 21, weight: 4600 },
    gengar: { id: 94, types: ['ghost', 'poison'], stats: [60, 65, 60, 130, 75, 110], color: 'purple', legendary: false, height: 15, weight: 405 },
    mewtwo: { id: 150, types: ['psychic'], stats: [106, 110, 90, 154, 90, 130], color: 'purple', legendary: true, height: 20, weight: 1220 },
    mew: { id: 151, types: ['psychic'], stats: [100, 100, 100, 100, 100, 100], color: 'pink', legendary: true, height: 4, weight: 40 },
    lucario: { id: 448, types: ['fighting', 'steel'], stats: [70, 110, 70, 115, 70, 90], color: 'blue', legendary: false, height: 12, weight: 540 },
    garchomp: { id: 445, types: ['dragon', 'ground'], stats: [108, 130, 95, 80, 85, 102], color: 'blue', legendary: false, height: 19, weight: 950 },
    gyarados: { id: 130, types: ['water', 'flying'], stats: [95, 125, 79, 60, 100, 81], color: 'blue', legendary: false, height: 65, weight: 2350 },
    dragonite: { id: 149, types: ['dragon', 'flying'], stats: [91, 134, 95, 100, 100, 80], color: 'brown', legendary: false, height: 22, weight: 2100 },
    jigglypuff: { id: 39, types: ['normal', 'fairy'], stats: [115, 45, 20, 45, 25, 20], color: 'pink', legendary: false, height: 5, weight: 55 },
    machamp: { id: 68, types: ['fighting'], stats: [90, 130, 80, 65, 85, 55], color: 'gray', legendary: false, height: 16, weight: 1300 },
    onix: { id: 95, types: ['rock', 'ground'], stats: [35, 45, 160, 30, 45, 70], color: 'gray', legendary: false, height: 88, weight: 2100 },
    lapras: { id: 131, types: ['water', 'ice'], stats: [130, 85, 80, 85, 95, 60], color: 'blue', legendary: false, height: 25, weight: 2200 },
    arcanine: { id: 59, types: ['fire'], stats: [90, 110, 80, 100, 80, 95], color: 'brown', legendary: false, height: 19, weight: 1550 },
    umbreon: { id: 197, types: ['dark'], stats: [95, 65, 110, 60, 130, 65], color: 'black', legendary: false, height: 10, weight: 270 },
    sylveon: { id: 700, types: ['fairy'], stats: [95, 65, 65, 110, 130, 60], color: 'pink', legendary: false, height: 10, weight: 235 },
    rayquaza: { id: 384, types: ['dragon', 'flying'], stats: [105, 150, 90, 150, 90, 95], color: 'green', legendary: true, height: 70, weight: 2065 },
    lugia: { id: 249, types: ['psychic', 'flying'], stats: [106, 90, 130, 90, 154, 110], color: 'white', legendary: true, height: 52, weight: 2160 },
    metagross: { id: 376, types: ['steel', 'psychic'], stats: [80, 135, 130, 95, 90, 70], color: 'blue', legendary: false, height: 16, weight: 5500 },
    tyranitar: { id: 248, types: ['rock', 'dark'], stats: [100, 134, 110, 95, 100, 61], color: 'green', legendary: false, height: 20, weight: 2020 },
    greninja: { id: 658, types: ['water', 'dark'], stats: [72, 95, 67, 103, 71, 122], color: 'blue', legendary: false, height: 15, weight: 400 },
    mimikyu: { id: 778, types: ['ghost', 'fairy'], stats: [55, 90, 80, 50, 105, 96], color: 'yellow', legendary: false, height: 2, weight: 7 },
    scizor: { id: 212, types: ['bug', 'steel'], stats: [70, 130, 100, 55, 80, 65], color: 'red', legendary: false, height: 18, weight: 1180 },
    'mr-mime': { id: 122, types: ['psychic', 'fairy'], stats: [40, 45, 65, 100, 120, 90], color: 'pink', legendary: false, height: 13, weight: 545 },
    magikarp: { id: 129, types: ['water'], stats: [20, 10, 55, 15, 20, 80], color: 'red', legendary: false, height: 9, weight: 100 },
    ditto: { id: 132, types: ['normal'], stats: [48, 48, 48, 48, 48, 48], color: 'purple', legendary: false, height: 3, weight: 40 },
    jolteon: { id: 135, types: ['electric'], stats: [65, 65, 60, 110, 95, 130], color: 'yellow', legendary: false, height: 8, weight: 245 },
    vaporeon: { id: 134, types: ['water'], stats: [130, 65, 60, 110, 95, 65], color: 'blue', legendary: false, height: 10, weight: 290 },
    flareon: { id: 136, types: ['fire'], stats: [65, 130, 60, 95, 110, 65], color: 'red', legendary: false, height: 9, weight: 250 },
    lickitung: { id: 108, types: ['normal'], stats: [90, 55, 75, 60, 75, 30], color: 'pink', legendary: false, height: 12, weight: 655 },
    zapdos: { id: 145, types: ['electric', 'flying'], stats: [90, 90, 85, 125, 90, 100], color: 'yellow', legendary: true, height: 16, weight: 526 },
    articuno: { id: 144, types: ['ice', 'flying'], stats: [90, 85, 100, 95, 125, 85], color: 'blue', legendary: true, height: 17, weight: 554 },
    moltres: { id: 146, types: ['fire', 'flying'], stats: [90, 100, 90, 125, 85, 90], color: 'yellow', legendary: true, height: 20, weight: 600 },
    sprigatito: { id: 906, types: ['grass'], stats: [40, 61, 54, 45, 45, 65], color: 'green', legendary: false, height: 4, weight: 41 },
    quaxly: { id: 912, types: ['water'], stats: [55, 65, 45, 50, 45, 50], color: 'blue', legendary: false, height: 5, weight: 61 },
    fuecoco: { id: 909, types: ['fire'], stats: [67, 45, 59, 63, 40, 36], color: 'red', legendary: false, height: 4, weight: 98 },
  };

  PUC.FALLBACK_NAMES = Object.keys(FALLBACK).sort();

  var nameIndex = null; // full list of ~1300 names, lazily fetched
  var cache = {};

  PUC.prettyName = function (name) {
    return String(name)
      .split('-')
      .map(function (part) {
        return part.charAt(0).toUpperCase() + part.slice(1);
      })
      .join(' ');
  };

  /**
   * Fetch (once) the full list of Pokemon names for autocomplete.
   * Falls back to the bundled roster if offline.
   * @returns {Promise<string[]>}
   */
  PUC.loadNameIndex = function () {
    if (nameIndex) return Promise.resolve(nameIndex);
    return fetch(API + '/pokemon?limit=1500')
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (json) {
        nameIndex = json.results.map(function (p) {
          return p.name;
        });
        return nameIndex;
      })
      .catch(function () {
        nameIndex = PUC.FALLBACK_NAMES.slice();
        return nameIndex;
      });
  };

  PUC.isOfflineIndex = function () {
    return nameIndex === null || nameIndex.length <= PUC.FALLBACK_NAMES.length + 1;
  };

  function fromFallback(name) {
    var f = FALLBACK[name];
    if (!f) return null;
    return {
      name: name,
      displayName: PUC.prettyName(name),
      id: f.id,
      types: f.types,
      stats: f.stats,
      color: f.color,
      legendary: f.legendary,
      height: f.height,
      weight: f.weight,
      sprite: spriteUrl(f.id),
      source: 'offline',
    };
  }

  function spriteUrl(id) {
    return (
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/' +
      id +
      '.png'
    );
  }

  /**
   * Load one Pokemon (types, base stats, species color, legendary flag).
   * @param {string} name lowercase PokeAPI slug
   * @returns {Promise<object>} rejects if the name is unknown offline too
   */
  PUC.loadPokemon = function (name) {
    name = String(name).trim().toLowerCase().replace(/\s+/g, '-');
    if (cache[name]) return Promise.resolve(cache[name]);

    return fetch(API + '/pokemon/' + encodeURIComponent(name))
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (p) {
        // Species gives us the official color + legendary/mythical status.
        return fetch(p.species.url)
          .then(function (r) {
            return r.ok ? r.json() : null;
          })
          .catch(function () {
            return null;
          })
          .then(function (species) {
            var byName = {};
            p.stats.forEach(function (s) {
              byName[s.stat.name] = s.base_stat;
            });
            var mon = {
              name: p.name,
              displayName: PUC.prettyName(p.name),
              id: p.id,
              types: p.types.map(function (t) {
                return t.type.name;
              }),
              stats: [
                byName.hp || 50,
                byName.attack || 50,
                byName.defense || 50,
                byName['special-attack'] || 50,
                byName['special-defense'] || 50,
                byName.speed || 50,
              ],
              color: (species && species.color && species.color.name) || 'white',
              legendary: !!(species && (species.is_legendary || species.is_mythical)),
              height: p.height,
              weight: p.weight,
              sprite:
                (p.sprites.other &&
                  p.sprites.other['official-artwork'] &&
                  p.sprites.other['official-artwork'].front_default) ||
                p.sprites.front_default ||
                spriteUrl(p.id),
              source: 'pokeapi',
            };
            cache[name] = mon;
            return mon;
          });
      })
      .catch(function (err) {
        var fb = fromFallback(name);
        if (fb) {
          cache[name] = fb;
          return fb;
        }
        throw err;
      });
  };

  function clamp01(n) {
    return Math.max(0, Math.min(1, n));
  }

  /**
   * Reduce a Pokemon to the 10-axis vibe vector, plus human-readable reasons.
   *
   * Three contributions:
   *   1. Types      — the dominant signal (personality).
   *   2. Base stats — speed/attack -> performance, defense/hp -> size, etc.
   *   3. Body       — a 4 kg Pokemon wants a small car; a 460 kg one does not.
   *
   * @returns {{vec:Object<string,number>, reasons:string[]}}
   */
  PUC.vibeOf = function (mon) {
    var vec = {};
    PUC.AXES.forEach(function (a) {
      vec[a] = 0;
    });
    var reasons = [];

    // 1. Types
    mon.types.forEach(function (t, i) {
      var entry = PUC.TYPE_VIBES[t];
      if (!entry) return;
      var weight = i === 0 ? 1.0 : 0.6; // primary type matters more
      Object.keys(entry.v).forEach(function (axis) {
        vec[axis] += entry.v[axis] * weight;
      });
      reasons.push(cap(t) + ' type — ' + entry.why);
    });

    // 2. Base stats (0..255 in practice; 150 is "very high")
    var hp = mon.stats[0] / 150,
      atk = mon.stats[1] / 150,
      def = mon.stats[2] / 150,
      spa = mon.stats[3] / 150,
      spd = mon.stats[4] / 150,
      spe = mon.stats[5] / 150;

    vec.perf += spe * 0.55 + atk * 0.35;
    vec.tough += atk * 0.2 + def * 0.35 + hp * 0.25;
    vec.rug += def * 0.3;
    vec.prac += hp * 0.45;
    vec.tech += spa * 0.4;
    vec.sneak += spd * 0.25;
    vec.eff += spd * 0.15;

    if (mon.stats[5] >= 110) {
      reasons.push('Base Speed ' + mon.stats[5] + ' — you want something genuinely quick');
    }
    if (mon.stats[0] >= 110) {
      reasons.push('Base HP ' + mon.stats[0] + ' — space and comfort over sharpness');
    }
    if (mon.stats[2] >= 110) {
      reasons.push('Base Defense ' + mon.stats[2] + ' — safety and solidity matter');
    }
    if (mon.stats[3] >= 115) {
      reasons.push('Base Sp. Atk ' + mon.stats[3] + ' — drawn to tech and electrification');
    }

    // 3. Physical size (weight is in hectograms, height in decimetres)
    var kg = mon.weight / 10;
    if (kg <= 15) {
      vec.cute += 0.45;
      vec.eff += 0.2;
      reasons.push('Only ' + kg.toFixed(1) + ' kg — small and light suits you');
    } else if (kg >= 200) {
      vec.tough += 0.35;
      vec.prac += 0.25;
      reasons.push(Math.round(kg) + ' kg — you like presence and mass');
    }

    // Legendaries pull toward the halo end of the lineup.
    if (mon.legendary) {
      vec.lux += 0.35;
      vec.perf += 0.2;
      reasons.push('Legendary — champagne taste, so the top of your budget it is');
    }

    PUC.AXES.forEach(function (a) {
      vec[a] = clamp01(vec[a]);
    });
    return { vec: vec, reasons: reasons };
  };

  function cap(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /** Official type colors, for the UI chips. */
  PUC.TYPE_COLOR = {
    normal: '#9099a1', fire: '#ff9d55', water: '#5090d6', electric: '#f4d23c',
    grass: '#63bc5a', ice: '#73cec0', fighting: '#ce4069', poison: '#aa6bc8',
    ground: '#d97845', flying: '#8fa9de', psychic: '#f97176', bug: '#90c12c',
    rock: '#c7b78b', ghost: '#5269ad', dragon: '#0b6dc3', dark: '#5a5465',
    steel: '#5a8ea1', fairy: '#ec8fe6',
  };
})((window.PUC = window.PUC || {}));
