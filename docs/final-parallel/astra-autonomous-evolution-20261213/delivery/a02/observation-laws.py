"""Independent, named SI/observable contracts for the authorized direct-vs-transport replay.

Input: captured numbers, declarative params, event sequence, source identity. No engine imports.
An observation law is necessary, never sufficient for L3. All discrepancies are retained.
Python 3.10+; no network, no hidden snapshots. Do not run with -O.
"""
import hashlib, json, sys, math, traceback
from pathlib import Path
from math import pi, sin, cos, tan, atan, atan2, asin, acos, hypot, exp, log, sqrt, radians as rad, degrees as deg, isfinite, sinh, cosh, floor
from types import SimpleNamespace as NS
from collections import Counter
assert __debug__
models=["builder-circuit-mna","builder-custom-ode-lab","builder-mechanics-lab","builder-optics-ray","comp-chaos-normal-coriolis","comp-rigid-rolling-slip","em-ac-generator-rms","em-capacitor-millikan","em-electrostatic-field","em-induction-double-rod","em-lc-rlc-oscillation","em-transformer-grid","em-wireframe-rotation","exp-electrical-error-lab","exp-mechanics-error-lab","mech-block-conveyor","mech-conical-turntable","mech-constrained-velocity","mech-dynamic-equilibrium","mech-kinematics-chase","mech-shm-resonance","mech-spring-separation","mech-vertical-circular","optics-wave-interference","thermo-cycles-kinetic-md","thermo-piston-gas-laws","wave-2d-ripple-fdtd","wave-vibration-coupling","em-3d-magnetic-fields","em-eddy-vortex-field"]
keys=[["divider-lamp-measurement","rc-charging-curve","rc-discharging-curve","closed-circuit-max-power","bridge-capacitor-polarity","nonlinear-diode-iv","closed-power-short-circuit","series-parallel-branches","nonlinear-lamp-iv"],["harmonic-undamped","nonlinear-duffing-expr","kepler-elliptical-orbit","lagrangian-driven-pendulum"],["elastic-equal-mass","inelastic-collision","incline-slide-impact","newtons-cradle-chain","atwood-udwadia-analytical","ideal-spring-oscillator"],["tir-water-air","parallel-glass-slab","prism-dispersion","optical-fiber","double-slit-interference","thin-lens-real-image"],["chaos-double-pendulum","coupled-normal-modes-beat","coriolis-rotating-disk"],["solid-sphere-slip-to-roll","bowling-backspin-return","four-rigid-bodies-incline-race"],["sine-ac-neutral-plane","half-wave-rectifier-rms","duty-square-wave-rms","dc-ac-superposition","full-wave-rectifier-rms","sawtooth-wave-rms"],["open-switch-distance-invariant","closed-switch-const-u","millikan-oil-drop-balance","top-plate-grounded-potential","millikan-free-fall","millikan-rise-contact","capacitor-reversed-polarity","capacitor-reference-double-gap"],["dipole-opposite-charges","equal-same-sign-charges","uniform-three-point-trisection","deflection-capacitor-tube","uniform-reordered-potential","uniform-equal-potential","deflection-plate-contact","deflection-negative-charge","deflection-neutral"],["double-rod-momentum-conservation","double-rod-constant-force","single-rod-capacitor","single-rod-battery-drive","unequal-double-rod-momentum","single-rod-ideal-cap-constant-force"],["lc-free-energy-exchange","rlc-series-resonance-peak","rlc-damped-decay","rlc-critical-decay","rlc-overdamped-decay","rlc-detuned-driven","lc-lossless-resonance","lc-lossless-detuned","lc-zero-excitation"],["primary-resistor-parallel-users","high-voltage-10x-vs-20x","multi-tap-dual-secondary","grid-10x-reference","grid-infeasible-request","grid-zero-power","multi-tap-open-load"],["dual-opposite-field-2x-emf","triangle-loop-linear-emf","rotating-rod-cutting","faraday-copper-disk","wireframe-offgrid-flux","disk-driven-power","disk-reverse-drive","circle-gradient-flux"],["emf-voltmeter-across-source","half-bias-rg-bias","bulb-divider-vs-limit","caliper-micrometer-drill"],["af-under-compensated-f-intercept","af-over-compensated-a-intercept","af-heavy-hanger-bend","af-ideal-compensated-origin"],["conveyor-horizontal-startup","conveyor-inclined-downward-break","conveyor-misconception-positive-friction","plank-smooth-ground-momentum"],["turntable-friction-flip","turntable-breakout","conical-pendulum-steady","turntable-a-dominant","turntable-balanced","conical-pendulum-rest"],["boat-dock-winch","ladder-sliding-wall","wedge-vertical-rod","dual-rope-asymmetric"],["dead-knot-triangle","active-pulley-symmetry","similar-triangle-support","hemisphere-suspended-rope","hinged-rod-compression-tension","fixed-rod-support-moment"],["brake-safe-margin","catchup-acceleration","both-braking-lock"],["small-angle-pendulum-reference","large-angle-nonisochronous","damped-phase-spiral","forced-resonance-peak","zero-angle-equilibrium","undamped-resonance"],["horizontal-natural-length-sep","incline-spring-sep","external-pull-early-sep","spring-recontact","spring-zero-tangent","spring-initial-release"],["smooth-dome-derail","inner-loop-subcritical","light-rod-full-loop","inner-loop-critical","outer-launch-release","inner-loop-side-turn"],["air-wedge-flat-fringes","air-wedge-concave-defect","newtons-rings-standard","grating-missing-order-3","wedge-zero-angle","wedge-convex-defect","newton-bright-center","grating-rational-missing","grating-single-slit","grating-overlap-invalid","newton-dense-outer-rings"],["kinetic-md-300-maxwell","carnot-ideal-cycle","rect-pv-thermo-cycle","md-400-pollen","md-fast-sample","carnot-crossed-reservoirs","rect-pv-wide"],["cylinder-pin-detach","mercury-tube-inverted-spill","vacuum-pump-boyle-strokes","cylinder-cooling-hit-pin","mercury-spill-conserved","mercury-horizontal-reference","pump-injection-stages","pump-zero-stroke"],["fdtd-double-slit-interference","fdtd-single-slit-diffraction","fdtd-obstacle-shadow-bend","fdtd-refraction-snell","fdtd-double-slit-fast","fdtd-overlap-invalid"],["transverse-slope-rule","causal-wavefront-startup","interference-in-phase","interference-anti-phase-misconception","doppler-moving-source","standing-wave-nodes","supersonic-mach-cone","causal-wavefront-left","standing-wave-node","interference-causal-two-arrivals","doppler-sonic-boundary","doppler-offaxis","doppler-two-branches"],["helmholtz-uniform-core-3d","single-loop-biot-savart","finite-solenoid-3d","uniform-3d-helical-pitch","uniform-negative-charge","uniform-negative-field","uniform-zero-field","uniform-parallel-only","finite-wire-reverse"],["betatron-vortex-acceleration","eddy-solid-vs-slotted-pendulum","outer-region-1overr-decay","vortex-negative-charge","vortex-neutral-crossing","vortex-zero-ramp","eddy-zero-damping"]]
expected={m+'/'+k for i,m in enumerate(models) for k in keys[i]}
def close(name,a,b,tol=1e-7,rtol=1e-8):
    bound=tol+abs(b)*rtol
    err=abs(a-b);ratio=err/bound
    if not (isfinite(a) and isfinite(b) and isfinite(bound) and bound>0):raise ValueError(name)
    out['checks']+=1
    prev=out['worst'].get(name)
    if prev is None or ratio>prev[0]:out['worst'][name]=[ratio,t,a,b,bound]
    if err>bound:out['failures']+=1
def ok(name,v): close(name,int(bool(v)),1,1e-12,0)
def monitor(row):
    global t,out
    m,key=row['id'].split('/')
    n=models.index(m)
    p=NS(**row['params'])
    first=NS(**row['samples'][0]['obs'])
    a=NS(**row['samples'][0]['state'])
    prev=first
    post=None
    t=0
    for sample in row['samples']:
        s=NS(**sample['state']);o=NS(**sample['obs']);t=sample['t']
        before=out['checks']
        def val(field,v,tol=1e-7,rtol=1e-8):close(field,getattr(o,field),v,tol,rtol)
        def vector(**pairs):
            for field,value in pairs.items():val(field,value)
        if n==28:
            # E10: check signed Lorentz force, independent Biot-Savart using
            # symmetry (radial projection at y=0) or exact finite wire.
            x,y,z=o.x,o.y,o.z;u,v,w=o.vx,o.vy,o.vz;R=p.radiusR;I=p.currentI
            val('ke',(p.vPerp**2+p.vParallel**2)/2,1e-11,5e-11)
            val('speed',hypot(u,v,w));val('t',t)
            close('v.a',u*o.ax+v*o.ay+w*o.az,0,1e-11)
            close('B.a',o.bxT*o.ax+o.byT*o.ay+o.bzT*o.az,0,1e-11)
            rho=hypot(x,y);geom=p.geometryType
            eta=p.qOverM*(1 if geom=='uniform-helix' else 1e6)
            if geom=='uniform-helix':
                bx,by,bz=0,0,p.uniformBz;omega=bz*eta
                phase=t*omega
                # Boris phase bound: m*theta^3/12 for m substeps, |theta|<=0.002.
                dphi=abs(phase)*.002**2/12
                for k,V in zip(('vx','vy','vz'),(p.vPerp*cos(phase),-p.vPerp*sin(phase),p.vParallel)):
                    val(k,V,p.vPerp*dphi+1e-10)
                val('z',first.z+p.vParallel*t)
                val('x',first.x+p.vPerp*(sin(phase)/omega if omega else t),t*p.vPerp*.002**2/12+1e-9)
                val('y',first.y+p.vPerp*((cos(phase)-1)/omega if omega else 0),t*p.vPerp*.002**2/12+1e-9)
            elif geom=='straight-wire':
                c=1e-7*I*((4-z)/hypot(rho,4-z)+(4+z)/hypot(rho,4+z))/rho**2
                bx,by,bz=-y*c,x*c,0
            else:
                planes={'single-loop':[0],'helmholtz-coil':[-R/2,R/2],
                  'finite-solenoid':[(j/(p.solenoidTurns-1)-.5)*2.4*R for j in range(p.solenoidTurns)]}[geom]
                # Composite 1024-point symmetric angular quadrature vs engine's 64-128 nodes.
                br=bz=0
                for h in planes:
                    dz=z-h
                    for j in range(512):
                        c=cos((j+.5)*pi/512);k=1e-7*I*R*pi/256/(rho**2+R**2-2*rho*R*c+dz**2)**1.5
                        br+=k*c*dz;bz+=k*(R-rho*c)
                bx=br*x/rho;by=br*y/rho
            bmag=hypot(bx,by,bz)
            close('B-S relative',hypot(o.bxT-bx,o.byT-by,o.bzT-bz)/max(bmag,1e-20),0,1e-4,0)
            val('bMagMicroT',1e6*hypot(o.bxT,o.byT,o.bzT))
            vector(ax=eta*(v*o.bzT-w*o.byT),ay=eta*(w*o.bxT-u*o.bzT),az=eta*(u*o.byT-v*o.bxT))
        elif n==29:
            if p.mode=='eddy-damping-compare':
                L=p.pendulumLengthL;g=9.8
                for side in ('solid','slotted'):
                    angle=rad(getattr(o,side+'AngleDeg'));w=getattr(o,side+'Omega')
                    heat=getattr(o,side+'HeatSpecific')
                    energy=.5*(L*w)**2+g*L*(1-cos(angle))
                    val(side+'EnergySpecific',energy)
                    close(side+' heat budget',heat+energy,g*L*(1-cos(rad(p.initialAngleDeg))),1e-8)
                    ok(side+' irreversible',heat>=getattr(prev,side+'HeatSpecific')-1e-12)
                    if getattr(p,side+'DampingGamma')==0:close(side+' no damping',heat,0)
            else:
                R=p.cylinderRadiusR;r=hypot(o.px,o.py);B=p.bField0+t*p.bDotRate
                k=.5*p.bDotRate*min(1,(R/r)**2)
                vector(Ex=k*o.py,Ey=-k*o.px,bCurrent=B,particleRadius=r,particleSpeed=hypot(o.vx,o.vy))
                if abs(r-R)>1e-8:val('bLocal',B if r<R else 0)
                close('Faraday integral',2*pi*(o.px*o.Ey-o.py*o.Ex),-p.bDotRate*pi*min(r,R)**2)
                close('electric work',.5*(o.vx**2+o.vy**2)-o.specificElectricWork,.18,1e-7)
                if p.particleChargeRatio==0:vector(px=p.particleInitRadius,py=-.6*t)
                if p.bDotRate==0 and p.particleChargeRatio:
                    w=p.particleChargeRatio*p.bField0
                    vector(px=p.particleInitRadius+.6*(cos(w*t)-1)/w,py=-.6*sin(w*t)/w)
        elif n==6:
            B=p.magneticB;S=p.coilAreaS;f=p.freqHz;w=2*pi*f;A=p.turnsN*B*S*w
            x=t*f;N=floor(x+1e-10);x=max(0,x-N)
            D=p.dutyCycleD;R=p.loadR;dc=p.dcOffsetV
            src=A*sin(w*t);shape=p.waveform
            u={'half-wave':max(src,0),'full-wave':abs(src),'sine':src,'dc-plus-sine':src+dc,
               'duty-square':A if x<D else 0,'sawtooth':A*(2*x-1)}[shape]
            rms=sqrt({'half-wave':.25,'duty-square':D,'sawtooth':1/3}.get(shape,.5)*A**2+dc**2)
            # A discontinuity may be approached from the left at integer times.
            if shape not in ['duty-square','sawtooth'] or min(abs(x-D),abs(x-1),abs(x))>1e-8:val('uInstV',u)
            vector(fluxWb=B*S*cos(w*t),sourceEmfV=src,uRmsV=rms,pAvgW=rms**2/R,currentA=o.uInstV/R,pInstW=o.uInstV**2/R)
            h=min(x,.5) if shape=='half-wave' else x
            area={'duty-square':min(x,D),'sawtooth':((2*x-1)**3+1)/6}.get(shape,h/2-sin(4*pi*h)/(8*pi))
            val('jouleHeatJ',(N*rms**2+A**2*area+dc*dc*x+dc*A*(1-cos(2*pi*x))/pi)/f/R)
        elif n==7:
            L=p.distanceMm/1000;eps=8.8541878128e-12
            C=eps*.04*p.areaRatioS*p.dielectricEr/L;Cref=eps*.04*p.refAreaRatioS*p.refDielectricEr*1000/p.refDistanceMm
            V=p.sourceVoltageU0*(Cref/C if p.switchMode=='open-const-q' else 1)
            bottom=-V if p.groundMode=='top' else 0
            vector(capacitancePF=C*1e12,chargeNC=V*C*1e9,voltageV=V,fieldEy=-V/L,fieldE=abs(V/L),
                   phiPV=bottom+p.probeFracP*V,phiTopV=bottom+V,phiBottomV=bottom,storedEnergyUJ=.5*C*V**2*1e6)
            if p.oilDropEnabled:
                e=1.602176634e-19;m=2*e*1e4*p.dropMassScale/9.8;a0=p.dropChargeSteps*e*V/L/m-9.8;b=p.stokesDrag
                val('dropChargeC',-p.dropChargeSteps*e,1e-29);val('dropMassKg',m,1e-26)
                v=a0*((1-exp(-b*t))/b if b else t)
                dy=(a0*t-v)/b if b else .5*a0*t*t
                val('dropHeightMm',1000*(p.dropStartFrac*L+dy),1e-5)
                val('dropVyMmS',1000*v,1e-5)
                if o.terminal:close('contact time',t,sqrt(L/abs(a0)),1e-8)
        elif n==8:
            k=p.testChargeRatio
            val('ek',.5*(o.vx**2+o.vy**2))
            if p.mode=='deflection-tube':
                u=sqrt(2*abs(k*p.uAccelV));acc=k*p.uDeflectV/2
                drift=max(0,t-.4/u) if u else 0
                active=min(drift,2/u) if u else 0
                vector(px=-1.4+t*u,py=acc*active*(drift-active/2),vy=acc*active,vx=u,tubeWork=.5*(acc*active)**2)
                if o.terminal:close('plate impact',t,.4/u+sqrt(2/abs(acc)),1e-9)
            else:
                if p.mode=='dipole-point-charges':
                    phi=ex=ey=0
                    for X,Q in [(p.x1,p.q1MicroC),(p.x2,p.q2MicroC)]:
                        radius=hypot(o.px-X,o.py,.01);phi+=Q/radius;ex+=Q*(o.px-X)/radius**3;ey+=Q*o.py/radius**3
                    vector(Ex=ex,Ey=ey,phi=phi)
                else:
                    for w,X,Y,V in [('A',-1.4,-.9,p.phiA),('B',.2,1.1,p.phiB),('C',1.5,-.7,p.phiC)]:
                        close('potential '+w,o.phi+o.Ex*(o.px-X)+o.Ey*(o.py-Y),V)
                    if o.constructionDefined:
                        close('equipotential',(o.constructionEndX-o.constructionStartX)*o.Ex+(o.constructionEndY-o.constructionStartY)*o.Ey,0)
                        val('constructionPhi',sorted([p.phiA,p.phiB,p.phiC])[1])
                    vector(vx=p.v0x+k*o.Ex*t,vy=p.v0y+k*o.Ey*t)
                close('specific energy',o.ek+k*o.phi,first.ek+k*first.phi,1e-7)
        elif n==9:
            M=p.mass1;N=p.mass2;a1=p.magneticB*p.railWidth;a2=p.magneticB*(p.railWidth2 or p.railWidth)
            q=o.qTotalIntegral;F=p.externalForce;R=p.resistorR+p.rodResistance1
            energy=.5*M*p.v1Initial**2+.5*N*p.v2Initial**2;source=p.circuitLoad=='battery'
            if p.rodMode=='double':
                R+=p.rodResistance2
                val('v2',p.v2Initial+a2*q/N)
                val('current',(a1*o.v1-a2*o.v2)/R)
                # Independent decaying relative mode, including unequal widths and finite forcing.
                decay=(a1*a1/M+a2*a2/N)/R
                initial=(a1*p.v1Initial-a2*p.v2Initial)/R;limit=F*a1/M/R/decay
                close('relative mode',o.current,limit+(initial-limit)*exp(-decay*t))
            elif source:
                val('v1',p.batteryEmf/a1*(1-exp(-a1*a1*t/M/R)))
                val('sourceWork',q*p.batteryEmf)
            else:
                val('capacitorEnergy',.5*q*q/p.capacitance)
                close('capacitor KVL',a1*o.v1,R*o.current+q/p.capacitance)
                if not R:val('v1',F*t/(M+p.capacitance*a1*a1))
            close('impulse',M*(o.v1-p.v1Initial),F*t+a1*q*(1 if source else -1))
            close('energy',.5*M*o.v1**2+.5*N*o.v2**2+o.jouleHeat+o.capacitorEnergy,energy+o.externalWork+o.sourceWork)
        elif n==10:
            L=p.inductanceH;C=p.capacitanceF;R=p.resistanceR;w=p.driveOmega
            drive=p.mode=='rlc-ac-resonance';A=p.driveVoltAmpUm if drive else 0
            w0=1/sqrt(L*C);b=R/(2*L)
            # Particular solution + explicitly matched homogeneous initial data.
            initial=0 if drive else p.initialChargeC # driven mode does not expose q0
            q0=initial;i0=0;q=i=0
            if drive and A:
                if not R and abs(w-w0)<1e-10:
                    q=A*t*sin(w*t)/(2*w*L);i=A*(sin(w*t)/w+t*cos(w*t))/(2*L)
                else:
                    phasor=A/complex(1/C-L*w*w,R*w)
                    q0-=phasor.real;i0+=w*phasor.imag
                    z=phasor*complex(cos(w*t),sin(w*t));q=z.real;i=-w*z.imag
            if b==w0:X,Y=1,t
            elif b<w0:d=sqrt(w0*w0-b*b);X,Y=cos(d*t),sin(d*t)/d
            else:d=sqrt(b*b-w0*w0);X,Y=cosh(d*t),sinh(d*t)/d
            q+=exp(-b*t)*(q0*X+(b*q0+i0)*Y)
            i+=exp(-b*t)*(i0*X-(w0*w0*q0+b*i0)*Y)
            val('chargeQ',q,1e-6);val('currentI',i,1e-6)
            val('uDriveV',A*cos(w*t));close('KVL',o.uIndV+o.uResV+o.uCapV,A*cos(w*t))
            close('energy',.5*(o.chargeQ**2/C+L*o.currentI**2)+o.jouleHeatJ,.5*initial**2/C+o.sourceWorkJ,1e-6)
            ok('dissipation',o.jouleHeatJ>=prev.jouleHeatJ-1e-10)
        elif n==11:
            U=p.sourceU0
            if p.mode=='long-distance-grid':
                V=U*p.stepUpRatioK1;P=p.genPowerKw*1000;I=P/V;R=p.lineResistanceR
                vector(requestedPowerW=P,requestedCurrentA=I,requestedLossW=I*I*R,maxPowerW=V*V/R)
                valid=I*R<=V;val('operatingPointValid',int(valid))
                if valid:vector(lineVoltageV=V,lineCurrentA=I,u2=V-I*R,pUserW=P-I*I*R)
                else:ok('no impossible reading',not hasattr(o,'pUserW') and not hasattr(o,'efficiency'))
            else:
                a2=p.n2Ratio/p.n1Ratio;a3=p.n3Ratio/p.n1Ratio
                g2=p.parallelUsersCount/p.loadR2;g3=int(p.branch3Closed)/p.loadR3
                G=g2*a2**2+g3*a3**2;v=U/(1+p.primaryR0*G)
                vector(i1=G*v,u1=v,u2=v*a2,u3=v*a3,i2=v*a2*g2,i3=v*a3*g3,pOutW=v*v*G,pInW=U*v*G)
            if o.operatingPointValid:
                close('power',o.pUserW+o.pLineLossW,o.pInW)
                if o.pInW:val('efficiency',o.pUserW/o.pInW)
                else:ok('no ratio',not o.efficiencyDefined and not hasattr(o,'efficiency'))
        elif n==12:
            B=p.magneticB;L=p.loopSizeL;R=p.resistanceR
            if p.mode=='wireframe-gravity-fall':
                G=o.cuttingFactorWbPerM;u=o.vy
                vector(currentA=-G*u/R,emfV=-G*u,ampereForceN=-G*G*u/R)
                close('magnetic braking',o.ampereForceN*u,-o.currentA**2*R)
                g=9.8 if p.gravityEnabled else 0
                close('gravity fall heat',p.massM*(.5*u*u+g*o.centerY)+o.jouleHeatJ,
                       p.massM*(.5*p.initialVy**2+g*first.centerY),1e-6)
            else:
                w=p.omegaRadS;k=.5*B*L*L
                vector(emfV=w*k,currentA=w*k/R,emTorqueNm=-w*k*k/R,driveWorkJ=t*(w*k)**2/R,jouleHeatJ=t*(w*k)**2/R)
                if p.mode=='faraday-disk':val('fluxWb',B*pi*L**2)
        elif n==15:
            g=9.8;m=p.massBlock;M=p.massPlank;alpha=rad(p.inclineDeg)
            u=p.blockInitialV;v=p.plankInitialV;mu=p.muBlockCarrier;force=mu*m*g*cos(alpha)
            plank=p.systemMode=='plank'
            dK=.5*m*(o.vBlock**2-u**2)+(.5*M*(o.vCarrier**2-v**2) if plank else 0)
            vector(frictionHeat=force*o.relativeScratch,relativeDisplacement=o.xBlock-o.xCarrier,
                   accelerationBlock=o.frictionOnBlockN/m-g*sin(alpha))
            close('energy',dK+m*g*o.xBlock*sin(alpha)+o.frictionHeat,o.carrierWork,1e-6)
            if plank:
                close('momentum',o.vBlock*m+o.vCarrier*M,m*u+M*v)
                val('vBlock',max(m*u/(m+M),u-t*force/m))
            elif p.beltVelocity>0:val('vBlock',min(p.beltVelocity,u+t*force/m))
            else:
                a0=-g*sin(alpha)-force/m;boundary=p.beltVelocity/a0
                val('vBlock',min(t,boundary)*a0+max(0,t-boundary)*(a0+2*force/m))
                ok('heat path',o.relativeScratch+1e-10>=abs(o.relativeDisplacement))
        elif n==16:
            g=9.8;m=p.massA;M=p.massB;w=p.omega
            if p.mode=='conical-pendulum':
                L=p.pendulumLength;angle=acos(min(1,g/(w*w*L)))
                vector(coneAngleDeg=deg(angle),tensionN=m*g/cos(angle),rA=L*sin(angle),kineticEnergy=.5*m*(w*L*sin(angle))**2)
            else:
                u=p.radiusA;v=p.radiusB;A=m*u*w*w;B=M*v*w*w
                low=max(0,A-m*g*p.mu,B-M*g*p.mu);high=min(A+m*g*p.mu,B+M*g*p.mu)
                vector(staticTMin=low,staticTMax=high)
                close('rope length',hypot(o.xB-o.xA,o.yB-o.yA),u+v)
                close('rope velocity',(o.xB-o.xA)*(o.vxB-o.vxA)+(o.yB-o.yA)*(o.vyB-o.vyA),0,1e-6)
                if low<=high:
                    close('centripetal A',o.frictionAN+o.tensionN,A)
                    close('centripetal B',o.frictionBN+o.tensionN,B)
                    ok('static limits',low-1e-10<=o.tensionN<=high+1e-10)
                K=.5*(m*(o.vxA**2+o.vyA**2)+M*(o.vxB**2+o.vyB**2))
                close('work and heat',K+o.heat,.5*w*w*(m*u*u+M*v*v)+o.diskWork,1e-6)
        elif n==17:
            L=p.heightOrLength;u=p.driveSpeed;alpha=rad(p.initialAngleDeg)
            if p.mode=='rope-pull-boat':
                length=L/sin(alpha)-u*t;x=sqrt(length*length-L*L)
                val('xA',x);val('vAx',-u*length/x)
                val('accelBoatMag',u*u*L**2/x**3,1e-5)
                end=(L/sin(alpha)-L/sin(rad(80)))/u
            elif p.mode=='ladder-wall':
                y=L*sin(alpha)-u*t;x=sqrt(L*L-y*y)
                vector(yA=y,xB=x,vBx=u*y/x,vAy=-u)
                end=L*sin(alpha)/u
            elif p.mode=='wedge-rod':
                vector(xA=u*t,xB=.75*L,yB=(.25*L+u*t)*tan(alpha),vAx=u,vBy=u*tan(alpha))
                end=.75*L/u
            else:
                length=L/(2*cos(alpha));v=p.secondarySpeedRatio*u
                vector(ropeLength1M=length-u*t,ropeLength2M=length-v*t)
                for X,U in [(0,u),(L,v)]:
                    d=length-U*t
                    close('rope to '+str(X),hypot(X-o.xA,o.yA),d)
                    close('radial speed '+str(X),((X-o.xA)*o.vAx-o.yA*o.vAy)/d,U)
                end=(2*length-1.02*L)/(u+v)
            if o.terminal:close('event time',t,end,1e-9)
        elif n==18:
            W=p.mass*9.8;alpha=rad(p.baseAngleDeg);b=rad(o.angleDeg);T=o.force2
            ok('well posed',o.solutionDefined)
            if p.mode=='dead-knot-rotate':
                close('horizontal',T*cos(b),o.force1*sin(alpha),1e-10,0)
                close('vertical',T*sin(b)+o.force1*cos(alpha),W,1e-10,0)
                val('minPullForceN',W*sin(alpha))
            elif p.mode=='active-pulley-knot':
                vector(force1=W/(2*sin(b)),force2=W/(2*sin(b)))
            elif p.mode=='hemisphere-similar':
                vector(force1=W/cos(b),force2=W*tan(b))
            elif p.mode=='hemisphere-suspension':
                R=p.radiusM;H=R+p.anchorHeightM;l=hypot(R*sin(b),H-R*cos(b))
                vector(ropeLengthM=l,force1=W*R/H,force2=W*l/H)
                ok('exterior chord',H*cos(b)>=R)
            elif p.mode=='hinged-rod':
                val('rodAxialForceN',W*cos(b)/sin(alpha+b))
                close('hinge x',o.rodAxialForceN*cos(alpha),T*cos(b))
                close('hinge y',o.rodAxialForceN*sin(alpha)+T*sin(b),W)
            else:
                vector(reactionXN=T*cos(b),reactionYN=W-T*sin(b),supportMomentNm=p.rodLengthM*(W*cos(alpha)-T*sin(alpha+b)))
        elif n==19:
            def car(u,acc,delay):
                elapsed=max(0,t-delay);run=min(elapsed,-u/acc) if acc<0 else elapsed
                return u*min(t,delay)+u*run+acc*run**2/2,u+acc*run
            xa,va=car(p.vA0,p.aA,p.reactionTime);xb,vb=car(p.vB0,p.aB,0)
            vector(xA=xa,xB=p.xB0+xb,vA=va,vB=vb,deltaX=p.xB0+xb-xa,deltaV=va-vb)
            ok('no backward braking',min(o.vA,o.vB)>=-1e-10)
        elif n==20:
            g=p.gravityG;L=p.lengthL;m=p.massM;q=rad(p.initialAngleDeg);w=sqrt(g/L)
            K=.5*m*(o.omega*L)**2;U=m*g*L*(1-cos(o.thetaRad))
            vector(w0=w,kineticEnergy=K,potentialEnergy=U,tensionN=m*(g*cos(o.thetaRad)+o.omega**2*L))
            close('work balance',K+U+o.heatLostJ-o.driveWorkJ,m*g*L*(1-cos(q)))
            ok('heat sign',o.heatLostJ>=prev.heatLostJ-1e-10)
            if p.mode=='pendulum-compare':
                val('thetaLinearRad',q*cos(w*t))
                if q and t>1.85:ok('upward crossing reported',getattr(o,'upwardZeroCrossingTime',0)>0)
                if getattr(o,'upwardZeroCrossingTime',0)>0:
                    # 3/4 of complete nonlinear period via AGM; finite amplitude, no small-angle approximation.
                    x=1;y=cos(q/2)
                    for j in range(8):x,y=(x+y)/2,sqrt(x*y)
                    if t<3:val('upwardZeroCrossingTime',1.5*pi/w/x,1e-6)
                    if t>=5:val('measuredPeriod',2*pi/w/x,1e-6)
            if p.mode=='forced-resonance':
                den=hypot(w*w-p.driveOmega**2,2*p.dampingGamma*p.driveOmega)
                if den>1e-12:val('linearResponseAmplitude',p.driveAccelAmp/L/den)
                else:ok('no stationary peak',not o.linearResponseDefined)
        elif n==21:
            m=p.mass1;M=p.mass2;k=p.springK;F=p.externalForce;g=9.8*sin(rad(p.inclineDeg))
            x0=-p.initialComp;eq=(F-(m+M)*g)/k;cut=-m*F/(M*k);omega=sqrt(k/(m+M))
            val('gap',o.s2-o.s1)
            ok('unilateral contact',min(o.gap,o.normalForceN)>=-1e-10 and abs(o.gap*o.normalForceN)<1e-9)
            close('energy less work',.5*(m*o.v1**2+M*o.v2**2+k*o.s1**2)+g*(m*o.s1+M*o.s2)-F*(o.s2-x0),
                  .5*k*x0**2+g*(m+M)*x0,1e-7)
            if o.separated:
                ts=0 if x0>cut else acos((cut-eq)/(x0-eq))/omega
                xs=max(x0,cut);vs=omega*sqrt(max(0,(x0-eq)**2-(xs-eq)**2))
                vector(separationTime=ts,separationV=vs,separationS=xs)
                tau=t-ts;w=sqrt(k/m);x=-m*g/k
                vector(s1=x+(xs-x)*cos(w*tau)+vs*sin(w*tau)/w,s2=xs+vs*tau+.5*(F/M-g)*tau*tau)
                if o.terminal:ok('closing',o.gap<1e-9 and o.relativeVelocity<0)
            else:
                val('s1',eq+(x0-eq)*cos(omega*t));val('normalForceN',(-M*k*o.s1-m*F)/(m+M))
                if key=='spring-zero-tangent':ok('no false release',not o.terminal)
        elif n==22:
            R=p.radius;g=9.8;m=p.mass;outer=p.trackMode=='outer-dome'
            v=hypot(o.vx,o.vy);val('speed',v)
            close('energy',.5*m*v*v+m*g*o.y,.5*m*p.vLaunch**2+m*g*first.y,1e-6)
            if not o.derailed:
                close('circle',hypot(o.x,o.y),R)
                val('normalForceN',(-1 if outer else 1)*m*(v*v-g*o.y)/R,1e-6)
                if p.trackMode!='light-rod':ok('no adhesion',o.normalForceN>=-1e-7)
            else:
                tau=t-o.derailTime;angle=rad(o.derailAngleDeg);u=hypot(o.vx,o.vy+g*tau)
                vector(x=R*sin(angle)+o.vx*tau,y=R*cos(angle)+o.vy*tau+.5*g*tau*tau,normalForceN=0)
                if o.derailTime>0:close('release',u*u,g*R*cos(angle),1e-6)
        elif n==0:
            E=p.emf;r=p.internalR;R=p.sliderR;a1=p.r1;b=p.r2;C=p.capacitance
            if p.topology=='closed-power':
                if R+r==0:
                    val('solutionDefined',0);ok('no finite shorted ideal source',not o.solutionDefined and len(vars(o))==1)
                else:
                    I=E/(R+r);vector(totalCurrent=I,terminalVoltage=I*R,outputPower=I*I*R,efficiency=R/(r+R))
            elif p.topology=='rc-transient':
                charge=p.switchClosed;tau=C*(a1+(r if charge else 0));v=E*exp(-t/tau)
                if charge:v=E-v
                vector(capVoltage=v,capCurrent=((E if charge else 0)-v)*C/tau,capCharge=C*v,capacitorEnergy=.5*C*v*v)
            elif p.topology=='rc-bridge-charge':
                v=E/(1+r/(a1+b)+r/(R+b));dv=v*b*(1/(a1+b)-1/(R+b))
                vector(terminalVoltage=v,capVoltage=dv,capCharge=C*dv,totalCurrent=v/(a1+b)+v/(R+b))
            elif p.topology=='series-parallel-dynamic':
                d=R*b/(R+b);I=E/(r+a1+d)
                vector(totalCurrent=I,branchCurrent1=I*d/b,branchCurrent2=I*d/R,terminalVoltage=E-I*r)
            else:
                # Scalar bisection on the physical node instead of MNA/Newton.
                divider=p.topology=='divider-lamp';rs=r+(20-R if divider else R)
                def amps(V):
                    if not divider and p.switchClosed:return 1e-12*math.expm1(V/.026)
                    return .25*(V+1e-6)**(-.35)*V
                lo,hi=0,E
                for j in range(65):
                    u=(lo+hi)/2
                    if u+rs*(amps(u)+(u/R if divider else 0))>E:hi=u
                    else:lo=u
                I=(E-u)/rs
                vector(terminalVoltage=u,totalCurrent=I,outputPower=u*amps(u),sourceTerminalVoltage=E-I*r)
                if divider:
                    vector(lampCurrent=amps(u),branchCurrent1=u/R)
                    close('power budget',E*I,o.internalLoss+o.upperLoss+o.lowerLoss+o.outputPower)
        elif n==1:
            val('solverValid',1);k=p.stiffness;m=p.mass;x0=p.initialPos;u0=p.initialVel
            if p.template=='harmonic-custom':
                w=sqrt(k/m);vector(x=x0*cos(w*t),v=-w*x0*sin(w*t),energy=.5*k*x0*x0)
            elif p.template=='kepler-2d':
                r=hypot(o.x,o.y);ok('outside core',r>.2)
                close('angular momentum',m*(o.x*o.vy-o.y*o.vx),m*x0*u0,1e-6)
                close('Kepler energy',m*((o.vx*o.vx+o.vy*o.vy)/2-k/r),m*(u0*u0/2-k/x0),1e-6)
            else:
                pend=p.template=='lagrangian-pendulum';L=max(.3,.1*k)
                if not pend:ok('fixed ODE',p.exprText=='-(k * x + 2 * x^3) / m - gamma * v + A * cos(w * t)')
                # Independent explicit midpoint, Richardson extrapolated.
                def ode(N):
                    h=t/N;x,v=x0,u0
                    def f(x,v,t):
                        force=-9.8/L*sin(x) if pend else -(k*x+2*x**3)/m
                        return force-p.damping*v+p.driveAmp*cos(p.driveOmega*t)
                    for j in range(N):
                        z=x+h*v/2;y=v+h*f(x,v,j*h)/2
                        x,v=x+h*y,v+h*f(z,y,(j+.5)*h)
                    return x,v
                N=max(1,math.ceil(t*2400));coarse=ode(N);fine=ode(2*N)
                for field,A,B in zip(('theta','omega') if pend else ('x','v'),coarse,fine):val(field,(4*B-A)/3,2e-6)
        elif n==2:
            g=p.gravity;ratio=p.massRatio;K=o.kineticEnergy;U=o.potentialEnergy
            ok('available',not o.engineUnavailable)
            if p.scenario=='atwood-constrained':
                acc=g*(ratio-1)/(ratio+1)
                vector(primaryY=.1+acc*t*t/2,secondaryY=.1-acc*t*t/2,
                       primaryVy=acc*t,secondaryVy=-acc*t,constraintTensionN=g*2*ratio/(1+ratio))
                close('Atwood energy',K+U,first.kineticEnergy+first.potentialEnergy)
            elif p.scenario=='spring-oscillator':
                w=sqrt(p.springK)
                vector(primaryX=-.45+1.25*cos(w*t),primaryVx=-1.25*w*sin(w*t),springMechanicalEnergy=.5*p.springK*1.25**2)
            elif p.scenario=='newtons-cradle':
                # A terminal ball beyond the finite rail is intentional; never equate
                # the full 3 s kinetic energy to the pre-transfer kinetic energy.
                val('totalMomentumX',3,1e-4)
                if t>=.75:val('lastBallVx',3,1e-4)
                if t<=1.5:val('kineticEnergy',4.5,.002)
                close('rail and free flight total energy',K+U,first.kineticEnergy+first.potentialEnergy,.07)
                if hasattr(o,'railOffsetM'):
                    vector(railOffsetM=o.lastBallX-5,railClearanceM=o.lastBallX-5.24,mechanicalEnergyJ=K+U)
                    if o.railClearanceM>0:
                        if not post:post=(t,o)
                        h=t-post[0];j=post[1]
                        val('lastBallY',j.lastBallY+h*(j.lastBallVy-.5*g*h),.008)
                        val('lastBallVy',j.lastBallVy-g*h,.001)
            elif p.scenario=='incline-slide':
                ok('finite passive total',K+U<=first.kineticEnergy+first.potentialEnergy+.005)
                if t<=1:
                    angle=rad(p.inclineDeg);acc=g*(sin(angle)-p.friction*cos(angle))
                    val('primaryVx',acc*t*cos(angle),.01);val('sliderVy',-acc*t*sin(angle),.01)
            else:
                e=p.restitution;u=2.6
                if t<=1.5:val('totalMomentumX',u,1e-4)
                if .75<=t<=1.5:
                    val('primaryVx',u*(1-e*ratio)/(1+ratio),1e-4)
                    val('secondaryVx',u*(1+e)/(1+ratio),1e-4)
                if t>.75:val('kineticEnergy',.5*u*u*(1-ratio*(1-e*e)/(1+ratio)),1e-4)
            # Crucially includes samples outside the free, pre-wall, pre-impact windows.
            # Check raw snapshots rather than extrapolating conserved momentum beyond a wall.
            if not s.bodies:raise ValueError('missing rigid assembly')
            P=E=U0=0
            for raw in s.bodies:
                j=NS(**raw)
                P+=j.mass*j.vx
                I=j.mass*(.5*j.halfW**2 if j.shape=='ball' else (j.halfW**2+j.halfH**2)/3)
                E+=.5*(j.mass*(j.vx*j.vx+j.vy*j.vy)+I*raw.get('angularVelocity',0)**2)
                U0+=j.mass*g*(j.y+1.2)
            close('primary snapshot velocity',o.primaryVx,s.bodies[0]['vx'],1e-10)
            close('snapshots Px',o.totalMomentumX,P,1e-9)
            close('snapshots K',o.kineticEnergy,E,1e-9)
            close('snapshots U',o.potentialEnergy,U0+getattr(o,'springPotentialEnergy',0),1e-9)
            if p.scenario=='elastic-collision':
                close('horizontal impulse accounting',o.totalMomentumX,o.primaryVx+ratio*o.secondaryVx,1e-7)
        elif n==3:
            a=p.n1;b=p.n2;i=rad(o.incidentAngleDeg)
            def reflectance(a,b,theta,r):
                X=a*cos(theta);Y=b*cos(r);M=a*cos(r);N=b*cos(theta)
                return .5*(((X-Y)/(X+Y))**2+((M-N)/(M+N))**2)
            if p.sceneMode=='tir-interface':
                val('criticalAngleDeg',deg(asin(b/a)))
                if sin(i)*a>=b:R=1
                else:
                    r=asin(sin(i)*a/b);val('refractedAngleDeg',deg(r));R=reflectance(a,b,i,r)
                vector(interfaceReflectance=R,interfaceTransmittance=1-R)
            elif p.sceneMode=='parallel-slab':
                r=asin(sin(i)*b/a);R=reflectance(b,a,i,r)
                # The unpolarized input is not depolarized between surfaces.
                Ts=4*b*a*cos(i)*cos(r)/(b*cos(i)+a*cos(r))**2
                Tp=4*b*a*cos(i)*cos(r)/(a*cos(i)+b*cos(r))**2
                vector(refractedAngleDeg=deg(r),lateralShift=p.slabThickness*sin(i-r)/cos(r),slabDirectTransmittance=(Ts**2+Tp**2)/2)
            elif p.sceneMode=='thin-lens-imaging':
                u=p.objectDistanceM;f=p.focalLengthM;v=u*f/(u-f)
                vector(imageDistanceM=v,magnification=-v/u)
            elif p.sceneMode=='optical-fiber':
                limit=deg(asin(sqrt(a*a-b*b)))
                vector(criticalAngleDeg=deg(asin(b/a)),fiberAcceptanceDeg=limit,fiberGuided=int(o.incidentAngleDeg<=limit))
            elif p.sceneMode=='prism-dispersion':
                A=rad(p.prismApexDeg);r=asin(sin(i)/a)
                val('prismDeviationDeg',deg(i+asin(a*sin(A-r))-A))
            else:val('fringeSpacingMm',p.wavelengthNm*p.screenDistanceM/p.slitSeparationMm*.001)
        elif n==4:
            if p.mode=='double-pendulum':
                x=o.dpTheta1;y=o.dpTheta2;u=p.l1M*o.dpOmega1;v=p.l2M*o.dpOmega2
                M=p.m1Kg+p.m2Kg;m=p.m2Kg
                K=.5*M*u*u+.5*m*v*v+m*u*v*cos(x-y)
                loss=9.8*(M*p.l1M*(cos(x)-cos(rad(p.theta1Deg)))+m*p.l2M*(cos(y)-cos(rad(p.theta2Deg))))
                close('double pendulum',K,loss,1e-6)
                val('dpEnergyJ',K-9.8*(M*p.l1M*cos(x)+m*p.l2M*cos(y)))
            elif p.mode=='normal-modes':
                u=sqrt(p.springKw/p.m1Kg);v=sqrt((p.springKw+2*p.springKc)/p.m1Kg)
                for j,sgn in [(1,1),(2,-1)]:
                    val('x%dNm'%j,.4*(cos(u*t)+sgn*cos(v*t)),1e-5)
                    val('v%dNm'%j,-.4*(u*sin(u*t)+sgn*v*sin(v*t)),1e-4)
                val('normalEnergyJ',.5*.8**2*(p.springKw+p.springKc),5e-5)
            else:
                w=p.diskOmegaRadps;v=p.puckSpeedMps;r=t*v
                vector(rotX=r*cos(w*t),rotY=-r*sin(w*t),coriolisAccel=2*w*hypot(v,w*r),centrifugalAccel=w*w*r)
        elif n==5:
            c=.4;g=9.8;m=p.massKg;R=p.radiusM
            if p.scenario=='incline-race':
                angle=rad(p.inclineDeg);acc=g*sin(angle)/(1+c)
                vector(x=.5*acc*t*t,v=acc*t,omegaR=acc*t,frictionN=-c*m*acc,requiredStaticMu=c*tan(angle)/(1+c))
            else:
                u=p.v0Mps;w=p.omega0Radps*R;acc=p.muK*g
                end=(u-w)/(acc*(1+1/c));dt=min(end,t);v=u-dt*acc
                vector(v=v,omegaR=w+dt*acc/c,x=dt*(u+v)/2+v*(t-dt),angularMomentumContact=m*R*(u+c*w))
                close('friction heat',o.dissipatedEnergyJ+.5*m*(o.v**2+c*o.omegaR**2),.5*m*(u*u+c*w*w))
        elif n==13:
            E=p.emfVolts;r=p.rInternalOhm;V=p.rVoltmeterOhm
            if p.emfWiring=='voltmeter-across-source':vector(eFittedV=E*V/(V+r),rFittedOhm=r*V/(V+r))
            else:vector(eFittedV=E,rFittedOhm=r+p.rAmmeterOhm)
            val('rgMeasuredOhm',1/(1/p.rgTrueOhm+1/o.rSeriesR1Ohm))
            R=p.rheostatMaxOhm;f=p.rheostatTapFrac
            close('bulb KCL',(E-o.bulbVoltageV)/(R*(1-f)),o.bulbCurrentA+o.bulbVoltageV/(R*f))
            vector(vernierReadoutMm=round(p.targetVernierMm*int(p.vernierDivisions))/int(p.vernierDivisions),microReadoutMm=p.targetMicrometerMm)
        elif n==14:
            M=p.cartMassKg;g=9.8
            def A(m):return (g*(m+M*sin(rad(p.trackTiltDeg)))-p.frictionForceN)/(m+M)
            val('aTrueMps2',A(p.hangerMassKg))
            close('reading error',o.aDiffMeasuredMps2-o.aTrueMps2,o.diffErrorMps2)
            if not p.readingNoiseMm:
                val('aDiffMeasuredMps2',A(p.hangerMassKg))
                grid=[.02,.05,.1,.2,.35,.5] if p.scenario=='heavy-hanger-bend' else [i/100 for i in range(1,7)]
                X=[m*g for m in grid];Y=list(map(A,grid))
                slope=(6*sum(x*y for x,y in zip(X,Y))-sum(X)*sum(Y))/(6*sum(x*x for x in X)-sum(X)**2)
                intercept=(sum(Y)-slope*sum(X))/6
                vector(interceptFitA=intercept,interceptFitF=-intercept/slope)
        elif n==23:
            l=p.wavelengthNm*1e-9;ref=p.refractiveIndexN2
            val('t',0)
            if p.mode=='thin-film-wedge':
                slope=tan(rad(p.wedgeAngleDeg))
                h=max(0,.01*slope+{'flat':0,'bump':-4e-7,'pit':4e-7}[p.defectMode])
                val('centerIntensity',cos(2*pi*ref*h/l+int(p.halfWaveLoss)*pi/2)**2)
                if slope:val('fringeSpacingM',l/(2*ref*slope))
                else:ok('no finite spacing',not hasattr(o,'fringeSpacingM'))
            elif p.mode=='newtons-rings':
                h=l/((2 if p.halfWaveLoss else 4)*ref)
                vector(centerIntensity=float(not p.halfWaveLoss),firstDarkRadiusM=sqrt(h*(2*p.lensRadiusR-h)))
            else:
                w=p.slitWidthMicron;d=p.gratingPitchMicron;N=p.slitCountN
                valid=N==1 or w<=d;val('gratingValid',int(valid))
                if not valid:ok('no order for invalid grating',not hasattr(o,'centerIntensity'))
                elif N==1:ok('single slit',o.centerIntensity==1 and not hasattr(o,'firstOrderQ'))
                else:
                    orders=floor(d/(l*1e6)+1e-10);x=pi*w/d
                    missing=[k for k in range(1,orders+1) if abs(sin(k*x))<1e-8]
                    vector(firstOrderQ=l*1e6/d,firstOrderIntensity=(sin(x)/x)**2,
                           gratingMaxOrder=orders,missingOrderCount=len(missing),firstMissingOrder=missing[0])
        elif n==24:
            if p.mode=='kinetic-md-box':
                val('kineticEnergy',first.kineticEnergy,1e-7,1e-10)
                vector(temperatureProxy=o.rmsSpeed**2/2,particleCount=p.particleCountN+int(p.brownianPollen),gasCount=p.particleCountN)
                ok('moments and contacts',o.meanSpeed<=o.rmsSpeed and o.maxPenetration<1e-7 and o.collisions>=prev.collisions)
                if t:val('wallPressure',o.wallImpulseTotal/(40*t))
                else:ok('pressure absent at t0',not o.pressureMeasured and not hasattr(o,'wallPressure'))
            else:
                val('t',0)
                nR=p.molesN*8.31446261815324;A=p.tColdK;V=p.compressionRatioV2OverV1;P=p.rectPressureRatio
                if p.mode=='cycle-carnot' and p.tHotK<=A:
                    ok('invalid reservoirs',not o.cycleValid and not hasattr(o,'efficiencyPct'))
                else:
                    if p.mode=='cycle-carnot':
                        H=p.tHotK;W=nR*(H-A)*log(V);Q=nR*H*log(V)
                    else:
                        H=A*P*V;W=nR*A*(V-1)*(P-1);Q=nR*A*(1.5*(P-1)+2.5*P*(V-1))
                    vector(sumDuJ=0,qInJ=Q,qOutJ=Q-W,sumWJ=W,sumQJ=W,maxTemperatureK=H,
                           efficiencyPct=100*W/Q,carnotEfficiencyPct=100*(1-A/H))
        elif n==25:
            R=8.31446261815324;P0=101.325
            close('ideal gas',o.pressureKPa*o.volumeL,o.molesN*R*o.temperatureK)
            if p.mode=='stop-pin-cylinder':
                P=P0+9.8*p.pistonMassKg/(p.pistonAreaCm2*.1)
                nR=p.molesN*R;Tc=P*p.pinVolumeL/nR;V0=max(p.pinVolumeL,nR*p.initialTempK/P)
                u=p.heatingRateKPerS;T=p.initialTempK+math.copysign(min(u*t,abs(p.targetTempK-p.initialTempK)),p.targetTempK-p.initialTempK)
                V=max(p.pinVolumeL,nR*T/P)
                vector(temperatureK=T,volumeL=V,workByGasJ=P*(V-V0),criticalTempK=Tc)
                event=abs(Tc-p.initialTempK)/u
                if t>event+1e-9:val('lastEventTime',event,1e-7,0)
            elif p.mode=='mercury-tube-tilt':
                L=p.tubeLengthCm;H=p.mercuryCm;r=min(30,L-H-2);slope=sin(rad(p.tubeTiltDeg))/76
                h=o.mercuryColumnCm
                vector(referenceAirCm=r,pressureKPa=P0*(1+h*slope),airColumnCm=r/(1+h*slope),spilledMercuryCm=H-h,t=0)
                spill=(L-H)*(1+H*slope)<r;val('overflowed',int(spill))
                if spill:close('mercury reaches opening',h+o.airColumnCm,L)
                else:val('mercuryColumnCm',H)
            else:
                ratio=p.pumpDeltaVL/p.tankVolumeL;N=p.pumpStrokesK
                P=P0*((1+ratio)**(-N) if p.pumpDirection=='extract' else 1+ratio*N)
                vector(pressureKPa=P,completedStrokes=N,transferredMolesN=(P-P0)*p.tankVolumeL/(R*o.temperatureK),t=0)
        elif n==26:
            l=p.wavelengthCells*.05;c=p.waveSpeed;h=o.solverDt
            val('courantNumber',h*c/.05)
            ok('2D CFL',0<o.courantNumber<1/sqrt(2))
            valid=p.mode!='double-slit' or p.slitWidthCells<p.slitSepCells
            val('geometryValid',int(valid))
            if valid:
                vector(frequency=c/l,incidentWavelength=l,fieldTime=o.stepsRun*h,fieldLag=t-o.fieldTime,screenDistance=5.5)
                if p.mode=='refraction-prism':
                    vector(transmittedSpeed=c/p.refractiveIndexN,transmittedWavelength=l/p.refractiveIndexN)
                if t<o.averageStartTime:
                    ok('no premature mean',not o.screenAverageSamples and not hasattr(o,'centerScreenIntensity'))
                elif o.screenAverageSamples:
                    vector(screenAverageDuration=h*o.screenAverageSamples)
                    ok('screen sign and peak',0<=o.centerScreenIntensity<=o.peakScreenIntensity and o.peakScreenIntensity>0)
                else:ok('samples started',False)
            else:ok('no invalid field',o.stepsRun==0 and not hasattr(o,'maxAmplitude'))
        elif n==27:
            A=p.amplitude;f=p.frequency;l=p.wavelength;k=2*pi/l;w=2*pi*f;c=l*f;x=p.probeX;y=p.probeY
            val('waveSpeed',c)
            if p.mode=='transverse':
                direction=1 if p.direction=='right' else -1
                arg=w*t-direction*k*x
                if p.causalFront:
                    vector(arrivalTime=abs(x)/c,frontX=direction*c*t)
                    if t<abs(x)/c-1e-10:A=0
                if abs(t-abs(x)/c)>1e-10:
                    vector(probeY=A*sin(arg),probeVy=A*w*cos(arg),spatialSlope=-direction*A*k*cos(arg))
            elif p.mode=='standing':
                U=2*A*sin(k*x)
                vector(probeY=U*cos(w*t),probeVy=-w*U*sin(w*t),analyticalAmplitude=abs(U))
            elif p.mode=='interference':
                r1=hypot(x+p.sourceSeparation/2,y);r2=hypot(x-p.sourceSeparation/2,y);phase=rad(p.phaseDiffDeg)
                vector(r1=r1,r2=r2,signedPathDifference=r2-r1,pathDifference=abs(r2-r1))
                phases=[w*t-k*r+q for r,q in [(r1,0),(r2,phase)] if not p.causalFront or c*t>=r-1e-10]
                if min(abs(c*t-r1),abs(c*t-r2))>1e-10:
                    vector(activeCount=len(phases),probeY=A*sum(sin(q) for q in phases),probeVy=A*w*sum(cos(q) for q in phases))
            else:
                beta=p.sourceSpeedRatio;v=beta*c;dx=x+2
                vector(sourceX=-2+v*t,sourceSpeed=v)
                if beta>1:val('machAngleDeg',deg(asin(1/beta)))
                else:ok('no cone',not hasattr(o,'machAngleDeg'))
                # Independent delay polynomial in the positive travel time d=t-tau.
                D=dx-v*t;aa=c*c-v*v;bb=-2*v*D;cc=-(D*D+y*y)
                disc=bb*bb-4*aa*cc
                roots=[] if disc<0 else [(-bb+sgn*sqrt(disc))/(2*aa) for sgn in (1,-1)] if aa else [-cc/bb] if bb else []
                roots=[d for d in roots if -1e-10<=d<=t+1e-10]
                if abs(D)+abs(y)<1e-8:ok('singular probe',not o.probeSampleDefined)
                elif abs(disc)>1e-10:
                    val('arrivalCount',len(roots));Y=V=acc=0
                    for d in roots:
                        R=c*d;jac=1-beta*(D+v*d)/R;theta=w*(t-d)
                        Y+=A*sin(theta);V+=w*A*cos(theta)/jac
                        acc-=w*A*(w*sin(theta)/jac**2+cos(theta)*c*beta**2*y*y/R**3/jac**3)
                    vector(probeY=Y,probeVy=V,probeAy=acc)
                    if len(roots)==1:val('localFrequencyHz',f/abs(jac))
            if p.mode!='doppler' and o.probeSampleDefined:val('probeAy',-w*w*o.probeY)
        else:
            raise NotImplementedError(m)
        if out['checks']<=before:raise AssertionError('unmeasured sample')
        prev=o
    if out['failures']:out['verdict']='MISMATCH'
    else:out['verdict']='OBSERVED_LAWS_ONLY'
def assess(rows):
    global out
    results=[]
    for row in rows:
        out={'id':row['id'],'samples':len(row['samples']),'checks':0,'failures':0,'worst':{},'verdict':'UNVERIFIED'}
        try:monitor(row)
        except Exception as e:out['exception']=traceback.format_exc(limit=2)
        results.append(out)
    return results
if __name__=='__main__':
    raw=Path(sys.argv[1]).read_bytes();data=json.loads(raw)
    assert len(data['rows'])==len(expected)==194 and {r['id'] for r in data['rows']}==expected
    results=assess(data['rows']);statuses=Counter(r['verdict'] for r in results)
    print(statuses)
    controls=[]
    # Tamper one public reading, never engine state. Pre-declared fields take precedence.
    # Pick an actually observed numerical channel (not the pass/fail bit) per key.
    for result, row in zip(results,data['rows']):
        if result['verdict']!='OBSERVED_LAWS_ONLY':continue
        candidates=[k for k in result['worst'] if any(k in s['obs'] for s in row['samples'])]
        candidates=[k for k in candidates if k!='t'] or candidates
        if not candidates:continue
        field=candidates[0]
        sample=next(s for s in reversed(row['samples']) if field in s['obs'])
        was=sample['obs'][field];sample['obs'][field]=was+max(1,abs(was)*.1)
        changed=assess([row])[0]
        sample['obs'][field]=was
        controls.append([row['id'],field,sample['q'],changed['verdict']])
    print('single-channel tamper controls',Counter(x[-1] for x in controls))
    Path(sys.argv[2]).write_text(json.dumps(dict(source=data['source'],candidate=data['candidate'],
        trace=hashlib.sha256(raw).hexdigest(),program=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        tamper=controls,scope='Fixed presets: sampled observation laws only. Not L3, UI, hardware or signoff.',
        worstFormat='name: [max error / bound, time, actual, independent, bound]',status=statuses,rows=results),ensure_ascii=False))
    if statuses['OBSERVED_LAWS_ONLY']!=len(expected) or len(controls)!=len(expected) or any(c[-1]!='MISMATCH' for c in controls):raise SystemExit(1)
