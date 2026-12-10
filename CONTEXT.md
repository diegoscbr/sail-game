# Team Racing — Domain Ontology (DRAFT v0)

The shared vocabulary for the game. Code, scenarios, judgments and laws use these
words and nothing else. **Draft:** the Tactics context is the one only the expert
can define. Every ❓ is an open question for them.

## Bounded contexts

| Context | Owns | Source of truth | Code today |
|---|---|---|---|
| **Rules** | who must keep clear, room, penalties | RRS Part 2 + Appendix D, Call Book | `js/laws.js` (R-*) |
| **Sailing physics** | how boats and wind move | polars, GPS tracks, expert feel numbers | not built |
| **Scoring** | race and team result | RRS Appendix D scoring | `js/laws.js` (S-score) |
| **Tactics** | control, plays, intent | **the expert** | not built: being captured |
| **Knowledge capture** | how expert judgment becomes laws | this project | `js/app.js`, `js/store.js`, `js/scenarios.js` |

Each context talks to the others only through the terms marked *(shared)*.

---

## Rules context

- **Boat** *(shared)*: one hull with crew, belonging to a Team. Identity: `A1`, `B2`…
- **Heading** *(shared)*: compass degrees from the true wind (0 = head to wind).
- **Tack** *(shared)*: port | starboard, from which side the wind comes over. Undefined exactly head to wind.
- **Clear astern / clear ahead**: hull entirely behind the line abeam from the other boat's aftermost point.
- **Overlap**: neither boat is clear astern. Applies on the same tack, or when both are more than 90° from the wind.
- **Windward / leeward boat**: of two boats overlapped on the same tack.
- **Mark** *(shared)*: an object to be left on a required side.
- **Zone**: the area within 2 hull lengths of a mark (Appendix D).
- **Right of way / keep clear**: a relationship between two Boats at an instant.
- **Mark-room**: an entitlement that arises when boats enter the Zone.
- **Incident**: a moment where a keep-clear or room obligation may be broken.
- **Penalty**: a one-turn penalty in team racing; taken or imposed.
- **Umpire call**: the ruling on an Incident.

## Sailing physics context

- **True wind**: direction and speed; varies in space (puffs) and time (shifts).
- **Polar**: target boat speed as a function of true-wind angle and wind speed.
- **Speed** *(shared)*: actual speed. Can fall below the polar when the boat luffs, slows or sits in wind shadow.
- **Wind shadow (dirty air)**: the area downwind of a boat where wind is reduced.
- **Manoeuvre**: tack, gybe, luff, bear away, slow, accelerate. Each has a cost in time and distance.
- **Layline** *(shared)*: the course on which a boat can just fetch a mark close-hauled.

## Scoring context

- **Team** *(shared)*: 2, 3 or 4 Boats.
- **Place** *(shared)*: finishing position, worth that many points.
- **Combination**: a team's set of places, e.g. 1-3 in 2v2, or 1-2-6 in 3v3.
- **Winning combination**: lower total wins; a tie goes to the team without first place.
- **Running combination**: the combination if the race ended at the current order. ❓ Is this the thing team racers actually track on the water?

## Tactics context: the expert defines this

- **Control** ✅ (decided Q1): a relationship between **one boat and one opponent**, graded as *none / influencing / controlling / pinned*. **Pinned** is concrete and computable. The other three are gray areas, defined by expert sweeps. Team position is derived from the pairs plus the gaps between boats, never stored as its own fact.
- **Play** ❓ A named, repeatable pattern with a goal: Mark trap, Pass-back, Dial-up, … What is the full list? What are each play's preconditions, its actions, what counts as success, and its counter?
- **Mark trap** ❓ Preconditions (position, speed, distance to the layline/Zone), what the trapping boat does, what ends it.
- **Pass-back** ❓ …
- **Dial-up** ❓ …
- **Stable combination** (from S01): in 2v2 only 1-2 is stable. Last place loses, so 1-3 is fragile.
- **Gap theory** (from S01): the boat in the middle slows the boat behind it when it is closer to that boat than to the boat ahead. Candidate law: `gap(middle→behind) < gap(ahead→middle)` ⇒ middle controls behind. ❓ Measured in what: distance, time, or boat lengths along the course?
- **Pin** ✅ (decided Q2): the *pinned* level of Control. B is pinned by A when every escape (tack, gybe, luff, bear away, speed up, slow) is blocked by a rule obligation, by geometry, or by leaving B worse off. B *can* escape, but not easily: the usual way out is a **speed pass-back** with a teammate, given plenty of room on the beat. Mainly an **upwind** play.
  - Best pinning position (moderate 8–10 kn): A to windward of B by about **one boat width**, with **A's skipper level with B's shrouds** (the forward shoulder of B's crew). ❓ Q3 turns this into numbers.
  - Wind strength changes pins. Deferred: model moderate only for now.
- **Hard luff** (from S01) ❓ define: how hard, and what it buys the teammate.
- **Help / sailing to help** (from S01): a boat sails toward a teammate so the pair can act on an opponent together. ❓ Is this the same idea as "going to help" in a pass-back?
- **Threat**: what an opponent can do next that would change the running combination.
- **Intent** ❓ Does each Boat have one current goal (attack, cover, release, pass, protect)?

## Knowledge capture context

- **Scenario**: a frozen Position (Boats, Mark, wind) plus a focus question. Ids: `S..` built-in, `T..` sweep, `U..` expert-authored.
- **Judgment**: the expert's answer about a Scenario: control, actions, predicted order, confidence, notes.
- **Sweep**: a Scenario with one varied parameter; its result is a **Threshold** (where the answer flips).
- **Law**: a short rule or parameter in one context, with an id (`R-overlap`, `S-score`…). Every Law has at least one **Check**.
- **Check**: an automated test that must keep passing (`tests/*.test.mjs`). Each Call Book case and each confirmed Judgment becomes one.
- **Disagreement**: the expert says a computed Law output is wrong in a given Position. Status: open → closed by a new Check or a changed Law.

### How the contexts relate

```
Scenario ──judged by──▶ Judgment ──distilled into──▶ Law ──verified by──▶ Check
    │                                                  ▲
    └──law output shown──▶ Disagreement ──closes via───┘
Law ∈ {Rules, Physics, Scoring, Tactics}
Tactics Laws are written ONLY in terms of shared terms from the other contexts.
```

## Open questions for the expert (first session)

1. Is Control pairwise or team-level? Binary or graded?
2. The complete list of Plays you'd name on the water, with a one-line goal for each.
3. What a team racer watches second by second: running combination, overlaps, laylines, or something else?
4. Which Rules terms (above) do you use differently from the rulebook wording?
