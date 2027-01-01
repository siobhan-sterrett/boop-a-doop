# boop. rules, as implemented

The code is `js/engine.js`; `test/rules.test.js` has a test for nearly every line below.

**Setup.** 6×6 bed. Each player has 8 kittens in their pool and 8 cats in reserve. Players alternate turns; the page always starts with Marmalade.

**On your turn**
1. Put one kitten or cat from your pool on any empty square.
2. It boops every adjacent piece (8 directions, either player's) one square directly away.
   - Kittens can't boop cats. Cats boop everything.
   - A piece with any other piece right behind it doesn't move.
   - A booped piece doesn't boop others. Booping isn't optional.
   - Pieces booped off the bed return to their owner's pool.
3. Check for a win, then graduate.

**Winning.** At the end of your turn: three of your cats in a row, or all eight of your cats on the bed.

**Graduating.** Three of your pieces in a row (any direction) leave the bed. Kittens are swapped for cats; cats in the line go back to the pool. With more than three in a row, or several lines, you choose one set of three.

**All eight out.** If all eight of your pieces are on the bed, lift one: a kitten graduates, a cat just returns to the pool.

## Clarifications (publisher-licensed FAQ on Dized)
- Only the active player can graduate or win. If one boop lines up three cats for both players, the active player wins.
- Pieces you line up for your opponent count only if they are still lined up at the end of *their* turn.
- Mixed lines of kittens and cats do graduate. Some third-party rules sites say otherwise.
- The all-eight-out removal is mandatory, but you may take back a cat to leave your kittens alone.

## Judgement calls
- If you have a line *and* all eight out, the line is resolved and that's it. The sources don't spell this out.
- There is no draw rule. The page only calls a game off when two bots reach 300 turns. Training games stop as draws at 200.

## Sources
The Dized pages for boop.: [graduating](https://rules.dized.com/game/3_U-I3tNQyW4X0aaWER7YA/IVrYQ2VrRpawzrWlKu9tQg/graduating-kittens-into-cats), [booping](https://rules.dized.com/game/3_U-I3tNQyW4X0aaWER7YA/KTmwyoP5Sve2IFMi60vYMg/booping), [winning](https://rules.dized.com/game/3_U-I3tNQyW4X0aaWER7YA/69R_tkgaS5KTq1IHHKhNtA/winning), [FAQ](https://rules.dized.com/game/3_U-I3tNQyW4X0aaWER7YA/faq). Also the [Board Game Arena summary](https://en.boardgamearena.com/gamepanel?game=boop).

These were read through search results, not directly, because the machine this was built on couldn't open those sites. No official errata document turned up.
