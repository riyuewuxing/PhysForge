"""Historical input map only. Read exactly the three scoped, pinned sources. Not a runtime selector.
Use python3 -B historical-map.py <scoped root> > historical-map.json
"""
from pathlib import Path
import csv,json,hashlib,sys,io,collections
assert __debug__
root=Path(sys.argv[1])
pins={'docs/final-parallel/astra-final-seal-20261210/a01/FINAL_CLOSURE_LEDGER.json':'79ad8c3dc5f62b8f133ceb24ef7bdc25c2a2f516',
'docs/final-parallel/astra-final-seal-20261210/a01/FINAL_GATE_MATRIX.json':'0242d55546d8ad80abeb8ab19a86d07a516e2d1b',
'docs/final-parallel/sol-closure-20261210/p03/STOCK_RECONCILIATION.tsv':'9b0ffb43efca3f531a2467ed1f03296453d459f8'}
def read(f):
 b=(root/f).read_bytes()
 assert hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()==pins[f]
 return b.decode()
a,b,c=map(read,pins)
l=json.loads(a);g=json.loads(b);s=list(csv.DictReader(io.StringIO(c),delimiter='\t'))
assert l['source']['originalFrozenLedger']['blob']=='9014c1e2d66138ae44312aade8f78586e7dabfc7'
assert l['isolated']['originalRows']==2 and not l['isolated']['formalSigned']
assert len(s)==len(l['rows'])==256
families={"builder-circuit-mna":["divider-lamp-measurement","rc-charging-curve","rc-discharging-curve","closed-circuit-max-power","bridge-capacitor-polarity","nonlinear-diode-iv","closed-power-short-circuit","series-parallel-branches","nonlinear-lamp-iv"],"builder-custom-ode-lab":["harmonic-undamped","nonlinear-duffing-expr","kepler-elliptical-orbit","lagrangian-driven-pendulum"],"builder-mechanics-lab":["elastic-equal-mass","inelastic-collision","incline-slide-impact","newtons-cradle-chain","atwood-udwadia-analytical","ideal-spring-oscillator"],"builder-optics-ray":["tir-water-air","parallel-glass-slab","prism-dispersion","optical-fiber","double-slit-interference","thin-lens-real-image"],"comp-chaos-normal-coriolis":["chaos-double-pendulum","coupled-normal-modes-beat","coriolis-rotating-disk"],"comp-rigid-rolling-slip":["solid-sphere-slip-to-roll","bowling-backspin-return","four-rigid-bodies-incline-race"],"em-ac-generator-rms":["sine-ac-neutral-plane","half-wave-rectifier-rms","duty-square-wave-rms","dc-ac-superposition","full-wave-rectifier-rms","sawtooth-wave-rms"],"em-capacitor-millikan":["open-switch-distance-invariant","closed-switch-const-u","millikan-oil-drop-balance","top-plate-grounded-potential","millikan-free-fall","millikan-rise-contact","capacitor-reversed-polarity","capacitor-reference-double-gap"],"em-electrostatic-field":["dipole-opposite-charges","equal-same-sign-charges","uniform-three-point-trisection","deflection-capacitor-tube","uniform-reordered-potential","uniform-equal-potential","deflection-plate-contact","deflection-negative-charge","deflection-neutral"],"em-induction-double-rod":["double-rod-momentum-conservation","double-rod-constant-force","single-rod-capacitor","single-rod-battery-drive","unequal-double-rod-momentum","single-rod-ideal-cap-constant-force"],"em-lc-rlc-oscillation":["lc-free-energy-exchange","rlc-series-resonance-peak","rlc-damped-decay","rlc-critical-decay","rlc-overdamped-decay","rlc-detuned-driven","lc-lossless-resonance","lc-lossless-detuned","lc-zero-excitation"],"em-transformer-grid":["primary-resistor-parallel-users","high-voltage-10x-vs-20x","multi-tap-dual-secondary","grid-10x-reference","grid-infeasible-request","grid-zero-power","multi-tap-open-load"],"em-wireframe-rotation":["dual-opposite-field-2x-emf","triangle-loop-linear-emf","rotating-rod-cutting","faraday-copper-disk","wireframe-offgrid-flux","disk-driven-power","disk-reverse-drive","circle-gradient-flux"],"exp-electrical-error-lab":["emf-voltmeter-across-source","half-bias-rg-bias","bulb-divider-vs-limit","caliper-micrometer-drill"],"exp-mechanics-error-lab":["af-under-compensated-f-intercept","af-over-compensated-a-intercept","af-heavy-hanger-bend","af-ideal-compensated-origin"],"mech-block-conveyor":["conveyor-horizontal-startup","conveyor-inclined-downward-break","conveyor-misconception-positive-friction","plank-smooth-ground-momentum"],"mech-conical-turntable":["turntable-friction-flip","turntable-breakout","conical-pendulum-steady","turntable-a-dominant","turntable-balanced","conical-pendulum-rest"],"mech-constrained-velocity":["boat-dock-winch","ladder-sliding-wall","wedge-vertical-rod","dual-rope-asymmetric"],"mech-dynamic-equilibrium":["dead-knot-triangle","active-pulley-symmetry","similar-triangle-support","hemisphere-suspended-rope","hinged-rod-compression-tension","fixed-rod-support-moment"],"mech-kinematics-chase":["brake-safe-margin","catchup-acceleration","both-braking-lock"],"mech-shm-resonance":["small-angle-pendulum-reference","large-angle-nonisochronous","damped-phase-spiral","forced-resonance-peak","zero-angle-equilibrium","undamped-resonance"],"mech-spring-separation":["horizontal-natural-length-sep","incline-spring-sep","external-pull-early-sep","spring-recontact","spring-zero-tangent","spring-initial-release"],"mech-vertical-circular":["smooth-dome-derail","inner-loop-subcritical","light-rod-full-loop","inner-loop-critical","outer-launch-release","inner-loop-side-turn"],"optics-wave-interference":["air-wedge-flat-fringes","air-wedge-concave-defect","newtons-rings-standard","grating-missing-order-3","wedge-zero-angle","wedge-convex-defect","newton-bright-center","grating-rational-missing","grating-single-slit","grating-overlap-invalid","newton-dense-outer-rings"],"thermo-cycles-kinetic-md":["kinetic-md-300-maxwell","carnot-ideal-cycle","rect-pv-thermo-cycle","md-400-pollen","md-fast-sample","carnot-crossed-reservoirs","rect-pv-wide"],"thermo-piston-gas-laws":["cylinder-pin-detach","mercury-tube-inverted-spill","vacuum-pump-boyle-strokes","cylinder-cooling-hit-pin","mercury-spill-conserved","mercury-horizontal-reference","pump-injection-stages","pump-zero-stroke"],"wave-2d-ripple-fdtd":["fdtd-double-slit-interference","fdtd-single-slit-diffraction","fdtd-obstacle-shadow-bend","fdtd-refraction-snell","fdtd-double-slit-fast","fdtd-overlap-invalid"],"wave-vibration-coupling":["transverse-slope-rule","causal-wavefront-startup","interference-in-phase","interference-anti-phase-misconception","doppler-moving-source","standing-wave-nodes","supersonic-mach-cone","causal-wavefront-left","standing-wave-node","interference-causal-two-arrivals","doppler-sonic-boundary","doppler-offaxis","doppler-two-branches"],"em-3d-magnetic-fields":["helmholtz-uniform-core-3d","single-loop-biot-savart","finite-solenoid-3d","uniform-3d-helical-pitch","uniform-negative-charge","uniform-negative-field","uniform-zero-field","uniform-parallel-only","finite-wire-reverse"],"em-eddy-vortex-field":["betatron-vortex-acceleration","eddy-solid-vs-slotted-pendulum","outer-region-1overr-decay","vortex-negative-charge","vortex-neutral-crossing","vortex-zero-ramp","eddy-zero-damping"]}
family={m+'/'+k for m,keys in families.items() for k in keys}
assert len(family)==194 and len(families)==30
groups={'legacy':['CHECK_CURRENT_DEPENDENCY_OR_REPRODUCE','INTEGRATION_RECHECK_DEPENDS_ON_P03_FINAL_HOST','VERIFIED_LOCAL_CANDIDATE_INTAKEN_AWAITING_FINAL_HOST'],
 'fixed':['ALLOWED_FIXED_FRAME__LATER_EVENT_BLOCKED','ALLOWED_PASSIVE__MOTION_BLOCKED'],
 'held':['OUTSIDE_CURRENT_SCOPE_NOT_RUN','BLOCKED_EXISTING_SCOPE']}
lookup={status:group for group,values in groups.items() for status in values}
cases={};signed=set();legacy=set();fixed=set();blocked=set();previous=set()
for r in l['rows']:
 i=r['evidenceRow'];assert 2<=i<=257
 src=s[i-2];k=r['id'];assert k==r['model']+'/'+r['preset'] and k not in cases
 for x,y in [('model','model'),('preset','preset'),('owner','owner'),('package','inventoryPackage'),('authorization','executionBoundary'),('previousStatus','ownerCurrentStatus')]:assert r[x]==src[y],(i,x)
 prior=r['activeCandidateReview'];assert prior['product']=='6abab68e1ec1097c286ae7f3dc20a9ce1ddd444b'
 group=lookup[r['previousStatus']];sign=r['originalFrozenVisual']=='STRICT_CLOUD_MODEL_REVIEW_PASS'
 assert sign==r['formalSigned'] and r['in220']==(group=='legacy') and (prior['status']=='BLOCKED_SCOPE')==(group=='held')
 if sign:signed.add(k)
 if group=='legacy':legacy.add(k)
 if group=='fixed':fixed.add(k)
 if group=='held':blocked.add(k)
 if prior['status']=='VERIFIED_EQUIVALENT':previous.add(k)
 if k in family:
  assert group=='legacy';route='APPROVED_FAMILY'
 elif k in blocked:route='NO_ACCESS'
 elif k in fixed:route='NO_INPUT_FIXED_FRAME'
 elif any(t in r['authorization'] for t in ('PAUSED','STATIC')):route='APPROVED_STATIONARY_ONLY'
 else:route='APPROVED_SUBMODE_ONLY'
 cases[k]=[i,r['owner'],r['package'],r['authorization'],r['previousStatus'],sign,k in legacy,not sign and k in legacy,not sign or k in legacy,prior['status'],route]
allKeys=set(cases);unsigned=allKeys-signed;eligible=allKeys-blocked
assert len({k.split('/')[0] for k in cases})==42 and {v[0] for v in cases.values()}==set(range(2,258))
assert len(legacy)==220 and len(unsigned)==80 and len(signed)==176 and len(legacy&unsigned)==54 and len(legacy|unsigned)==246
assert len(previous)==40 and len(eligible-previous)==185 and len(legacy-previous)==180
assert len(eligible)==225 and len(fixed)==5 and len(blocked)==31 and len(eligible-family-fixed)==26
gs={r['gate']:[r['authority'],r['activeG26c']['status']] for r in g['gates']}
assert len(gs)==19 and sum(v[1]=='NEEDS_WORK' for v in gs.values())==18
out={'purpose':'Historical input only, not A01 product ledger. No current pass.',
'authority':'276e115444ce233d9ab921a6291164bb2697935c','pins':pins,'formalSource':l['source']['originalFrozenLedger'],
'countOnly':{'formalUnsigned':2,'authorization':'NO_ACCESS','checks':0},
'previousProduct':'6abab68e1ec1097c286ae7f3dc20a9ce1ddd444b',
'counts':dict(models=42,represented=256,formal=258,signed=176,unsigned=82,legacy=220,intersection=54,union=248,eligible=225,eligibleUnsigned=len(unsigned&eligible),eligibleSigned=len(signed&eligible),fixed=5,held=31,previousTechnical=40,previousPending=185,previousLegacyPending=180,cloudGateTypes=18,external=1),
'previousFormalEvidenceNotFrozen':sum(r['originalFrozenVisual']!=s[r['evidenceRow']-2]['previousFormalEvidence'] for r in l['rows']),
'gates':gs,'fields':['p03Line','owner','package','authorization','legacyStatus','historicSigned','legacy220','intersection','union','G26cOnly','route'],'cases':cases}
print(json.dumps(out,ensure_ascii=False,sort_keys=True,indent=1))
