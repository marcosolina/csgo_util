# IX-116 · Iteration 16: the first view, what the UI sends, the 3D ground's gaps, Bank's roof

**Status:** Done on 2026-12-23 · **For:** iteration 16 (IX-016, IX-029, IX-030, IX-110, IX-112, IX-113, IX-115)

## Question

What is left of merge and deploy worth doing, by measurement, and how to close the gaps of the 3D view's ground and to show Bank's two levels?

## Answer

1. **The first view of a game takes 3.3 to 5 s** on the live site, from the address to the replay playing (five games nobody had opened, in a browser on the LAN; 0.2 s the second time). dem-manager builds a replay in 1.6 to 4.3 s on the mini PC (17 games of 40 to 161 MB). Two parts of it are avoidable: the page asks every 1.5 s, so a finished replay waits up to 1.5 s more, and 0.7 s of each build is `npx ts-node` starting (compiled beforehand the builder starts in 0.03 s and writes the same bytes).
2. **An unknown name costs 0.1 to 0.4 s** (IX-029), walking the 300 folders of the NAS. Of 1,457 demos two sit outside their night's folder, both one day later (2023-10-01): their replays are found, the download of the one tried answers 404. The night's folder and the next day's are enough. It is dem-manager's code, so its release is a full deploy.
3. **Holding a replay in memory costs nothing** (IX-030): the largest is about 300 KB, and 400 of them dropped part way left the UI host's memory where it was (411 MB of 768), with no error. The leak that whole demos had is not there. `http-proxy-middleware` is still undeclared.
4. **Compression is one setting** (IX-110), `server.compression.enabled` on the UI host. Measured on a second copy of it: the script from 1,788 to 552 KB, the weapon icons 464 to 122 KB, the radars' list 23 to 3 KB, the texts 44 to 8 KB, the list of demos 347 to 29 KB (by gzip). Pictures, meshes and replays go as they are, a second visit still answers 304, and the script takes 60 ms more to send on the LAN.
5. **The ground's edge** (IX-112) can go down to where nothing lower is seen under it: the lowest of the ground around, a quarter of the distance higher for each unit away, which is the angle of the most level hold. No piece hangs on Nuke, Mission, Assault, Inferno and Bank then. In black, as today, it still looks open below; three looks were made for Marco (black, a plain grey, the ground's own colours).
6. **The small holes** (IX-113) are where two neighbouring squares give their shared corners different heights: 11,372 on the 70 maps. A wall between the two closes each, for 0.1% more triangles.
7. **Bank has two levels** (IX-115): the street with the inside of the bank around height 0, and the bank's roof from 123 up. In nine games 29% of the positions are in or on the bank and 10.5% on its roof, and next to none in between. `draw-floors.ts` (IX-105, Lake's house) draws the roof from the mesh; the street and the inside keep the radar's own picture, which shows the inside. Tried in a copy of the page: the floor buttons, the arrows and the 3D view follow with no change to the page's code.

## Findings outside the question

- A first press of the 3D button has to stay under its bounds: the trial's ground takes three times as long to make (76 ms a map against 22, on the PC), most of it arrays made for each wall, which the real code must not do.
- Bank's walls must be drawn wider than the roof: the ground is widened by 48 units, and at its western edge the green of the spawn zone showed on the roof's side.

## How it was measured

On the live site only GET requests and the logs of dem-manager; the names in the demos' share, read only; the rest on the local stack and in a scratch copy of the page. The evaluator's scripts of iteration 15 for the ground (`ground-gaps.mjs`).
