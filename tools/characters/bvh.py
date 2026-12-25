import numpy as np
from scipy.spatial.transform import Rotation as R
from paths import CMU as P
def path(n): s=n.split('_')[0]; return P+'%03d/%s.bvh'%(int(s),n)
def load(n,step=4):
    L=open(path(n)).read().split('\n'); J=[];st=[];ch=0;i=0
    while not L[i].startswith('MOTION'):
        p=L[i].split()
        if p and p[0] in('ROOT','JOINT'): J.append(dict(n=p[1],par=st[-1] if st else -1,c=None)); st.append(len(J)-1)
        elif p and p[0]=='End': st.append(-9)
        elif p and p[0]=='OFFSET':
            if st[-1]==-9: J[st[-2]]['end']=np.array(p[1:],float)
            else: J[st[-1]]['o']=np.array(p[1:],float)
        elif p and p[0]=='CHANNELS': J[st[-1]]['c']=(ch,p[2:]); ch+=int(p[1])
        elif p and p[0]=='}': st.pop()
        i+=1
    ft=float(L[i+2].split()[2]); M=np.array([l.split() for l in L[i+3:] if l.strip()],float)
    M=np.concatenate([M[:1],M[1::step]]); n_=len(M); fps=1/(ft*step)
    W=[];X=[]
    for j in J:
        a,c=j['c']; rc=[k for k,x in enumerate(c) if 'rot' in x]; ax=''.join(c[k][0] for k in rc)
        r=R.from_euler(ax.upper(),M[:,[a+k for k in rc]],degrees=True)
        if j['par']<0: W.append(r); X.append(M[:,a:a+3].copy())
        else: W.append(W[j['par']]*r); X.append(X[j['par']]+W[j['par']].apply(j['o']))
    N=[j['n'] for j in J]
    return dict(names=N,W=dict(zip(N,W)),X=dict(zip(N,X)),fps=fps,n=n_,J=J)
