"""Independent direct Lorentz ODE reference. Not the product Boris solver.
Requires scipy and numpy; SI, unit mass, q/m = 45 C/kg.
Only finite-time, idealized single-particle field checks are asserted.
"""
import numpy as np
from scipy.integrate import solve_ivp

def solve(mode, pitch):
    B0, L, throat, R0, q, qm = (3.0 if mode == "tokamak" else 2.5), 1.2, 1.5, 1.4, 2.5, 45.0
    speed = 2.2 if mode == "tokamak" else 2.0
    def field(pos):
        x,y,z=pos
        if mode == "mirror":
            return B0*np.array([-x*z/L**2,-y*z/L**2,1+z*z/L**2])
        R=np.hypot(x,y)
        er=np.array([x/R,y/R,0.])
        ephi=np.array([-y/R,x/R,0.])
        return B0*R0/R*ephi-B0*z/(q*R)*er+np.array([0.,0.,B0*(R-R0)/(q*R)])
    theta=np.deg2rad(pitch)
    vp,vt=speed*np.cos(theta),speed*np.sin(theta)
    if mode == "mirror":
        pos=np.array([.04,0.,0.]);vel=np.array([0.,vt,vp])
    else:
        pos=np.array([R0+.28,0.,0.])
        b=field(pos);b/=np.linalg.norm(b)
        er=np.array([1.,0.,0.])
        vel=vp*b+vt*(.7*er+np.sqrt(1-.7**2)*np.cross(er,b))
    def rhs(t,y):
        return np.r_[y[3:],qm*np.cross(y[3:],field(y[:3]))]
    def exit_wall(t,y):
        return (abs(y[2])-throat if mode=="mirror" else np.hypot(np.hypot(*y[:2])-R0,y[2])-.55)
    exit_wall.terminal=True
    exit_wall.direction=1
    def reflection(t,y):
        return np.dot(y[3:],field(y[:3]))
    sol=solve_ivp(rhs,(0,5),np.r_[pos,vel],rtol=1e-10,atol=1e-12,max_step=.001,events=[exit_wall,reflection])
    rho=np.hypot(np.hypot(sol.y[0],sol.y[1])-R0,sol.y[2])
    energy=.5*np.sum(sol.y[3:]**2,axis=0)
    mu=[]
    for pos,v in zip(sol.y[:3].T,sol.y[3:].T):
        B=field(pos);mag=np.linalg.norm(B)
        mu.append(.5*(np.dot(v,v)-(np.dot(v,B)/mag)**2)/mag)
    return dict(mode=mode,pitch=pitch,end=float(sol.t[-1]),exit=sol.t_events[0].tolist(),
      parallel_zero=sol.t_events[1].tolist(),peak_rho=float(rho.max()),
      max_mu_rel=float(np.max(np.abs(np.array(mu)/mu[0]-1))),
      max_rk45_energy_rel=float(np.max(np.abs(energy/energy[0]-1))))

if __name__=="__main__":
    import json
    print(json.dumps([solve("mirror",52),solve("mirror",22),solve("tokamak",45)],indent=2))
