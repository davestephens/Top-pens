import sys,bpy,numpy as np,time
from paths import WORK
from mhlib import *
from mathutils.kdtree import KDTree
CH={
 'f1':dict(race={'caucasian':1.},muscle=.74,weight=.42,cm=181,height=.50,hair='short04',skin='young_lightskinned_male_diffuse3',eyes='brown',brow='eyebrow010',
   extra={'head/head-oval':.4,'chin/chin-width-incr':.35,'nose/nose-hump-incr':.25,'nose/nose-scale-vert-incr':.2,'cheek/?-cheek-bones-incr':.5,'mouth/mouth-scale-horiz-incr':.2,'eyes/?-eye-scale-decr':.25,'eyebrows/eyebrows-trans-down':.35,'chin/chin-prominent-incr':.25,'head/head-fat-decr':.35}),
 'f2':dict(race={'african':1.},muscle=.8,weight=.42,cm=186,height=.53,hair='short01',skin='young_darkskinned_male_diffuse',eyes='brown',brow='eyebrow006',
   extra={'head/head-rectangular':.35,'chin/chin-bones-incr':.4,'nose/nose-volume-decr':.3,'cheek/?-cheek-bones-incr':.6,'eyes/?-eye-scale-decr':.2,'head/head-fat-decr':.4,'mouth/mouth-lowerlip-volume-decr':.3}),
 'f3':dict(race={'caucasian':.45,'asian':.35,'african':.2},muscle=.72,weight=.40,cm=177,height=.485,hair='short04',skin='young_lightskinned_male_diffuse2',eyes='brownlight',brow='eyebrow009',
   extra={'head/head-square':.35,'chin/chin-width-incr':.3,'nose/nose-width1-incr':.3,'eyebrows/eyebrows-angle-down':.3,'eyes/?-eye-scale-decr':.2,'head/head-fat-decr':.3,'chin/chin-cleft-incr':.4}),
 'k1':dict(race={'caucasian':.85,'african':.15},muscle=.78,weight=.47,cm=191,height=.56,hair='short04',skin='middleage_lightskinned_male_diffuse2',eyes='grey',brow='eyebrow001',keeper=1,
   extra={'head/head-rectangular':.5,'chin/chin-width-incr':.5,'nose/nose-hump-incr':.4,'eyebrows/eyebrows-trans-down':.4,'eyes/?-eye-scale-decr':.25,'cheek/?-cheek-bones-incr':.4,'head/head-fat-decr':.3}),
 'k2':dict(race={'african':.75,'caucasian':.25},muscle=.82,weight=.5,cm=194,height=.575,hair='short01',skin='middleage_darkskinned_male_diffuse',eyes='brown',brow='eyebrow006',keeper=1,
   extra={'head/head-oval':.4,'chin/chin-width-incr':.4,'nose/nose-volume-decr':.25,'eyes/?-eye-scale-decr':.2,'cheek/?-cheek-bones-incr':.5,'head/head-fat-decr':.25}),
}
def mkobj(name,v,F,FUV,UV,W=None,order=None):
    me=bpy.data.meshes.new(name); fs=[tuple(dict.fromkeys(f)) for f in F]
    me.from_pydata([tuple(x) for x in v],[],fs)
    if UV is not None:
        l=me.uv_layers.new(name='uv'); i=0
        for f,u in zip(F,FUV):
            seen={}
            for a,b in zip(f,u):
                if a not in seen: seen[a]=1; l.data[i].uv=UV[b]; i+=1
    ob=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(ob)
    if W is not None:
        for j,n in enumerate(order):
            idx=np.nonzero(W[:,j]>1e-3)[0]
            if len(idx):
                g=ob.vertex_groups.new(name=n)
                for i in idx: g.add([int(i)],float(W[i,j]),'REPLACE')
    return ob
def subset(F,FUV,keep):
    F=F[keep];FUV=FUV[keep];u,inv=np.unique(F,return_inverse=True);return u,inv.reshape(F.shape),FUV
def act(ob):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active=ob
def applymods(ob):
    act(ob)
    for m in list(ob.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
def co(ob):
    a=np.empty(len(ob.data.vertices)*3,np.float32); ob.data.vertices.foreach_get('co',a); return a.reshape(-1,3).astype(float)
def setco(ob,a): ob.data.vertices.foreach_set('co',a.astype(np.float32).ravel()); ob.data.update()
def sim(ob,pin,colliders,grow,frames,mass=.18,bend=.35,quality=7,cs=.004,gs=None):
    g=ob.vertex_groups.new(name='PIN')
    for i,w in enumerate(pin):
        if w>0: g.add([i],float(w),'REPLACE')
    m=ob.modifiers.new('cloth','CLOTH'); s=m.settings
    s.quality=quality; s.mass=mass; s.tension_stiffness=18; s.compression_stiffness=10; s.shear_stiffness=6; s.bending_stiffness=bend
    s.air_damping=2; s.vertex_group_mass='PIN'; s.pin_stiffness=1; s.shrink_min=-grow
    if gs is not None:
        h=ob.vertex_groups.new(name='SHR'); [h.add([i],float(w),'REPLACE') for i,w in enumerate(gs) if w>0]; s.vertex_group_shrink='SHR'; s.shrink_max=-grow; s.shrink_min=0
    c=m.collision_settings; c.collision_quality=4; c.distance_min=cs; c.use_self_collision=False
    m.point_cache.frame_start=1; m.point_cache.frame_end=frames
    bpy.context.scene.frame_end=frames
    for f in range(1,frames+1): bpy.context.scene.frame_set(f)
    dg=bpy.context.evaluated_depsgraph_get(); e=ob.evaluated_get(dg); a=np.empty(len(e.data.vertices)*3,np.float32); e.data.vertices.foreach_get('co',a)
    ob.modifiers.remove(m); 
    for n in('PIN','SHR'):
        if n in ob.vertex_groups: ob.vertex_groups.remove(ob.vertex_groups[n])
    setco(ob,a.reshape(-1,3)); bpy.context.scene.frame_set(1)
def collider(ob,t=.003):
    m=ob.modifiers.new('col','COLLISION'); ob.collision.thickness_outer=t; ob.collision.cloth_friction=8
def dump(ob,order):
    me=ob.data; me.calc_loop_triangles(); n=len(me.loop_triangles)
    tl=np.empty(n*3,np.int32); me.loop_triangles.foreach_get('loops',tl)
    lv=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',lv)
    uv=np.zeros((len(me.loops),2),np.float32)
    if me.uv_layers: a=np.empty(len(me.loops)*2,np.float32); me.uv_layers[0].data.foreach_get('uv',a); uv=a.reshape(-1,2)
    no=np.empty(len(me.vertices)*3,np.float32); me.vertex_normals.foreach_get('vector',no); no=no.reshape(-1,3)
    v=co(ob); W=np.zeros((len(v),len(order)),np.float32); gi={g.index:order.index(g.name) for g in ob.vertex_groups if g.name in order}
    for i,x in enumerate(me.vertices):
        for g in x.groups:
            if g.group in gi: W[i,gi[g.group]]=g.weight
    k=np.concatenate([lv[tl][:,None].astype(np.float64),np.round(uv[tl],5)],1); u,ix,inv=np.unique(k,axis=0,return_index=True,return_inverse=True)
    vi=u[:,0].astype(int); return dict(p=v[vi],n=no[vi],uv=u[:,1:],w=W[vi],i=inv.reshape(-1,3),vi=vi)
def build(name):
    t0=time.time(); C=CH[name]; keeper=C.get('keeper')
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.gravity=(0,-9.8,0)
    c=human(C['race'],C['muscle'],C['weight'],C['height'],.7,C['extra'])
    morphs={}
    order,H,T,P=bones(c); W=base_weights(order)
    shoes=clo(D+'clothes/shoes06/shoes06'); suit=clo(D+('clothes/male_casualsuit02/male_casualsuit02' if keeper else 'clothes/male_casualsuit04/male_casualsuit04'))
    sv=fit(c,shoes); g0=sv[:,1].min(); K=C['cm']/100/((c[:13380,1].max()-g0)*.1); print(name,'scale',round(K,3)); S=lambda a:(a-np.array([0,g0,0]))*.1*K
    cm=S(c); body=FG=='body'
    out={}
    # collider = full body
    u,F,FU=subset(BF,BFUV,body); bodyob=mkobj('body',cm[u],F,FU,BUV,W[u],order); 
    vn=np.empty(len(u)*3,np.float32); bodyob.data.vertex_normals.foreach_get('vector',vn); vn=vn.reshape(-1,3); BN=np.zeros_like(cm); BN[u]=vn
    collider(bodyob)
    sw=clo_weights(W,suit); s=S(fit(c,suit)); cc=components(suit['F'],len(s)); roots=np.unique(cc)
    top=[r for r in roots if s[cc==r][:,1].max()>s[:,1].max()-.05][0]; 
    knee=S(H['calf_l'][None])[0][1]; hip=S(H['thigh_l'][None])[0]; hem=knee+.105
    # ---- shorts from trousers
    keep=(cc[suit['F'][:,0]]!=top)&((s[suit['F']][:,:,1]).max(1)>hem)
    u,F,FU=subset(suit['F'],suit['FUV'],keep); v=s[u].copy()
    v[:,1]=np.maximum(v[:,1],hem)
    k=np.clip((hip[1]+.02-v[:,1])/(hip[1]-hem),0,1); ax=np.where(v[:,0]>0,1,-1)*(hip[0]+.015)
    v[:,0]=ax+(v[:,0]-ax)*(1+.34*k); v[:,2]=.008+(v[:,2]-.008)*(1+.30*k)
    # keep inner seams apart
    v[:,0]=np.where(k>.12,np.sign(v[:,0])*np.maximum(np.abs(v[:,0]),.006),v[:,0])
    sh=mkobj('shorts',v,F,FU,suit['UV'],sw[u],order)
    m=sh.modifiers.new('s','SUBSURF');m.levels=2;m.uv_smooth='PRESERVE_BOUNDARIES';applymods(sh)
    a=co(sh); y=a[:,1]; topy=y.max(); pin=np.clip((y-(topy-.05))/.03,0,1)
    sim(sh,pin,None,.05,34,bend=.5)
    # ---- shirt
    keep=cc[suit['F'][:,0]]==top; u,F,FU=subset(suit['F'],suit['FUV'],keep); v=s[u].copy()
    shj=S(H['upperarm_l'][None])[0]; elb=S(H['lowerarm_l'][None])[0]; wri=S(H['hand_l'][None])[0]; d=(elb-shj)/np.linalg.norm(elb-shj); L=np.linalg.norm(elb-shj)
    ymin=v[:,1].min(); w2=sw[u]; arm=sum(w2[:,order.index(n)] for n in order if n.startswith(('upperarm','lowerarm','hand')))
    lo=np.clip((shj[1]-.12-v[:,1])/(shj[1]-.12-ymin),0,1)*(1-np.clip(arm*1.5,0,1))
    v[:,1]-=lo*.045   # longer hem
    v[:,0]*=1+.10*lo*(1); v[:,2]=.02+(v[:,2]-.02)*(1+.16*lo)
    for sg in(1,-1):   # loosen (and extend) sleeves
        q=v*np.array([sg,1,1]); r=q-shj; t=r@d; m=(arm>.35)&(q[:,0]>0); 
        ext=np.clip(t/L,0,1.3); rad=r-np.outer(t,d); f=(1+(.16 if keeper else .30)*np.clip(t/L,0,1))
        q2=shj+np.outer(t+(0 if keeper else .20*L*np.clip(t/(.55*L),0,1)),d)+rad*f[:,None]
        b=np.clip((arm-.35)/.4,0,1)[:,None]*m[:,None]; v=np.where(m[:,None],(q*(1-b)+q2*b)*np.array([sg,1,1]),v)
    st=mkobj('shirt',v,F,FU,suit['UV'],sw[u],order)
    m=st.modifiers.new('s','SUBSURF');m.levels=2;m.uv_smooth='PRESERVE_BOUNDARIES';applymods(st)
    collider(sh,.004)
    a=co(st); y=a[:,1]; topy=y.max(); neck=np.clip((y-(topy-.055))/.04,0,1)
    if keeper:
        q=np.abs(a[:,0]); r=np.stack([q,a[:,1],a[:,2]],1)-wri; near=np.clip(1-(np.linalg.norm(r,axis=1)-.05)/.03,0,1)*(q>shj[0]); neck=np.maximum(neck,near*.9)
    sim(st,neck,None,.022 if keeper else .045,40,bend=.28,mass=.15)
    sh.modifiers.clear() if hasattr(sh.modifiers,'clear') else [sh.modifiers.remove(m) for m in list(sh.modifiers)]
    out['shirt']=dump(st,order); out['shorts']=dump(sh,order)
    # ---- socks from calf surface
    ank=S(H['foot_l'][None])[0]; yk=knee-.075; yb=ank[1]-.035
    fy=cm[BF][:,:,1]; hx=np.abs(cm[BF][:,:,0]); keep=body&(fy.min(1)<yk-.004)&(fy.min(1)>yb)&(hx.max(1)<.6)&(cm[BF][:,:,1].max(1)<yk+.12)
    u,F,FU=subset(BF,BFUV,keep); v=cm[u].copy(); v[:,1]=np.minimum(v[:,1],yk)
    cz=np.interp(v[:,1],[ank[1],knee],[ank[2],S(H['calf_l'][None])[0][2]]); cx=np.interp(v[:,1],[ank[1],knee],[ank[0],S(H['calf_l'][None])[0][0]])*np.sign(v[:,0])
    h=(v[:,1]-ank[1])/(knee-ank[1]); fr=np.clip((v[:,2]-cz)/.05,0,1); guard=np.clip(np.minimum((h-.12)/.12,(.86-h)/.10),0,1)*fr
    v+=BN[u]*(.0035+.0065*guard)[:,None]
    ang=np.arctan2(v[:,0]-cx,v[:,2]-cz); suv=np.stack([ang/(2*np.pi)+.5,h],1)
    fuv=[];UVs=[]
    for f in F:
        q=suv[f].copy()
        if q[:,0].max()-q[:,0].min()>.5: q[q[:,0]<.5,0]+=1
        fuv.append(range(len(UVs),len(UVs)+4)); UVs+=list(q)
    so=mkobj('socks',v,F,np.array(fuv),np.array(UVs),W[u],order); m=so.modifiers.new('s','SUBSURF');m.levels=1;applymods(so); out['socks']=dump(so,order)
    # ---- boots
    cb=components(shoes['F'],len(sv)); vs=S(sv); big=[r for r in np.unique(cb) if (cb==r).sum()>300]; keep=np.isin(cb[shoes['F'][:,0]],big)
    u,F,FU=subset(shoes['F'],shoes['FUV'],keep); bw=clo_weights(W,shoes)[u]
    out['boots']=dump(mkobj('boots',vs[u],F,FU,shoes['UV'],bw,order),order)
    # ---- gloves
    hj=[order.index(n) for n in order if n.startswith(('hand','thumb','index','middle','ring','pinky'))]; hw=W[:,hj].sum(1)
    hidehand=np.zeros(len(cm),bool)
    if keeper:
        arml=np.abs(cm-np.array([0,0,0])); al=np.stack([np.abs(cm[:,0]),cm[:,1],cm[:,2]],1); fd=(wri-elb)/np.linalg.norm(wri-elb); wd=(al-wri)@fd; armw=W[:,[order.index(n) for n in order if n.startswith('lowerarm')]].sum(1); near=(hw>.25)|((armw>.4)&(wd>-.05)&(wd<.03)); keep=body&near[BF].all(1); u,F,FU=subset(BF,BFUV,keep); v=cm[u]+BN[u]*(.0055+.002*(W[u][:,[order.index(n) for n in order if n.startswith('hand')]].sum(1)))[:,None]
        # cuff flares over sleeve
        cw=np.clip(-wd[u]/.05,0,1)[:,None]; v=v+BN[u]*(.006*np.clip(1-hw[u],0,1)[:,None]+cw*.007)
        gl=mkobj('gloves',v,F,FU,BUV,W[u],order); m=gl.modifiers.new('sm','SMOOTH');m.factor=.5;m.iterations=2; m=gl.modifiers.new('s','SUBSURF');m.levels=1; applymods(gl); a=co(gl); 
        out['gloves']=dump(gl,order); hidehand=hw>.5
    # ---- skin with hidden parts removed
    dele=np.zeros(len(cm),bool); dl=suit['dele']; dl=dl[dl<13380]; dele[dl]=1; dele&=(cm[:,1]>hem+.05)
    dele|=(cm[:,1]>hem+.05)&(cm[:,1]<hip[1]+.12)&(np.abs(cm[:,0])<.26)&(hw<.01)&(W[:,[order.index(n) for n in order if 'arm' in n]].sum(1)<.01)
    dele|=(cm[:,1]<yk-.02); dele|=hidehand
    if not keeper:  # arms must exist under loose sleeve
        ai=[order.index(n) for n in order if n.startswith(('upperarm','lowerarm'))]; dele&=~(W[:,ai].sum(1)>.6)
    keep=body&~dele[BF].any(1); u,F,FU=subset(BF,BFUV,keep); out['skin']=dump(mkobj('skin',cm[u],F,FU,BUV,W[u],order),order); out['skin']['src']=u[out['skin']['vi']]
    for key,path in(('hair','hair/%s/%s'%(C['hair'],)*1 if 0 else 'hair/'+C['hair']+'/'+C['hair']),('eyes','eyes/high-poly/high-poly'),('brows','eyebrows/'+C['brow']+'/'+C['brow']),('lashes','eyelashes/eyelashes01/eyelashes01'),('teeth','teeth/teeth_base/teeth_base')):
        k=clo(D+path); out[key]=dump(mkobj(key,S(fit(c,k)),k['F'],k['FUV'],k['UV'],clo_weights(W,k),order),order)
    # ---- face morphs
    race=max(C['race'],key=C['race'].get)
    def ex(d):
        z=np.zeros_like(c)
        for n,w in d.items(): target('expression/units/%s/%s'%(race,n),w,z)
        return z
    EX=dict(shout=ex({'mouth-open':1.0,'mouth-corner-puller':.45,'eyebrows-left-up':.25,'eyebrows-right-up':.25,'eye-left-slit':.4,'eye-right-slit':.4}),grit=ex({'mouth-compression':.5,'mouth-retraction':.7,'eyebrows-left-down':1.,'eyebrows-right-down':1.,'eye-left-slit':.5,'eye-right-slit':.5}),sad=ex({'mouth-depression':.8,'mouth-open':.25,'eyebrows-left-inner-up':1.,'eyebrows-right-inner-up':1.}),blink=ex({'eye-left-closure':1.,'eye-right-closure':1.}))
    PTH=dict(brows='eyebrows/'+C['brow']+'/'+C['brow'],lashes='eyelashes/eyelashes01/eyelashes01',teeth='teeth/teeth_base/teeth_base')
    for m,z in EX.items():
        out['skin']['m_'+m]=z[out['skin']['src']]*.1*K
        for key,path in PTH.items():
            kk=clo(D+path); out[key]['m_'+m]=((fit(c+z,kk)-fit(c,kk))*.1*K)[out[key]['vi']]
    np.savez(WORK+name+'.npz',order=np.array(order),head=np.array([S(H[n][None])[0] for n in order]),tail=np.array([S(T[n][None])[0] for n in order]),parent=np.array([order.index(P[n]) if P[n] else -1 for n in order]),
        **{k+'_'+a:b for k,o in out.items() for a,b in o.items()})
    print(name,'%.1fs'%(time.time()-t0),{k:(len(o['p']),len(o['i'])) for k,o in out.items()},flush=True)
if __name__=='__main__':
    for n in sys.argv[1:]: build(n)
