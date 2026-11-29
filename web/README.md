# Current web app

React + TypeScript + Vite. It reads the FastAPI endpoints in `../api`.
The current look lives in `src/styles.css`. `../design.pen` holds earlier designs and does not match it yet.

## Run it

From the project root:

```powershell
pip install -r requirements.txt
cd web
npm install
npm run build
cd ..
python -m uvicorn app:app
```

Open http://127.0.0.1:8000.

## Develop

Run `python -m uvicorn app:app --reload` in the project root and `npm run dev` in `web/`.
Vite proxies `/api` to port 8000.

## Test

`npm test` checks the parking-lot engine against the recorded runs in `../outputs/visits`.
On Windows, run it from a path with an upper-case drive letter (`C:\...`); with `c:\...`
Vitest fails to find any tests.

## Layout

| Path | What it holds |
| --- | --- |
| `src/sim/engine.ts` | Stall and waiting-spot assignment, events, decision explanations |
| `src/sim/geometry.ts` | Lot dimensions and driving routes |
| `src/components/carLayer.ts` | Car animation |
| `src/pages/` | Overview, Games, Simulation, Scenarios, Sessions |
| `src/games/` | The worked games: solvers (tested against the notes), trees, matrices, charts |
| `src/landing/` | The Overview road: layout, canvas drawing, checkpoints, smooth scroll |

## Hosting without a backend (Vercel)

The hosted site reads files from `public/data` instead of calling the API.

    python ../export_web_data.py   # again whenever the saved results change
    npm run build:static           # writes dist-static/
    npx vercel@latest --prod       # run from this folder, after `npx vercel@latest login`

Deploy from `web/` so that only the website and its data are uploaded.
`npm run build` and the local FastAPI setup work as before.
