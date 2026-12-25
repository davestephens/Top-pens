from PIL import Image,ImageFilter,ImageDraw
import numpy as np,os
from paths import MH as D,OUT,WORK; O=OUT+'players/'
from build_char import CH
def sv(im,n,q=84): im.save(O+n+'.webp',quality=q,method=6); print(n,im.size,os.path.getsize(O+n+'.webp')//1024,'KB')
for n in sorted({c['skin'] for c in CH.values()}): sv(Image.open(D+'skins/textures/'+n+'.png').convert('RGB'),n,80)
for n in sorted({c['hair'] for c in CH.values()}):
    im=Image.open(D+f'hair/{n}/{n}_diffuse.png').convert('RGBA').resize((1024,1024),Image.LANCZOS); a=np.array(im).astype(float); L=a[...,:3].mean(2); m=a[...,3]>40; L=np.clip(L/np.percentile(L[m],97),0,1)**.8*255
    from scipy.ndimage import distance_transform_edt as E
    idx=E(~m,return_distances=False,return_indices=True); L=L[idx[0],idx[1]]; sv(Image.fromarray(np.dstack([L,L,L,a[...,3]]).astype(np.uint8)),'hair_'+n,82)
for n in sorted({c['eyes'] for c in CH.values()}): sv(Image.open(D+f'eyes/materials/{n}_eye.png').convert('RGBA').resize((512,512),Image.LANCZOS),'eye_'+n,88)
for n in sorted({c['brow'] for c in CH.values()}): 
    f=[x for x in os.listdir(D+'eyebrows/'+n) if x.endswith('.png')][0]; sv(Image.open(D+f'eyebrows/{n}/{f}').convert('RGBA').resize((512,512)),'brow_'+n,85)
f=[x for x in os.listdir(D+'eyelashes/eyelashes01') if x.endswith('.png')][0]; sv(Image.open(D+'eyelashes/eyelashes01/'+f).convert('RGBA').resize((512,512)),'lash',85)
im=Image.open(D+'clothes/shoes06/shoes06_diffuse.png').convert('RGB').resize((1024,1024)); a=np.array(im).astype(float)
# neutralise colour to a tintable leather map: R=luminance, G=accent mask (white parts), B=sole mask; branding is painted out
L=a.mean(2); sat=a.max(2)-a.min(2); acc=np.clip((L-95)/60,0,1)*(sat<70)
yy,xx=np.mgrid[:1024,:1024]; logo=((xx-496)/38)**2+((yy-884+0)/26)**2<1; label=(xx>455)&(xx<580)&(yy>395)&(yy<478)
from scipy.ndimage import gaussian_filter as g
bl=g(L,14); L[logo]=bl[logo]*.9; acc[logo]=0
sv(Image.fromarray(np.dstack([L,acc*255,L]).astype(np.uint8)),'boot')
