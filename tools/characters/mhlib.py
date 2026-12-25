import numpy as np, json, os
from paths import MH as D
_b=np.load(D+'3dobjs/base.npz'); _t=np.load(D+'targets.npz')
BASE=_b['coord'].astype(np.float64); BUV=_b['texco']; BF=_b['fvert'].astype(int); BFUV=_b['fuvs'].astype(int)
_s=_b['fgstr'].tobytes().decode(); _i=list(_b['fgidx'])+[len(_s)]
GN=[_s[_i[k]:_i[k+1]] for k in range(len(_i)-1)]; FG=np.array([GN[g] for g in _b['group']])
def target(name,w,out):
    k='targets/'+name
    if k+'.index' not in _t.files: raise KeyError(name)
    out[_t[k+'.index']]+=_t[k+'.vector'].astype(np.float64)*1e-3*w
def human(race={'caucasian':1.},muscle=.75,weight=.5,height=.6,props=.6,extra={}):
    c=BASE.copy()
    for r,w in race.items(): target(f'macrodetails/{r}-male-young',w,c)
    m={'averagemuscle':1-abs(muscle-.5)*2 if muscle>=.5 else muscle*2,'maxmuscle':max(0,muscle*2-1),'minmuscle':max(0,1-muscle*2)}
    q={'averageweight':1-abs(weight-.5)*2,'maxweight':max(0,weight*2-1),'minweight':max(0,1-weight*2)}
    for a,x in m.items():
        for b,y in q.items():
            if x*y<=0: continue
            target(f'macrodetails/universal-male-young-{a}-{b}',x*y,c)
            h=(height-.5)*2
            if h: target(f'macrodetails/height/male-young-{a}-{b}-{"max" if h>0 else "min"}height',x*y*abs(h),c)
            if props: target(f'macrodetails/proportions/male-young-{a}-{b}-idealproportions',x*y*props,c)
    for k,w in extra.items():
        if '/?-' in k:
            for s in 'lr': target(k.replace('?',s),w,c)
        else: target(k,w,c)
    return c
def clo(path):
    """-> obj(npz) , bind"""
    z=np.load(path+'.npz'); lines=open(path+'.mhclo',encoding='utf8',errors='ignore').read().split('\n')
    sc={};V=[];mode=None;dele=[]
    for l in lines:
        p=l.split()
        if not p or p[0][0]=='#': continue
        if p[0] in('x_scale','y_scale','z_scale'): sc['xyz'.index(p[0][0])]=(int(p[1]),int(p[2]),float(p[3]));continue
        if p[0]=='verts': mode='v';continue
        if p[0]=='delete_verts': mode='d';continue
        if p[0][0].isalpha(): continue
        if mode=='v':
            if len(p)==1: V.append((int(p[0]),0,1,1,0,0,0,0,0))
            else: V.append(tuple(map(int,p[:3]))+tuple(map(float,p[3:9])) if len(p)>=9 else tuple(map(int,p[:3]))+tuple(map(float,p[3:6]))+(0,0,0))
        elif mode=='d':
            i=0
            while i<len(p):
                if i+2<len(p) and p[i+1]=='-': dele+=range(int(p[i]),int(p[i+2])+1); i+=3
                else: dele.append(int(p[i])); i+=1
    V=np.array(V);return dict(idx=V[:,:3].astype(int),w=V[:,3:6],off=V[:,6:9],scale=sc,dele=np.array(dele,int),F=z['fvert'].astype(int),FUV=z['fuvs'].astype(int),UV=z['texco'],coord=z['coord'])
def fit(c,k):
    s=np.ones(3)
    for a,(i,j,d) in k['scale'].items(): s[a]=abs(c[i,a]-c[j,a])/d
    return (c[k['idx']]*k['w'][:,:,None]).sum(1)+k['off']*s
# --- skeleton
RIG=json.load(open(D+'rigs/game_engine.mhskel')); DEF=json.load(open(D+'rigs/default.mhskel')); DW=json.load(open(D+'rigs/default_weights.mhw'))['weights']
def bones(c):
    J={k:c[v].mean(0) for k,v in RIG['joints'].items()}
    order=[];
    def add(n):
        if n in order: return
        p=RIG['bones'][n]['parent']
        if p: add(p)
        order.append(n)
    for n in RIG['bones']: add(n)
    return order,{n:J[RIG['bones'][n]['head']] for n in order},{n:J[RIG['bones'][n]['tail']] for n in order},{n:RIG['bones'][n]['parent'] for n in order}
def base_weights(order):
    ref={}
    for n in order:
        for r in (RIG['bones'][n].get('reference') or []): ref[r]=n
    def res(b):
        while b and b not in ref: b=DEF['bones'][b]['parent']
        return ref.get(b,'pelvis')
    W=np.zeros((len(BASE),len(order)))
    for b,l in DW.items():
        l=np.array(l)
        if len(l): np.add.at(W[:,order.index(res(b))],l[:,0].astype(int),l[:,1])
    s=W.sum(1,keepdims=True); W=np.where(s>0,W/np.maximum(s,1e-9),0); return W
def clo_weights(W,k):
    r=(W[k['idx']]*np.maximum(k['w'],0)[:,:,None]).sum(1); return r/np.maximum(r.sum(1,keepdims=True),1e-9)
def components(F,n):
    p=np.arange(n)
    while True:
        m=p[F].min(1); q=p.copy(); np.minimum.at(q,F.ravel(),np.repeat(m,F.shape[1])); 
        if (q==p).all(): return p
        p=q
