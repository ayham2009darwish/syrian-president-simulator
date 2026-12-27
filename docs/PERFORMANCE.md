# Performance measurements

## Engine

Run `npm run profile:turn`. Node 24.22.3 on Linux x64, AMD EPYC 9V74, measured snapshots on turns 1, 20 and 39 of seed 26 with the Phoenix policy. Each snapshot used the default draft plus 4% personal tax, 15 warmup rounds and 100 measured rounds per operation. The following sample excludes the DOM, persistence and workers.

| Operation | Samples | Median | p95 | Target |
|---|---:|---:|---:|---:|
| Single preview | 300 | 0.425 ms | 2.791 ms | 50 ms |
| Ordinary turn | 300 | 0.416 ms | 2.935 ms | 200 ms |

These are single-call observations. Expanding one counterfactual can run six transitions. Long-run histories still cost time to clone. The optional report computes 100 trajectories in a worker and yields between batches if the worker fails.

## Browser

Production build b941ebd, headless Chromium 156.0.8078.79 on Linux, two shared CPUs and 8 GiB. One new context per viewport and default motion. Desktop used mouse input and mobile emulation used touch. Timings start at click or change and end one animation callback after the first callback observing positive target height or all fourteen updated accessible labels. They exclude startup, automation time and final CSS transition completion.

| Viewport | Reports first open | Analysis first open | Next eight analysis visits, median | 18 map layer changes, median |
|---|---:|---:|---:|---:|
| 1366 × 768 | 70.7 ms | 55.0 ms | 23.1 ms | 23.2 ms |
| 390 × 844 | 73.4 ms | 46.2 ms | 35.2 ms | 20.3 ms |

Map interaction averaged 58.2 and 60.0 animation callbacks per second respectively over about 2.7 seconds. Five desktop gaps exceeded 25 ms. These measurements do not establish device frame rates or sustained rendering speed. The dashboard met the 200 ms goal in these fresh campaign samples.

Vite reported 1,082.12 kB for the main minified JS chunk, 302.49 kB compressed, up from 878.00 and 231.67 kB. The large-chunk advisory remains. Future work should measure deferred charts and separate the card catalogue from initial rendering without breaking offline installation or deterministic availability.
