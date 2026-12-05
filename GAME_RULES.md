# Game rules and mode support

Rules version for Kanche: `kanche-1.0.0`. Regional rule variants exist for every traditional game; these are digital adaptations.

| Game | Status | Modes implemented and tested |
| --- | --- | --- |
| Kanche (marbles) | Playable | five-shot challenge (guest, unranked), vs computer bot (labeled), local two-player, Easy/Medium/Hard |
| Gilli Danda | In development | none |
| Pitthu / Lagori | In development | none |
| Lattu | In development | none |
| Stapu / Hopscotch | In development | none |
| Kabaddi | In development | none |

## Kanche (digital adaptation)

- Seven marbles rack in the middle of a dirt arena. A dashed ring marks the ring-out line (radius 0.46 / 0.56 / 0.66 of the arena for Easy / Medium / Hard).
- Pull back anywhere and release. The shooter flies opposite to the pull; longer pull = stronger shot. Keyboard: arrows aim, +/- power, Enter shoots.
- Scoring: each marble that leaves the ring = 10; any marble touched = 2; if at least one marble leaves and the shooter stops inside the inner circle = +5.
- Five shots per player. A cleared rack is replaced with a fresh seeded rack.
- Bot: evaluates candidate shots on the same engine, then adds difficulty-based error. Always labeled as a bot.
- Guest and offline scores are unranked and carry no reward eligibility.
