# Poké-Ur-Car

A website for young, first-time new-car buyers. Enter your favorite Pokémon (up
to six), your ZIP code and a budget ceiling; get back *n* (default 3) 2026
model-year cars sold new in the USA, with a plain-English explanation of why
each one was picked.

## Run it

```bash
npm start          # http://localhost:5173
```

There is no build step and no dependencies. You can also just open
`index.html` directly in a browser — everything is plain scripts.

```bash
npm test           # exercises the matcher, ZIP mapping and car data (no network)
```

## How the matching works

Each Pokémon is reduced to a **ten-axis preference vector**:

| Axis | Meaning |
|---|---|
| `perf` | performance, power, noise |
| `eff` | fuel economy, cheap to run |
| `rug` | all-weather / off-pavement capability |
| `cute` | small, charming, easy to park |
| `lux` | refinement and material quality |
| `prac` | seats, cargo, hauling |
| `tech` | screens, driver assists, electrification |
| `open` | convertible / removable roof |
| `sneak` | understated, sleek, low-key |
| `tough` | size, mass, road presence |

Three signals feed it ([src/pokemon.js](src/pokemon.js)):

1. **Types** — the dominant signal. Ground → trucks, Electric → EVs, Fairy →
   small and charming, Ghost → blacked-out and quiet. The primary type is
   weighted 1.0 and the secondary 0.6.
2. **Base stats** — Speed and Attack push performance; Defense and HP push size
   and practicality; Special Attack pushes tech; Special Defense pushes
   understatement.
3. **Physical size** — a 6 kg Pokémon wants a small car; a 460 kg one does not.
   Legendaries pull toward the top of the budget.

A party's vectors are averaged, then rescaled so the strongest axis is 1.0 — so
one Pokémon and six Pokémon are on the same footing.

Scoring ([src/recommend.js](src/recommend.js)) is then:

```
score = (cosine_similarity × 0.7 + first_timer_forgiveness × 0.3)
        × regional_availability
        × budget_fit
```

- **Budget is a hard filter**, applied before anything else.
- **First-timer forgiveness** weighs insurance cost (45%), reliability (40%) and
  parkability (15%) — the three things that actually hurt a young buyer.
- **Budget fit** rewards using 60–95% of the ceiling and penalizes cars sitting
  at 95%+, because destination and tax will push those over.
- A **diversity penalty** during selection stops the list being three trims of
  the same idea. It decides *which* cars make the list; the list itself is then
  sorted by score.
- Match scores are **capped at 98** — a recommender shouldn't claim perfection.

## About "availability"

**No free public API exposes live dealer inventory.** Rather than fake a stock
feed, availability is *modeled* in [src/geo.js](src/geo.js) from documented
regional patterns, per state:

- **winter severity** → AWD/4WD advantage, RWD penalty, convertibles discounted
- **public fast-charging density** → EVs boosted or flagged
- **pickup market share** → trucks boosted in truck country
- **urban density** → big vehicles penalized where parking is hard
- **sustained heat** → flagged as a real-world EV range factor

The result is a 0.6–1.15 multiplier plus human-readable notes. The UI says
plainly that this is a model, not a stock check. Swap `PUC.availability()` for a
real inventory call and nothing else has to change.

## Data

- **Cars** — [src/cars.js](src/cars.js), 72 hand-curated 2026 model-year
  vehicles sold new in the USA. Prices are approximate starting MSRPs for base
  trims, excluding destination, tax and fees. Verify with a dealer.
- **Pokémon** — live from [PokéAPI](https://pokeapi.co) (free, no key, CORS
  open). A 42-Pokémon roster is bundled as an offline fallback, so the site
  degrades gracefully with no network.

## Shareable links

Results are reflected in the URL and restored on load:

```
?mon=pikachu,charizard&zip=55401&budget=42000&n=3
```

## Accessibility & visual design

The preference profile is one measure across ten categories, so it uses a
single series, a single hue and no legend. Colors come from a validated palette
(blue `#2a78d6` light / `#3987e5` dark), checked with the data-viz validator for
lightness band, chroma floor and ≥3:1 contrast against both surfaces. Dark mode
is a selected set of steps, not an inverted flip. Bar values are available on
hover/focus and via a table view toggle, and there's a `forced-colors` fallback.

## Caveats

Not financial advice. Payment estimates assume 10% down over 60 months at 7.5%
APR — a first-time buyer with thin credit will likely be quoted more. Pokémon is
a trademark of Nintendo / Creatures Inc. / GAME FREAK inc.; this is an
unaffiliated fan project.
