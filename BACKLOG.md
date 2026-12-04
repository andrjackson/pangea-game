# Pangea backlog

The owner reorders this list. Scheduled improvement runs take the **highest item marked
`[ready]`** that doesn't already have an open pull request.

Status tags:
- `[ready]`: clear enough to build without asking.
- `[needs decision]`: needs the owner's input first. Runs skip these, but may add a short
  proposal with options under the item, in a PR.
- `[in review: <PR link>]`: a PR is open.
- `[done]`: merged.

## Rules for automated runs

1. Bugs first: open GitHub issues (especially ones with a problem report from a game
   night) beat everything below. Reproduce the bug from the report's saved `game` state
   in an engine test before fixing it.
2. One item per run, on a branch named `auto/<short-name>`, opened as a PR against
   `main`. Never push to `main`, never merge.
3. Keep `npm run typecheck`, `npm test` and `npm run e2e` green. Add engine tests for
   rule changes and an `e2e/run.ts` scenario for new screens.
4. For anything visual, include a screenshot in the PR (`e2e/preview.ts` renders a
   mid-game board).
5. Don't change the game's rules, name or art direction unless the item says to. Card
   names and rule text stay Pangea's own (see the design spec).
6. Update this file in the same PR: mark the item `[in review: <PR link>]`.

## Up next

1. `[ready]` **Keyboard shortcuts.** R rolls, E ends the turn, 1–7 pick the build buttons
   (road, settlement, city, wall, knight, activate, promote), M moves a knight, + / −
   zoom the board, Esc cancels, and ? opens the rules reference. Ignore keys while
   typing in an input. List the shortcuts in the rules reference. Add an `e2e/run.ts`
   scenario.
2. `[in review: https://github.com/andrjackson/pangea-game/pull/2]` **Compact layout for short screens.** On a 1366×768 laptop the bottom panel
   (hand, improvements, actions) takes about a quarter of the height. Below ~820px tall,
   make it more compact (smaller card chips, improvements as one row per track with no
   ability text, build buttons without cost rows) so the board gets the space. Check it
   with `PREVIEW_PAGE=1 PREVIEW_W=1366 PREVIEW_H=768 npx tsx e2e/preview.ts out.png`.
3. `[ready]` **"While you were away" summary.** When a player reconnects or comes back
   to the tab after other players have taken turns, show a short dismissible summary of
   what happened since their last action (built, stole, raids, who's ahead), taken from
   the game log.
4. `[ready]` **Dice roll animation.** A brief tumble of the three dice in the top bar
   before the result settles (about half a second, skipped when the tab is hidden), in
   the existing flat style.
5. `[needs decision]` **Easier hosting.** A permanent link (named Cloudflare tunnel,
   needs a domain) or cloud hosting so the host PC can be off. Only if the changing
   tunnel link is a real annoyance.
6. `[needs decision]` **Civ perks.** Small asymmetric abilities per civilization. Only
   after a few real games, and balance-tested.

## Not doing

- Showing which players can afford a trade offer: it would reveal hidden hands.

## Done

- `[done]` Test bots: "+ Add test bot" in the lobby; bots play their turns, answer every
  decision and respond to trades; every bot move is checked against the rules; engine
  tests play bot-only games to a winner.
- `[done]` Rules reference ("Rules" in the top bar, "How to play" in the lobby): turn steps,
  costs, production, improvements, knights, raiders, sevens, trading, all 25 progress
  cards with search, and scoring.
- `[done]` Board zoom: + / − / Fit, mouse-wheel zoom toward the cursor, drag to pan,
  remembered per browser.
- `[done]` Sound effects (dice, building, upgrades, knights, raids, gains, losses) behind
  the Sound on/off toggle.
- `[done]` Discard helper: Suggest and Reset buttons on the discard and give-cards pickers.
- `[done]` Knight readiness: "n of m ready" on Move knight, "n next to it" on Chase
  robber, and the reason in the banner when none can act.
- `[done]` Civ art for hills, mountains and desert, so every terrain has a version
  per civ.
- `[done]` Rejoin from another device: one-time "Rejoin link" / "Switch device" links
  that move a seat to a new browser and sign out the old one.
- `[done]` Raid announcement banner for everyone (strength vs. defense and the outcome).
- `[done]` Private notices when someone takes your cards, plus a highlight on the
  robber's new tile.
- `[done]` What just happened: floating "+N card" labels on production, glow on newly
  placed pieces, Chronicle grouped by turn.
- `[done]` Better trading: everyone's accept/decline status, Counter button,
  "Again" button for the last offer, clear "ready to confirm" state.
- `[done]` End-of-game screen with VP breakdown, stats and "Play again with the same table".
- `[done]` Random raider themes (Vikings, pirates, conquistadors, Hunnic horde, Sea
  Peoples), never Vikings when a Norse player is at the table.
- `[done]` Hover details on tiles, pieces and harbors.
- `[done]` Lobby options: victory target 10–15, and the balanced number layout.
- `[done]` Territory art: tiles take on the civ style of whoever spreads onto them;
  shared tiles are split between civs.
- `[done]` "Report a problem" button that saves the game state and a note on the host.
- `[done]` Turn alerts (tab title and chime) and the browser test suite.
