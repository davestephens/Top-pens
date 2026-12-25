import numpy as np, json, gzip
class Pack:
    def __init__(s): s.h={}; s.b=[]; s.n=0
    def add(s,a):
        a=np.ascontiguousarray(a); d=a.tobytes(); o=s.n; s.b.append(d); s.n+=len(d); pad=-s.n%4; s.b.append(b'\0'*pad); s.n+=pad
        return dict(o=o,n=int(a.size),t=str(a.dtype))
    def save(s,f):
        h=json.dumps(s.h,separators=(',',':')).encode(); h+=b' '*(-len(h)%4)
        d=np.uint32(len(h)).tobytes()+h+b''.join(s.b); z=gzip.compress(d,9); open(f,'wb').write(z); print(f,len(d)//1024,'KB ->',len(z)//1024,'KB')
