# Cold hybrid timing: output-frame evidence on both roots

On real public SwiftShader Chrome, cold 2D→3D WebGL was skipping *every* intermediate pose. Not treated as a mere harness pass after measuring actual draws. Backstop [48537591035](https://github.com/riyuewuxing/PhysForge/actions/runs/48537591035) logs pinned E10 drawing endpoints only (1→0) separated ~1.94 s in / and ~3.59 s in /PhysForge/. After isolated E10 fix, [48538377161](https://github.com/riyuewuxing/PhysForge/actions/runs/48538377161) independently exposed the same E04 defect (~3.33 s at both bases); the test continued E04 rather than silently promoting E10 to all.

Exact final product `8361aed95767a994fab2b07c71b775249c97bbe8`, [48539119457](https://github.com/riyuewuxing/PhysForge/actions/runs/48539119457) six jobs successful. Geometry, opacity, resolution, physics time, authored keyframes and nominal 750 ms visual transition unchanged. On a cold raise only, both models anchor the manual tween to the first RAF after the actual flat seed paint, excluding cold shader/renderer preparation before there was any displayed progress. Old drawing schedule, warm transitions and other models unchanged. Regression specifically rejects rebasing motions that already advanced or keyframes.

| True GL direction | / intermediate draws with different progress | /PhysForge/ intermediate draws |
|---|---:|---:|
| E10 3D→flat | 1 | 4 |
| E10 flat→3D | 1 | 3 |
| E04 3D→flat | 5 | 12 |
| E04 flat→3D | 5 | 10 |

Pre-armed real input observer wraps native onscreen draw calls without changing timing, transforms or output. Four actual intermediate PNG exports per origin, taken after the complete synchronous draw stack; original PNG SHA honors display buffer size. Count is not hardware FPS; E10 software and actual GPU limitations remain. [Root originals 16403268315](https://github.com/riyuewuxing/PhysForge/actions/runs/48539119457/artifacts/16403268315), independently checked SHA-256 `db89a13897f5aedc544be3a09d0ed6b63c58613dfb8213294342107b90f4004d`. [Pages originals 16402282845](https://github.com/riyuewuxing/PhysForge/actions/runs/48539119457/artifacts/16402282845), independently checked SHA-256 `fdf9dfb65ec3bdec7610f9cd374e84129987843138846b6aac0ac25c6b893689`.

Final actual E10 camera resize/orbit/framing 5 states and 4K round-trip [originals 16402512696](https://github.com/riyuewuxing/PhysForge/actions/runs/48539119457/artifacts/16402512696), exact source, with no fake device equivalence. Both origins additionally output PNG strobe, WebM, SVG, TikZ and board/annotation PNG. Corrected the root-only harness prefix, which previously exercised no root product at all. Earlier public, authenticated-as-real, frozen formal and hardware gates remain separate. No main, tags, deployment or formal release.
