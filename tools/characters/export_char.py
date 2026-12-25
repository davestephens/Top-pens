import sys; from pack import *; from paths import MH,WORK,OUT
def export(n,out):
    z=np.load(WORK+n+'.npz'); P=Pack(); order=[str(x) for x in z['order']]
    P.h['bones']=[[order[i],int(z['parent'][i]),*np.round(z['head'][i],5).tolist()] for i in range(len(order))]; P.h['tails']=np.round(z['tail'],5).tolist(); P.h['m']={}
    z=dict(z); order_=order
    from scipy.spatial import cKDTree
    sp,sw,hp=z['shirt_p'],z['shirt_w'].copy(),z['shorts_p']; arm=sum(sw[:,order.index(b)] for b in order if b.startswith(('upperarm','lowerarm','hand')))
    hem=sp[arm<.1][:,1].min(); d,j=cKDTree(hp).query(sp); f=np.clip((hem+.24-sp[:,1])/.17,0,1)*(arm<.15); f=f*f*(3-2*f)
    # average a few neighbours so the hem follows the shorts without steps
    _,jj=cKDTree(hp).query(sp,k=12); near=z['shorts_w'][jj].mean(1); z['shirt_w']=sw*(1-f[:,None])+near*f[:,None]
    z['shirt_p']=sp+z['shirt_n']*(.006*f*(arm<.1))[:,None]
    fi=z['shorts_i']; z['shorts_i']=fi[(hp[fi][:,:,1].min(1)<hem+.045)]
    # Around the neck the collar and the skin under it must move as one, whatever the arms do. Raising an arm used to
    # drag the collar open, because each had its own idea of how much the shoulder pulled.
    hd=dict(zip(order,z['head'])); ease=lambda v,a,b:(lambda q:q*q*(3-2*q))(np.clip((v-a)/(b-a),0,1))
    for k_ in ('shirt','skin'):
        p_,w_=z[k_+'_p'],z[k_+'_w'].copy(); high=ease(p_[:,1],hd['upperarm_l'][1]-.10,hd['upperarm_l'][1]-.02)
        for s_ in 'lr':
            g=1 if s_=='l' else -1; a_,c_=order.index('upperarm_'+s_),order.index('clavicle_'+s_); cut=w_[:,a_]*high*(1-ease(g*p_[:,0],.085,.165)); w_[:,a_]-=cut; w_[:,c_]+=cut
        z[k_+'_w']=w_
    d_,j_=cKDTree(z['shirt_p']).query(z['skin_p'],k=6); f_=(1-ease(d_[:,0],.014,.045))*(np.abs(z['skin_p'][:,0])<.19)*(z['skin_p'][:,1]>hd['upperarm_l'][1]-.12)
    r_=1/(d_+.002); r_/=r_.sum(1,keepdims=True); z['skin_w']=z['skin_w']*(1-f_[:,None])+(z['shirt_w'][j_]*r_[:,:,None]).sum(1)*f_[:,None]; z['skin_p']=z['skin_p']-z['skin_n']*(.004*f_*(d_[:,0]<.02))[:,None]
    # drop the transparent cornea shell, and skin that is always under a sleeve
    ei=z['eyes_i']; eu=z['eyes_uv']; z['eyes_i']=ei[~((eu[ei][:,:,0].min(1)>.86)&(eu[ei][:,:,1].max(1)<.14))]
    hd=dict(zip(order,z['head'])); si=z['skin_i']; p0=z['skin_p']; kill=np.zeros(len(p0),bool); wt=z['skin_w']
    for s_ in 'lr':
        a_,b_=hd['upperarm_'+s_],hd['lowerarm_'+s_]; L_=np.linalg.norm(b_-a_); t_=(p0-a_)@((b_-a_)/L_)/L_; near_=np.abs(p0[:,0])>abs(a_[0])-.05
        kill|=near_&(np.sign(p0[:,0])==np.sign(a_[0]))&(t_<(.42 if n[0]=='f' else .9))&(p0[:,1]>hd['pelvis'][1]+.1)&(p0[:,1]<a_[1]+.07)
    z['skin_i']=si[~kill[si].any(1)]
    t=z['teeth_p']; c0=t.mean(0); z['teeth_p']=(t-c0)*[.86,.94,.92]+c0-[0,0,.004]
    for k in ['skin','shirt','shorts','socks','boots','gloves','hair','eyes','brows','lashes','teeth']:
        if k+'_p' not in z: continue
        p=z[k+'_p'];w=z[k+'_w'];i=z[k+'_i'].copy();uv=z[k+'_uv'];no=z[k+'_n']
        # cache-friendlier order: sort verts by first use
        fl=i.ravel();_,first=np.unique(fl,return_index=True);perm=fl[np.sort(first)];inv=np.zeros(len(p),int);inv[perm]=np.arange(len(perm));i=inv[i];p=p[perm];w=w[perm];uv=uv[perm];no=no[perm]
        lo=p.min(0);sc=(p.max(0)-lo).max()/65535
        ix=np.argsort(-w,axis=1)[:,:4];ww=np.take_along_axis(w,ix,1);ww/=np.maximum(ww.sum(1,keepdims=True),1e-9);q=np.round(ww*255);q[:,0]+=255-q.sum(1)
        ul=uv.min(0);us=np.maximum(uv.max(0)-ul,1e-6)/65535
        P.h['m'][k]=dict(lo=lo.tolist(),sc=float(sc),ul=ul.tolist(),us=us.tolist(),p=P.add(np.round((p-lo)/sc).astype(np.uint16)),nr=P.add(np.round(no/np.maximum(np.linalg.norm(no,axis=1,keepdims=True),1e-9)*127).astype(np.int8)),
            uv=P.add(np.round((uv-ul)/us).astype(np.uint16)),si=P.add(ix.astype(np.uint8)),sw=P.add(q.astype(np.uint8)),i=P.add(i.ravel().astype(np.uint16)))
        if k=='skin':
            from PIL import Image; from build_char import CH
            nm=CH[n]['hair']; A=np.array(Image.open(MH+'hair/%s/%s_diffuse.png'%(nm,nm)).convert('RGBA'))[...,3]; H_,W_=A.shape; hi=z['hair_i']; b=np.random.default_rng(1).dirichlet([1,1,1],14)
            hp_=np.einsum('sb,tbc->tsc',b,z['hair_p'][hi]).reshape(-1,3); hu=np.einsum('sb,tbc->tsc',b,z['hair_uv'][hi]).reshape(-1,2); ok=A[np.clip(((1-hu[:,1])*H_).astype(int),0,H_-1),np.clip((hu[:,0]*W_).astype(int),0,W_-1)]>120
            d_,_j=cKDTree(hp_[ok]).query(z['skin_p'][perm]); P.h['m'][k]['scalp']=P.add(np.round(np.clip(1-(d_-.006)/.012,0,1)*255).astype(np.uint8)); print('scalp',(d_<.01).sum())
        mo={}
        for m in('shout','grit','sad','blink'):
            if k+'_m_'+m in z:
                d=z[k+'_m_'+m][perm]; a=max(np.abs(d).max(),1e-6)
                nz=np.nonzero(np.abs(d).max(1)>2e-5)[0]
                if len(nz): mo[m]=dict(s=float(a/32767),i=P.add(nz.astype(np.uint16)),d=P.add(np.round(d[nz]/a*32767).astype(np.int16)))
        if mo: P.h['m'][k]['mo']=mo
        if k in('shirt','shorts'):
            vi=z[k+'_vi'][perm]; T=vi[i]; from collections import Counter
            E=Counter(); D={}
            for t,tt in zip(T,i):
                for a,b in((0,1),(1,2),(2,0)): q=(min(t[a],t[b]),max(t[a],t[b])); E[q]+=1; D[q]=(tt[a],tt[b])
            seg=[D[q] for q,c in E.items() if c==1]; P.h['m'][k]['edge']=[[round(float(uv[a,0]),4),round(float(uv[a,1]),4),round(float(uv[b,0]),4),round(float(uv[b,1]),4)] for a,b in seg]
    P.save(out)
import os; O=OUT+'players/'; os.makedirs(O,exist_ok=True)
for n in sys.argv[1:]: export(n,O+n+'.pack')
