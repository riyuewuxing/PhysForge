# R150 focused B2 exact reset delta

R144 artifact `16163493722` retains valid pinch, wheel, zoomed native resistor edit, and KCL/KVL/power from both entry points. Both native detail=2 canvas dblclicks were delivered; later R144 audit waited for panel-closed camera while inspector was actually still reopened (web usable width 1046.125 vs 1366; file width 1100 vs 1420). A panel-layout mismatch is not a failed native event.

New isolated exact harness `8c4743a0d8074ad12bd287294cfd6ee9902e1878` verifies actual starting Rp=9 Ω through the precise inspector (setup only), closes it, proves closed matched layout, minimally pans to make a change observable and then uses trusted native canvas double-click. Camera must match the closed baseline while retaining exact physical readback and parameter; relevant earlier proof not replayed. No new acceptance credit, code/UI or formal change yet.
