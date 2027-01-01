"""Allège danseur.glb : positions et rotations sur 16 bits, normales recalculées à l'affichage, danses à 15 images/s."""
import json,struct,sys,numpy as np
src,dst=sys.argv[1:3]
d=open(src,'rb').read();n=struct.unpack('<I',d[12:16])[0];j=json.loads(d[20:20+n]);B=d[28+n:]
CT={5126:'<f4',5121:'u1',5122:'<i2'};K={'SCALAR':1,'VEC3':3,'VEC4':4}
def lire(i):
    a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];return np.frombuffer(B,CT[a['componentType']],a['count']*K[a['type']],v['byteOffset']).reshape(a['count'],-1)
out=bytearray();bv=[];ac=[]
def vue(b,**k):
    while len(out)%4:out.append(0)
    bv.append(dict(buffer=0,byteOffset=len(out),byteLength=len(b),**k));out.extend(b);return len(bv)-1
def acc(v,ct,c,t,**k):ac.append(dict(bufferView=v,componentType=ct,count=c,type=t,**k));return len(ac)-1
nodes=[dict(x) for x in j['nodes']];meshes=[]
for nd in list(nodes):
    if 'mesh' not in nd:continue
    m=j['meshes'][nd.pop('mesh')];p=m['primitives'][0]['attributes'];P=lire(p['POSITION']);C=lire(p['COLOR_0'])
    c=(P.max(0)+P.min(0))/2;s=float(np.abs(P-c).max());q=np.round((P-c)/s*32767).astype('<i2')
    buf=np.zeros(len(P),dtype=[('p','<i2',3),('x','<i2'),('c','u1',4)]);buf['p']=q;buf['c']=C
    v=vue(buf.tobytes(),byteStride=12,target=34962)
    a=dict(POSITION=acc(v,5122,len(P),'VEC3',normalized=True,min=q.min(0).tolist(),max=q.max(0).tolist()),COLOR_0=acc(v,5121,len(P),'VEC4',normalized=True,byteOffset=8))
    meshes.append(dict(primitives=[dict(attributes=a,material=0)]))
    nodes.append(dict(name=nd['name']+'_os',mesh=len(meshes)-1,translation=[round(float(x),6) for x in c],scale=[s]*3));nd.setdefault('children',[]);nd['children']=nd['children']+[len(nodes)-1]
anims=[]
for A in j['animations']:
    T=lire(A['samplers'][0]['input'])[:,0];idx=np.unique(np.append(np.arange(0,len(T),2),len(T)-1));t=T[idx].astype('<f4')
    ti=acc(vue(t.tobytes()),5126,len(t),'SCALAR',min=[float(t[0])],max=[float(t[-1])]);S=[]
    for s in A['samplers']:
        x=lire(s['output'])[idx]
        if x.shape[1]==4:o=acc(vue(np.round(x*32767).astype('<i2').tobytes()),5122,len(x),'VEC4',normalized=True)
        else:o=acc(vue(x.astype('<f4').tobytes()),5126,len(x),'VEC3')
        S.append(dict(input=ti,output=o))
    anims.append(dict(name=A['name'],samplers=S,channels=A['channels']))
while len(out)%4:out.append(0)
G=dict(asset=j['asset'],extensionsUsed=['KHR_mesh_quantization'],extensionsRequired=['KHR_mesh_quantization'],scene=0,scenes=j['scenes'],nodes=nodes,meshes=meshes,materials=j['materials'],accessors=ac,bufferViews=bv,buffers=[dict(byteLength=len(out))],animations=anims)
s=json.dumps(G,separators=(',',':')).encode();s+=b' '*(-len(s)%4)
open(dst,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(s)+len(out))+struct.pack('<I4s',len(s),b'JSON')+s+struct.pack('<I4s',len(out),b'BIN\0')+out)
print(len(d),'->',28+len(s)+len(out))
