# boop-a-doop

The board game **boop.** in the browser: human vs human, human vs bot, or bot vs bot. The bot is a small neural net that learned only by playing itself.

**To play:** double-click `index.html`. No server, install or build step.

The rules, edge cases and sources are in [RULES.md](RULES.md).

## The bot

A plain multilayer perceptron: 180 on/off inputs (where the pieces are, what's in each pool), 128 ReLU, 32 ReLU, and one output that guesses who will win. About 27,000 weights, no hand-made features.

It learned by TD(λ) self-play, the idea behind TD-Gammon. It plays both sides, and each position is nudged towards what the net thought a move later and how the game actually ended. It trained for 35 minutes on 3 CPU cores, 870,220 games.

To choose a move it tries every legal turn and keeps the one it likes best. The stronger bots put an alpha-beta search on top.

| Bot | What it is |
| --- | --- |
| Newborn | the net after its first 1,000 games |
| Housecat | the finished net, no lookahead, slightly random |
| Alley cat | looks 2 turns ahead |
| Night hunter | looks up to 6 turns ahead, for up to 1.5 seconds |

### Results

From `node train/arena.js`. Games start from 4 random turns, and each opening is played from both sides. A draw (300 turns) counts as half.

| | against | score | games |
| --- | --- | --- | --- |
| net, 1 turn | random moves | 100% | 200 |
| net, 1 turn | itself after 1,000 games | 97% | 200 |
| net, 1 turn | hand-written evaluation, 1 turn | 98% | 200 |
| net, 1 turn | hand-written evaluation, 2 turns | 92% | 200 |
| net, 2 turns | net, 1 turn | 96% | 200 |
| net, 3 turns | net, 2 turns | 93% | 40 |

The hand-written opponents are simple, and the net hasn't been tested against strong human players.

## Development

Needs only Node (made with 22). There are no dependencies.

```
node --test                          # rules, gradients and search
node train/train.js --minutes 35     # writes train/runs/latest
node train/export.js                 # puts train/runs/latest into js/weights.js
node train/arena.js                  # measures it, about a minute
```

| Path | |
| --- | --- |
| `js/engine.js` | the rules, shared by page and trainer |
| `js/net.js` | the net: inference, and backprop by hand |
| `js/search.js` | alpha-beta search |
| `js/app.js` | the page |
| `js/weights.js` | trained nets (generated) |
| `train/log.jsonl` | progress of the training run that made them |

*Fan project. boop. was designed by Scott Brady and is published by Smirk & Dagger.*
