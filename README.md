# Wizard score tracker

Keeps score for the trick-taking card game Wizard, from the bids to the final ranking.

**[Open the live demo](https://vincentfreund.github.io/wizard-tracker/)**

![Standings with sample games](docs/screenshot.png)

## What it does

- **Bids and tricks:** enter the bids, play, enter the tricks. The round can only be saved when the tricks add up.
- **Hook rule:** optionally stops the bids from adding up to the number of cards dealt.
- **Spells:** an optional random rule each round, such as double stakes or a blind bid.
- **Score race:** a chart of every player's running total.
- **Bid bias:** shows who keeps overbidding and who plays it too safe.

Open the page and click **Load sample games** to look around. The sample players and scores are invented.

## Good to know

Scores are saved in your browser only. Nothing is sent anywhere, and there is no sync between devices. Use **Download backup** to move scores to another device.

## Run it

No build step and nothing to install: download the repo and open `index.html`.

To put it online with GitHub Pages, go to **Settings → Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`.

## Tests

```
node --test
```

## Files

| File | What's in it |
|---|---|
| `scoring.js` | Spells and round scoring, tested |
| `app.js` | Screens, statistics, charts, saving |
| `sample.js` | Invented sample games |

## How it was made

I came up with the idea, the features and the rules, and built it with Claude as coding assistant. Plain HTML, CSS and JavaScript, no framework.

## Licence

Code: MIT. Fonts: SIL Open Font License, see `fonts/`. Unofficial fan project, not connected to the publisher of Wizard.
