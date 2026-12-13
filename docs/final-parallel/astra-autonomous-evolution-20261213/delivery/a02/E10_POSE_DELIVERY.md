# E10 paint delivery · integration handoff

Product 69dc843c1969bdff398c47b0a0b5f25e6961c5d1, public run 49091560304. AB failed the original minimum 170 changed submissions per 180 on candidate B at both 720p and 1080p (159 / 156). Consecutive rAF samples with unchanged GL count AND identical physical time coincide with 16.5/16.6 ms clock deltas, e.g. 1920 sample 84 (9.3625 s, 13056 calls) and 1280 sample 112 (9.0625 s, 17179 calls). These are not scientific solver skips but do suppress actual new pictures, so the nominal rAF rate is not counted. The older host clipped at 50 ms, so an equal count of callbacks did not exercise an equal physical interval.

Apply only this hunk in apps/web/src/stage/ThreeStage.tsx on 93eb22369e32d3cd9b01b3676719c6cb0c8673c8, **not** the whole earlier ThreeStage file 2c454cb7458db1bab00c24d6f522a33c3f948797. It bypasses the adaptive interval only when the E10 state object actually changed. Context loss, dirty gating, event handling, geometry, physics dt, layer state and all other model policies remain unchanged. The candidate must be tested in both official dimensions with real changed GL submissions, resources and matched same-time full raster comparison. A fresh result that still fails remains red. Revert precisely this hunk if it worsens actual output or cadence.
```diff
-      if (contextLost || !dirty || now - lastRenderTime < performanceGuard.interval) return;
+      // Do not rate-limit a new E10 physical pose a second time. On a 60 Hz
+      // display, a 16.6 ms rAF interval is real work, not a duplicate of 16.7.
+      // Keep the idle-camera guard and every other classroom policy unchanged.
+      const freshMagneticPose = isMag3d && changed && latestState !== lastSyncedState;
+      if (contextLost || !dirty || (!freshMagneticPose && now - lastRenderTime < performanceGuard.interval)) return;
```
