# R406 narrow native fixes under real runner evidence

O01 R403 run 48170523593 actual pan passed and precise native wheel anchor failed by 0.12605 camera-coordinate units on X. Like earlier X01, the generic handler had measured the cursor relative to the bordered outer stage rather than the real canvas. Only O01 is newly added to the existing canvas-relative branch. Shared Stage old `ba809390414e80796bebd14a65d1dc8b1c7fc5e1` → `68bea6da8b3f2d057669c403e667625234c9aeff`. No layout or other model behavior changes. The full anchor oracle is unmodified. Reuse exact disconnected proof R404.

M08 R403 run 48170523409 both hosts reached actual compression hover but test waited for a next-pointer-event capture before sending the actual first move. Move first, then require a trusted capture event; remaining drag/energy event tests unchanged. Re-pin exact Stage due O01-only wheel conditional. Both scopes remain open until actual verification.
