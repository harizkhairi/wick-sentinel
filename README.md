# Wick Sentinel

[Open the live application](https://wick-sentinel.victoriousrose7.chatgpt.site/) · Long Tail 2026

A reporter sees an odd SOL close. Should the team check one venue or question the reference timestamp? Wick Sentinel assigns the first investigation, explains its decision, and exports the inputs behind it.

## Try a real case

The saved view opens on the highest-scoring hour. **Replay a case** returns to the leading case for the selected filter. On 4 December 2026 at 23:00 UTC two pools closed about 55 basis points below the CoinGecko mark. Meteora was above it. Compare those gaps in the evidence panel, then filter to **One venue** and select another case. The next close appears separately for retrospective review.

## Inspect the five-minute evidence

Select one of the 12 candles in **Inside the flagged hour**. The largest five-minute open-to-close change is highlighted. These bars come from the leading pool on GeckoTerminal. The archived drill-down appears only when it has 12 consecutive timestamps for that hour and its final close matches the hourly pool close within $0.0001. These bars are for review and never enter the anomaly score.

**One hour later** asks whether the same pool’s absolute gap shrank by more than half. In the saved run this happened in 29 of 51 cases. Unfinished hours are excluded from the denominator. This measures what followed the alert. There are no ground-truth labels for model accuracy. Download the follow-ups as CSV or select any mark to see the corresponding decision.

## Run the autonomous agent

With Node 20 or later, run `node agent.cjs --replay` for the three highest-ranked stored cases. Run `node agent.cjs` for one live scan or `node agent.cjs --watch` for hourly checks. Stop with Ctrl+C. It keeps a local last-seen timestamp and writes alert records under `evidence/`. Only a new flagged hour triggers a second tool call to retrieve five-minute bars. The export records missing coverage and the source URL. Replay makes no network requests. The GUI watch runs only while the page is open.

## How CoinGecko API is used

CoinGecko supplies the SOL/USD benchmark and absolute hourly returns. The browser and agent share a local, deterministic isolation forest, using 64 trees with 128 points per tree. Every 24 observations it trains on the preceding 240 hours. Features are peak absolute gap, inter-pool dispersion, absolute return, log summed volume and widest intrahour range. The anomaly score uses average isolation path length. A score of at least 0.55 and a gap of at least 12 bp open a case. The score is a rank-like anomaly measure, not a probability.

## How Solana is used

The agent compares Orca, Raydium CLMM and Meteora SOL/USDC pool closes to the reference. A second gap agrees when it has the same sign, at least 8 bp magnitude and at least 55% of the leader’s magnitude. Shared gaps warrant a timestamp check. A one-venue gap prompts local review. Neither finding is proof of misconduct, profit, or an executable spread. The method follows the [isolation forest principle](https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.IsolationForest.html), implemented here in plain JS.

## Run locally

Unzip or clone and open `index.html`. Alternatively serve the folder with `python -m http.server 8000 --bind 127.0.0.1` and visit [localhost](http://127.0.0.1:8000). No package installation or keys. Run `node test.cjs` with Node 20+ for the data and calculation checks.

## Data and limitations

[Powered by CoinGecko API](https://www.coingecko.com/en/api) · [SOL chart](https://docs.coingecko.com/reference/coins-id-market-chart) · [Pool candles](https://docs.coingecko.com/reference/pool-ohlcv-contract-address) · [GeckoTerminal](https://www.geckoterminal.com/dex-api)

`data.js` contains the saved sample, endpoint definitions and join logic. The Method panel links the exact feeds. Each snapshot row stores UTC end seconds, USD price, signed hourly return in bp and an array per pool of close, USD volume and range in bp. The join pairs each hourly market observation with the pool interval that just ended. It rejects incomplete runs and excludes the partial hour. Refresh replaces the sample in memory only when all 840 observations match. A delayed or rate-limited feed leaves the saved view available. No wallet or trading permissions.


## Screenshots

<img alt="start" src="start.png" width="920">

<img alt="case" src="case.png" width="920">

Built for this hackathon with Codex assistance.
