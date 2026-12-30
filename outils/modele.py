import numpy as np, trimesh, json, struct, glob, os
from scipy.spatial.transform import Rotation as R, Slerp
rng=np.random.default_rng(7); V=lambda *a:np.array(a,float); nz=lambda v:v/np.linalg.norm(v)
# ---- articulations (noms CMU, longueurs perso)
dl=nz(V(2.5,-6.87,0)); dr=dl*[-1,1,1]
J={}
def j(n,p,o):J[n]=(p,np.array(o,float))
j('Hips',None,(0,0,0))
for s,S,d in(('Left',1,dl),('Right',-1,dr)):
    j(s+'UpLeg','Hips',(.092*S,-.07,.01));j(s+'Leg',s+'UpLeg',d*.46);j(s+'Foot',s+'Leg',d*.45);j(s+'ToeBase',s+'Foot',nz(V(.2*S,-.59,1.64))*.15)
j('LowerBack','Hips',(0,0,0));j('Spine','LowerBack',(0,.17,-.01));j('Spine1','Spine',(0,.19,0));j('Neck','Spine1',(0,.03,-.01));j('Neck1','Neck',(0,.075,.01));j('Head','Neck1',(0,.07,.005))
for s,S in(('Left',1),('Right',-1)):
    j(s+'Shoulder','Spine1',(0,0,0));j(s+'Arm',s+'Shoulder',(.19*S,.035,.0));j(s+'ForeArm',s+'Arm',(.35*S,0,0));j(s+'Hand',s+'ForeArm',(.34*S,0,0))
W={}
for n,(p,o) in J.items():W[n]=o+(W[p] if p else 0)
M={n:[] for n in J}
def put(n,m,dark=None,jit=.0035):
    m=m.copy();m.vertices=m.vertices+rng.normal(0,jit,m.vertices.shape)
    M[n].append((m,np.zeros(len(m.faces),bool) if dark is None else dark))
hull=lambda p:trimesh.convex.convex_hull(np.array(p,float))
def loft(a,b,prof,n=5,flat=1.,hint=V(0,0,1),tw=None):
    a=np.array(a,float);b=np.array(b,float);d=nz(b-a);x=nz(np.cross(d,hint));z=np.cross(x,d);P=[];ph=rng.uniform(0,6) if tw is None else tw
    for t,r in prof:
        c=a+(b-a)*t
        for k in range(n):
            an=ph+k*2*np.pi/n;P.append(c+x*np.cos(an)*r+z*np.sin(an)*r*flat)
    F=[];m=len(prof)
    for i in range(m-1):
        for k in range(n):
            q=[i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k];F+=[[q[0],q[1],q[2]],[q[0],q[2],q[3]]]
    P+=[a+(b-a)*prof[0][0],a+(b-a)*prof[-1][0]];A=len(P)-2
    for k in range(n):F+=[[A,(k+1)%n,k],[A+1,(m-1)*n+k,(m-1)*n+(k+1)%n]]
    t=trimesh.Trimesh(P,F,process=False);
    if t.volume<0:t.invert()
    return t
def path(pts,rs,**k):
    for i in range(len(pts)-1):yield loft(pts[i],pts[i+1],[(-.06,rs[i]),(1.06,rs[i+1])],**k)
# ---- crâne
H=W['Head'];mir=lambda L:[V(*p) for p in L]+[V(-p[0],*p[1:]) for p in L]
cr=hull(mir([(.03,.225,-.02),(.055,.21,.03),(.062,.2,-.07),(.076,.15,.035),(.083,.14,-.05),(.05,.15,-.13),(.066,.09,-.115),(.07,.07,-.03),(.066,.095,.075),(.03,.165,.088),(.035,.1,.1),(.035,.04,-.08),(.058,.075,.06)]))
fa=hull(mir([(.062,.085,.07),(.066,.055,.055),(.052,.04,.075),(.034,.005,.088),(.02,.004,.104),(.022,.095,.106),(.045,.09,.09),(.036,.01,.03),(.045,.07,.0)]))
sk=trimesh.boolean.union([cr,fa],engine='manifold')
cut=[]
for S,g in((1,1.),(-1,1.1)):
    cut.append(hull([(S*.013,.083,.14),(S*.056*g,.094,.14),(S*.06*g,.068,.14),(S*.036,.052,.14),(S*.014,.062,.14),(S*.02,.08,.04),(S*.048,.086,.035),(S*.048,.068,.035),(S*.03,.06,.04)]))
cut.append(hull([(0,.056,.14),(.014,.03,.14),(-.015,.028,.14),(0,.05,.07),(.01,.03,.07),(-.01,.03,.07)]))
sk=trimesh.boolean.difference([sk]+cut,engine='manifold')
dk=np.zeros(len(sk.faces),bool)
for c in cut:
    c2=c.copy();c2.vertices=c2.centroid+(c2.vertices-c2.centroid)*1.01;pt=sk.triangles_center-sk.face_normals*0
    n=c2.face_normals;o=c2.triangles_center;dd=np.max((pt[:,None,:]-o[None])@np.eye(3)*n[None],axis=1).max(1) if 0 else np.einsum('ijk,jk->ij',pt[:,None,:]-o[None],n).max(1);dk|=dd<.0008
sk.vertices+=H+V(0,-.02,0);put('Head',sk,dk,0)
def bx(c,s,rz=0):
    m=trimesh.creation.box(s);m.apply_transform(trimesh.transformations.rotation_matrix(rz,[0,0,1]));m.apply_translation(c);return m
for row,(y,n,hh) in enumerate(((-.004,7,.022),(-.029,6,.02))):
    for i in range(n):
        u=(i-(n-1)/2)/((n-1)/2);x=u*.034;put('Head',bx(H+V(x,y-.02+.012*u*u,.098-.03*u*u),(.0088,hh*rng.uniform(.8,1.1),.012),rng.normal(0,.09)),jit=.0008)
jaw=[V(.05,.045,.0),V(.05,-.012,.012),V(.03,-.05,.085),V(0,-.054,.095)];jaw+= [p*[-1,1,1] for p in jaw[-2::-1]]
for m in path([H+p+V(0,-.02,0) for p in jaw],[.011,.015,.015,.016,.015,.015,.011],n=4):put('Head',m,jit=.002)
# ---- cou et colonne
def vert(n,c,s,sp=.03):
    put(n,loft(c+V(0,-s*.55,0),c+V(0,s*.55,0),[(0,s),(.5,s*.82),(1,s*.97)],n=6));put(n,hull([c+V(.006,.008,-s*.6),c+V(-.006,.008,-s*.6),c+V(.005,-.012,-s*.6),c+V(-.005,-.012,-s*.6),c+V(0,-.014,-s-sp)]))
for n,y in(('Neck',.02),('Neck',.055),('Neck1',.02),('Neck1',.055)):vert(n,W[n]+V(0,y-.0,-.012),.021,.015)
for n,y in(('LowerBack',.045),('LowerBack',.095),('LowerBack',.145),('Spine',.025),('Spine',.072)):vert(n,W[n]+V(rng.normal(0,.003),y,-.01),.033,.03)
S1=W['Spine1']
for k in range(5):vert('Spine1',S1+V(0,-.055+.04*k-.03,-.045+.01*(k-2)**2*.4),.028,.03)
# ---- cage : peu de côtes, massives, pas droites
yt=[.02,-.03,-.082,-.134,-.18];wd=[.088,.12,.136,.134,.112];fz=[.075,.098,.11,.105,.075]
for i in range(5):
    for S in(1,-1):
        w=wd[i]*(1+rng.normal(0,.03));y=yt[i]+rng.normal(0,.005);dp=.05+.012*i
        P=[V(.018*S,y+.015,-.06),V(w*.72*S,y+.012,-.085),V(w*S,y-.012,-.02),V(w*.93*S,y-dp*.7,.045),V(w*.52*S,y-dp,fz[i]-.005)]
        if i<4:P.append(V(.016*S,y-dp+(.012 if i<2 else .03),fz[i]+.008))
        for m in path([S1+p for p in P],[.011,.0135,.0145,.0145,.013,.012],n=5):put('Spine1',m,jit=.002)
put('Spine1',hull([S1+V(*p) for p in[(.03,.012,.066),(-.028,.014,.066),(.03,.005,.08),(-.03,.006,.08),(.018,-.05,.098),(-.018,-.05,.098),(.014,-.05,.082),(-.014,-.05,.082),(.004,-.165,.115),(-.006,-.16,.115),(.0,-.16,.1)]]))
# ---- épaules : clavicules + pointes discrètes
for s,S,g in(('Left',1,1.),('Right',-1,1.12)):
    A=W[s+'Arm'];n=s+'Shoulder'
    for m in path([S1+V(.022*S,.01,.07),S1+V(.1*S,.045,.055),A+V(-.012*S,.03,.0)],[.012,.0105,.013]):put(n,m)
    put(n,hull([A+V(*p)*[S,1,1] for p in[(-.09,.02,-.075),(-.085,-.15,-.088),(-.03,.0,-.05),(-.07,.03,-.06),(-.085,-.145,-.075),(-.02,-.03,-.055)]]))
    put(n,hull([A+V(*p)*[S,1,1] for p in[(-.055,.03,-.04),(-.05,.03,.025),(.035,.022,-.03),(.035,.02,.025),(.0,.046,-.01),(.062*g,.075*g,-.02),(-.04,.045,-.01)]]))
# ---- bassin
put('Hips',hull([V(*p) for p in[(.05,.03,-.05),(-.05,.03,-.05),(.03,.035,.0),(-.03,.035,.0),(.02,-.09,-.055),(-.02,-.09,-.055),(0,-.12,-.03)]]))
for S in(1,-1):
    f=lambda L:hull([V(*p)*[S,1,1] for p in L])
    put('Hips',f([(.03,.02,-.06),(.115,.055,-.04),(.142,.045,.025),(.13,.015,.055),(.08,-.03,.02),(.05,-.02,-.05),(.1,.05,-.015)]))
    put('Hips',f([(.07,-.03,-.02),(.12,-.04,.0),(.115,-.09,.0),(.08,-.1,.0),(.1,-.05,.035),(.07,-.06,-.03)]))
    put('Hips',f([(.09,-.05,.03),(.085,-.08,.02),(0,-.075,.055),(0,-.105,.045),(.0,-.08,.035)]))
    put('Hips',f([(.085,-.085,.0),(.06,-.135,-.01),(.045,-.13,.0),(.0,-.1,.045),(.075,-.1,-.025)]))
# ---- jambes, bras
for s,S in(('Left',1),('Right',-1)):
    a,k,f=W[s+'UpLeg'],W[s+'Leg'],W[s+'Foot'];e=1 if S>0 else 1.08
    put(s+'UpLeg',loft(a+V(0,.02,0),k,[(0,.026),(.07,.038),(.17,.027),(.5,.02*e),(.82,.024),(.95,.041),(1,.035)],n=6))
    put(s+'UpLeg',hull([a+V(*p)*[S,1,1] for p in[(.02,.01,-.02),(.052,.005,.0),(.05,-.05,.0),(.02,-.05,.025),(.02,-.03,-.03)]]))
    put(s+'Leg',hull([k+V(*p) for p in[(.022,.022,.03),(-.022,.022,.03),(.02,-.02,.032),(-.02,-.022,.032),(0,0,.054)]]))
    put(s+'Leg',loft(k,f,[(.01,.03),(.06,.042),(.17,.028),(.6,.018*e),(.9,.022),(.98,.032)],n=6))
    put(s+'Leg',loft(k+V(.036*S,-.04,-.015),f+V(.02*S,.03,-.008),[(0,.012),(.5,.008),(1,.012)],n=4))
    put(s+'Foot',hull([f+V(*p)*[S,1,1] for p in[(-.022,.012,-.03),(.024,.012,-.03),(-.024,-.07,-.065),(.024,-.07,-.065),(-.022,.0,.04),(.024,-.005,.04),(-.03,-.075,.11),(.052,-.075,.1),(-.026,-.045,.1),(.04,-.055,.1)]]))
    t=W[s+'ToeBase']
    for i in range(4):
        x=(-.03+.021*i)*S;put(s+'ToeBase',loft(t+V(x,-.012-.0*i,-.03),t+V(x*1.15+.006*S,-.02,.062-.011*i),[(0,.0115),(.45,.008),(.6,.0105),(1,.005)],n=4))
    a,k,h=W[s+'Arm'],W[s+'ForeArm'],W[s+'Hand'];up=V(0,1,0)
    put(s+'Arm',loft(a+V(-.01*S,0,0),k,[(0,.024),(.06,.032),(.16,.02),(.55,.0145*e),(.86,.018),(.96,.029),(1,.022)],n=5,hint=up))
    put(s+'ForeArm',loft(k+V(-.018*S,0,-.008),h+V(0,0,-.012),[(0,.022),(.08,.022),(.2,.0135),(.8,.0105),(1,.014)],n=5,hint=up))
    put(s+'ForeArm',loft(k+V(.01*S,0,.014),h+V(0,0,.014),[(0,.014),(.1,.011),(.55,.0115),(.9,.017),(1,.015)],n=5,hint=up))
    put(s+'Hand',hull([h+V(*p)*[S,1,1] for p in[(0,.012,-.022),(0,.012,.022),(0,-.012,.02),(0,-.012,-.02),(.04,.01,-.03),(.04,.01,.03),(.04,-.01,.03),(.04,-.01,-.03)]]))
    for i in range(4): # doigts longs, un peu crochus
        z=.032-.022*i;L=[1.,1.1,1.04,.85][i]*rng.uniform(.94,1.08);p=h+V(.035*S,0,z*.85);c=.1+.08*i*rng.uniform(.6,1.3);sz=(z*.35)
        for q,(l,r) in enumerate(((.085,.0098),(.058,.0082),(.042,.0068),(.034,.0056))):
            d=nz(V(S*np.cos(c),-np.sin(c),sz if q<2 else 0));b=p+d*l*L;put(s+'Hand',loft(p,b,[(.02,r*1.25),(.2,r*.8),(.8,r*.72),(1,r*1.1 if q<3 else r*.3)],n=4,hint=up),jit=.0008);p=b;c+=[.22,.38,.34,0][q]
    p=h+V(.012*S,-.004,.024)
    for l,r,d in((.05,.0115,(.6,-.25,.8)),(.042,.0095,(.8,-.3,.5)),(.034,.0075,(.9,-.45,.2))):
        d=nz(V(*d)*[S,1,1]);b=p+d*l;put(s+'Hand',loft(p,b,[(0,r*1.2),(.25,r*.8),(.8,r*.75),(1,r*1.05 if r>.008 else r*.35)],n=4,hint=up),jit=.0008);p=b
# ---- danse
def bvh(fn):
    L=open(fn,errors='ignore').read().replace('\r','').split('\n');ch=[];st=[];i=0
    while 'MOTION' not in L[i]:
        t=L[i].split()
        if t and t[0] in('ROOT','JOINT'):cur=t[1]
        if t and t[0]=='CHANNELS':ch.append((cur,int(t[1])))
        i+=1
    D=np.array([[float(x) for x in l.split()] for l in L[i+3:] if l.strip()])[8::4] # 30 i/s
    o={};c=0;pos=None
    for n,k in ch:
        if k==6:pos=D[:,c:c+3];c+=3
        o[n]=R.from_euler('ZYX',D[:,c:c+3],degrees=True).as_quat();c+=3
    return pos,o
names=[n for n in J if n!='Hips'];SC=.91/14.65;cand=[]
def yaw(q):
    f=R.from_quat(q).apply([0,0,1]);return np.unwrap(np.arctan2(f[:,0],f[:,2]))
body=['LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LowerBack','Spine','LeftArm','RightArm','LeftForeArm','RightForeArm']
from scipy.ndimage import uniform_filter1d as uf
def fk(q,pos,want):
    r={};w={}
    for n,(p,o) in J.items():
        rn=R.from_quat(q[n]);
        if p is None:r[n]=rn;w[n]=pos
        else:r[n]=r[p]*rn;w[n]=w[p]+r[p].apply(o)
    return {n:w[n] for n in want}
for fn in sorted(glob.glob('bvh/6[01]_*.bvh')):
    pos,q=bvh(fn);N=len(pos);y=yaw(q['Hips']);F=np.concatenate([np.sign(np.sum(q[b]*q[b][:1],1))[:,None]*q[b] for b in body],1)
    for a in range(5,N-150,5):
        for ln in range(140,min(270,N-a-14),6):
            b=a+ln;dy=y[b]-y[a]
            if abs(dy)>.35:continue
            yy=y[a:b]-y[a:b].mean();
            if np.abs(yy).max()>1.25:continue
            c=np.linalg.norm(F[a]-F[b])+np.linalg.norm((F[a+2]-F[a])-(F[b+2]-F[b]))*3+abs(dy)+.5*np.abs(yy).max()+np.linalg.norm(pos[a:b,[0,2]].std(0))*.12-np.abs(np.diff(F[a:b],axis=0)).mean()*60
            cand.append((c,fn,a,b))
cand.sort(key=lambda t:t[0]);pick=[];u=set()
for c in cand:
    if c[1] in u:continue
    u.add(c[1]);pick.append(c)
    if len(pick)==5:break
clips=[]
for i,(c,fn,a,b) in enumerate(pick):
    pos,q=bvh(fn);n=b-a;B=12;ry=R.from_euler('y',-yaw(q['Hips'])[a:b].mean());out={}
    P=pos*SC;P=ry.apply(P);lo=uf(P[:,[0,2]],60,axis=0,mode='nearest');P[:,[0,2]]=P[:,[0,2]]-lo+.12*(lo-lo[a:b].mean(0))
    for m in J:
        s=q[m] if m in q else np.tile([0,0,0,1.],(len(pos),1))
        if m=='Hips':s=(ry*R.from_quat(s)).as_quat()
        if m=='Neck1' or m=='Head':s=(R.from_quat(s)*R.from_euler('x',.2)).as_quat() # tête baissée
        k=s[a:b+1].copy()
        for t in range(B): # raccord de boucle : la fin rejoint l'avant-début
            w=(t+1)/B;w=w*w*(3-2*w);e=n-B+1+t;x=s[max(a-B+1+t,0)];y0=k[e];x=-x if np.dot(x,y0)<0 else x;z=y0*(1-w)+x*w;k[e]=z/np.linalg.norm(z)
        for t in range(1,len(k)):
            if np.dot(k[t],k[t-1])<0:k[t]*=-1
        out[m]=k
    pp=P[a:b+1].copy()
    for t in range(B):
        w=(t+1)/B;w=w*w*(3-2*w);e=n-B+1+t;pp[e]=pp[e]*(1-w)+P[max(a-B+1+t,0)]*w
    ft=fk(out,pp,['LeftFoot','RightFoot','LeftToeBase','RightToeBase']);g=np.percentile(np.minimum(ft['LeftFoot'][:,1],ft['RightFoot'][:,1]),10);pp[:,1]-=g-.075
    print(os.path.basename(fn),a,b,'%.1fs'%(n/30),'cout %.2f'%c,'raccord',np.round(max(np.linalg.norm(out[m][0]-out[m][-1]) for m in body),4),'hanches y',pp[:,1].mean().round(3));clips.append(('salsa_%d'%(i+1),pp,out))
# ---- GLB
bin_=bytearray();bv=[];ac=[]
def acc(x,ty,ct=5126,tg=None,mm=False):
    while len(bin_)%4:bin_.append(0)
    d=x.astype('<f4' if ct==5126 else 'u1').tobytes();v=dict(buffer=0,byteOffset=len(bin_),byteLength=len(d));
    if tg:v['target']=tg
    bv.append(v);bin_.extend(d);A=dict(bufferView=len(bv)-1,componentType=ct,count=len(x),type=ty)
    if ct==5121:A['normalized']=True
    if mm:A['min']=np.atleast_1d(x.astype('f4').min(0)).tolist();A['max']=np.atleast_1d(x.astype('f4').max(0)).tolist()
    ac.append(A);return len(ac)-1
ids={n:i for i,n in enumerate(J)};nodes=[];meshes=[];tri=0
for n,(p,o) in J.items():
    nd=dict(name=n,translation=[float(v) for v in o]);ch=[ids[c] for c in J if J[c][0]==n]
    if ch:nd['children']=ch
    if M[n]:
        P=[];N=[];C=[]
        for m,dk_ in M[n]:
            t=m.triangles-W[n];nn=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);l=np.linalg.norm(nn,axis=1);ok=l>1e-12;t=t[ok];nn=nn[ok]/l[ok][:,None]
            g=(rng.uniform(.72,1,len(t))*255);g[dk_[ok]]=3;P.append(t.reshape(-1,3));N.append(np.repeat(nn,3,0));C.append(np.repeat(np.stack([g,g,g,g*0+255],1),3,0))
        P,N,C=map(np.concatenate,(P,N,C));tri+=len(P)//3
        meshes.append(dict(name=n,primitives=[dict(attributes=dict(POSITION=acc(P,'VEC3',tg=34962,mm=True),NORMAL=acc(N,'VEC3',tg=34962),COLOR_0=acc(C.round(),'VEC4',5121,34962)),material=0)]));nd['mesh']=len(meshes)-1
    nodes.append(nd)
an=[]
for nm,pp,out in clips:
    T=acc(np.arange(len(pp))/30.,'SCALAR',mm=True);s=[dict(input=T,output=acc(pp,'VEC3'))];c=[dict(sampler=0,target=dict(node=0,path='translation'))]
    for m in J:
        if np.abs(out[m]-out[m][0]).max()<1e-5 and np.abs(out[m][0]-[0,0,0,1]).max()<1e-5:continue
        s.append(dict(input=T,output=acc(out[m],'VEC4')));c.append(dict(sampler=len(s)-1,target=dict(node=ids[m],path='rotation')))
    an.append(dict(name=nm,samplers=s,channels=c))
while len(bin_)%4:bin_.append(0)
G=dict(asset=dict(version='2.0',generator='MELCHIOR model.py'),scene=0,scenes=[dict(nodes=[0])],nodes=nodes,meshes=meshes,materials=[dict(name='craie',pbrMetallicRoughness=dict(baseColorFactor=[1,1,1,1],metallicFactor=0,roughnessFactor=1),doubleSided=True)],accessors=ac,bufferViews=bv,buffers=[dict(byteLength=len(bin_))],animations=an)
s=json.dumps(G,separators=(',',':')).encode();s+=b' '*(-len(s)%4)
open('site/models/danseur.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(s)+len(bin_))+struct.pack('<I4s',len(s),b'JSON')+s+struct.pack('<I4s',len(bin_),b'BIN\0')+bin_)
print('triangles',tri,'Ko',os.path.getsize('site/models/danseur.glb')//1024)
