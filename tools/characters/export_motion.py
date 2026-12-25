import sys; from pack import *; from bvh import *; from paths import WORK,OUT
z=np.load(WORK+'f1.npz'); O=[str(x) for x in z['order']]; HD=dict(zip(O,z['head'])); PA={n:(O[p] if p>=0 else None) for n,p in zip(O,z['parent'])}
MAP=dict(pelvis='Hips',spine_01='LowerBack',spine_02='Spine',spine_03='Spine1',neck_01='Neck',head='Head')
for a,b in(('l','Left'),('r','Right')):
    MAP.update({f'clavicle_{a}':b+'Shoulder',f'upperarm_{a}':b+'Arm',f'lowerarm_{a}':b+'ForeArm',f'hand_{a}':b+'Hand',f'thigh_{a}':b+'UpLeg',f'calf_{a}':b+'Leg',f'foot_{a}':b+'Foot',f'ball_{a}':b+'ToeBase'})
B=[o for o in O if o in MAP]; CH_={'upperarm':'lowerarm','lowerarm':'hand','thigh':'calf','calf':'foot'}; SC={'upperarm':'ForeArm','lowerarm':'Hand','thigh':'Leg','calf':'Foot'}
def align(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);s=np.linalg.norm(v);
    return R.identity() if s<1e-8 else R.from_rotvec(v/s*np.arctan2(s,a@b))
LEG=HD['thigh_l'][1]-HD['ball_l'][1]
def retarget(n,step=4):
    b=load(n,step); X=b['X']; sc=LEG/(X['LeftUpLeg'][0][1]-X['LeftToeBase'][0][1]); W={}
    for t in B:
        s=MAP[t]; D=b['W'][s]*b['W'][s][0].inv(); base,_,side=t.rpartition('_'); A=R.identity()
        q=base if base in CH_ else ('lowerarm' if base=='hand' else None)
        if q:
            S='Left' if side=='l' else 'Right'; ms=MAP[f'{q}_{side}']
            A=align(HD[f'{CH_[q]}_{side}']-HD[f'{q}_{side}'], X[S+SC[q]][0]-X[ms][0])
        W[t]=D*A
    root=(X['Hips']-X['Hips'][0]*[1,0,1])*sc
    return dict(W={k:v[1:] for k,v in W.items()},root=root[1:],fps=b['fps'])
def fk(c):
    P={'Root':np.zeros((len(c['root']),3))}; P['pelvis']=c['root'].copy()
    for t in B[1:]:
        p=PA[t]; P[t]=P[p]+c['W'][p].apply(HD[t]-HD[p])
    return P
def yaw(c,a):
    r=R.from_rotvec([0,a,0]); c['W']={k:r*v for k,v in c['W'].items()}; c['root']=r.apply(c['root'])
def cut(c,a,b): c['W']={k:v[a:b] for k,v in c['W'].items()}; c['root']=c['root'][a:b]
def ground(c):
    P=fk(c); m=np.minimum(P['ball_l'][:,1],P['ball_r'][:,1]); c['root'][:,1]-=np.percentile(m,8)-HD['ball_l'][1]
def smooth(c,k=2):
    from scipy.ndimage import gaussian_filter1d as g
    c['root']=g(c['root'],k,axis=0,mode='nearest')
def mirror(c):
    M=np.diag([-1,1,1]); W={}
    for t,v in c['W'].items():
        s=t[:-2]+('_r' if t.endswith('_l') else '_l') if t[-2:] in('_l','_r') else t
        W[s]=R.from_matrix(M@v.as_matrix()@M)
    return dict(W=W,root=c['root']*[-1,1,1],fps=c['fps'])
def put(P,name,c,**kw):
    n=len(c['root']); Q=np.empty((n,len(B),4))
    for j,t in enumerate(B):
        p=PA[t]; l=c['W'][t] if p=='Root' else c['W'][p].inv()*c['W'][t]; Q[:,j]=l.as_quat()
    for f in range(1,n): s=np.sign((Q[f]*Q[f-1]).sum(1)); Q[f]*=np.where(s==0,1,s)[:,None]
    P.h['clips'][name]=dict(fps=round(c['fps'],3),n=n,q=P.add(np.round(Q*32767).astype(np.int16)),r=P.add(c['root'].astype(np.float32)),**kw)
if __name__=='__main__':
    P=Pack(); P.h['bones']=B; P.h['ref']=float(HD['pelvis'][1]); P.h['clips']={}
    for name,src,pre,post in (('kick_power','11_01',2.6,1.5),('kick_drive','10_06',2.7,1.25),('kick_place','10_05',2.35,1.05),('kick_short','10_02',1.7,1.6),('kick_fast','10_03',1.05,1.6)):
        c=retarget(src,2); f=c['fps']; X=fk(c); V=np.gradient(X['ball_r'],1/f,axis=0); k=int(np.linalg.norm(V,axis=1).argmax())
        # contact: first frame the foot passes the lowest-forward point before peak extension
        d=V[k]; yaw(c,-np.arctan2(d[0],d[2])); ground(c); X=fk(c); m=(X['ball_r'][k]+X['foot_r'][k])/2; ball=np.array([m[0]+.02,0,m[2]+.12])
        c['root']-=ball; a=max(0,int(k-pre*f)); b=min(len(c['root']),int(k+post*f)); cut(c,a,b); hit=(k-a)/f; X=fk(c); h=k-a
        print(name,'hit %.2f dur %.2f'%(hit,(b-a)/f),'start',c['root'][0].round(2),'foot@hit',X['ball_r'][h].round(2),'plant',X['ball_l'][h].round(2),'speed %.1f'%np.linalg.norm(V[k])); put(P,name,c,hit=round(hit,4))
    def simple(name,src,a,b,face=None,step=4,**kw):
        c=retarget(src,step); f=c['fps']; cut(c,int(a*f),int(b*f) if b else None); ground(c)
        fw=c['W']['pelvis'][0].apply([0,0,1]) if face!='travel' else c['root'][-1]-c['root'][0]
        yaw(c,-np.arctan2(fw[0],fw[2])); c['root']-=c['root'][0]*[1,0,1]; print(name,'%.2fs'%(len(c['root'])/f),'travel',(c['root'][-1]).round(2)); put(P,name,c,**kw); return c
    S=eval(open(sys.path[0]+'/clips.txt').read())
    for a in S: simple(*a)
    # one running stride that joins up with itself: the end is dissolved into what came just before the start
    c=retarget('16_45',4); f=c['fps']; a,L,m=int(.33*f),int(round(.70*f)),7; d=c['root'][a+L]-c['root'][a]; yaw(c,-np.arctan2(d[0],d[2])); ground(c); stride=float(np.linalg.norm((c['root'][a+L]-c['root'][a])[[0,2]]))
    W={k:[v[a+i] for i in range(L)] for k,v in c['W'].items()}; y=[c['root'][a+i][1] for i in range(L)]
    for i in range(L-m,L):
        w=(i-L+m+1)/(m+1); w=w*w*(3-2*w); y[i]=y[i]*(1-w)+c['root'][a+i-L][1]*w
        for k in W: W[k][i]=W[k][i]*R.from_rotvec((W[k][i].inv()*c['W'][k][a+i-L]).as_rotvec()*w)
    put(P,'run',dict(W={k:R.from_quat([q.as_quat() for q in v+v[:1]]) for k,v in W.items()},root=np.array([[0,h,0] for h in y+y[:1]]),fps=f),stride=round(stride,3)); print('run stride %.2f m in %.2f s'%(stride,L/f))
    import os
    P.save(sys.argv[1] if len(sys.argv)>1 else OUT+'motion.pack')
