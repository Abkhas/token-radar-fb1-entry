# Token Radar

An entry for make.fun's token-radar-01: rank every protocol that records no token by the value its
token would imply, and show how to farm each one.

[![token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/competitions/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Abkhas/token-radar-fb1-entry/rank.svg)](https://make.fun/competitions/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Abkhas/token-radar-fb1-entry/reward.svg)](https://make.fun/competitions/token-radar-01)

## What it does

`main.ts` reads the sealed snapshot at `/input/snapshot.json`, fits a ridge regression of
log(market cap / TVL) on the snapshot's own live-token protocols, and applies that multiple to the TVL
of every protocol whose record carries no token. The result is `board.json` (ranked rows, farm steps
included), `data.js` for the dashboard, and `dossier.json` built with the vendored make.fun library.

The dashboard (`dashboard/`) is a static page: a cover with the model's numbers, the coefficient,
calibration and ablation tables, a sortable and filterable board, a detail drawer with each
protocol's model terms and farm plan, and a separate view for the live tokens set aside.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <the kit>/input/snapshot.json
```

Node 22.18 or later, standard library only. Open `out/dashboard/index.html` for the page.

## The model, honestly

The multiple is `exp(b0 + b1·z(log10 TVL) + b2·growth + b3·log1p(age))`, fitted with λ = 1. 5-fold
cross-validation says TVL is the only term that clearly helps (MAE 1.620 with size alone against
1.630 with all four terms); growth and age stay because the judge's criteria name them, and the
ablation table on the page shows the whole comparison, bracket and isotonic variants included.

Implied values are this entry's own claim, never make.fun's.
