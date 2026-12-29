"""Generate the river settlement in metres. Only Python's standard library required."""
import sys, array, json, math, random, struct
from math import sin, cos, pi, sqrt, exp
from pathlib import Path

random.seed(2027)
R = random.uniform
pick = random.choice
TAU = 2*pi
root = Path(__file__).resolve().parents[1] / "settlement"
groups = {}
def group(name):
    global verts, indices
    verts, indices = groups.setdefault(name,(array.array("f"),array.array("I")))

def tint(c,k):
    return tuple(min(255,v*k) for v in c)

def sub(a,b): return tuple(x-y for x,y in zip(a,b))
def cross(a,b):
    x,y,z=a; u,v,w=b
    return y*w-z*v,z*u-x*w,x*v-y*u
def unit(a):
    d=sqrt(sum(v*v for v in a)) or 1
    return tuple(v/d for v in a)
def length(a,b): return sqrt(sum(v*v for v in sub(a,b)))

def face(points,c,w=1,h=1,shade=None):
    n=unit(cross(sub(points[1],points[0]),sub(points[2],points[0])))
    base=len(verts)//11
    for i,(p,uv) in enumerate(zip(points,[(0,0),(w,0),(w,h),(0,h)])):
        k=shade[i] if shade else 1
        verts.extend((*p,*n,*[min(1,v*k/255)**2.2 for v in c],*uv))
    indices.extend((base,base+1,base+2))
    if len(points)==4: indices.extend((base,base+2,base+3))

def beam(a,b,r,c,sides=6,end=None):
    axis=unit(sub(b,a))
    one=unit(cross(axis,(0,1,0) if abs(axis[1])<.9 else (1,0,0)))
    two=cross(axis,one)
    def ring(p,size):
        return [tuple(p[j]+size*(one[j]*cos(i*TAU/sides)+two[j]*sin(i*TAU/sides)) for j in range(3)) for i in range(sides)]
    start,stop=ring(a,r),ring(b,end if end!=None else r)
    for i in range(sides):
        face([start[i-1],start[i],stop[i],stop[i-1]],tint(c,R(.87,1.08)),r*6/sides,length(a,b))
    for poly in (stop,start[::-1]):
        for i in range(2,sides): face([poly[0],poly[i-1],poly[i]],tint(c,1.12))

def rock(x,y,z,r,c,sy=.68):
    rings=[]
    for j,(scale,dy) in enumerate([(1,-.28),(.94,.28),(.57,.76)]):
        rings.append([(x+r*scale*cos(i*TAU/6)*R(.75,1.2),y+r*sy*(dy+R(-.12,.13)),z+r*scale*sin(i*TAU/6)*R(.8,1.25)) for i in range(6)])
    for a,b in zip(rings,rings[1:]):
        for i in range(6):
            face([a[i-1],b[i-1],b[i],a[i]],tint(c,R(.76,1.08)))
    for i in range(6): face([rings[2][i],rings[2][i-1],(x,y+r*sy*.95,z)],tint(c,R(.9,1.15)))

oak=(100,65,41); bark=(69,47,33); straw=(175,133,76); chalk=(211,176,129)
stone=(120,116,102); blue=(31,83,98); gold=(231,169,74)
houses=[(-4,-5,1.16,-.13),(-12,3,.75,.93),(5.5,-6,.79,-.56),(-14,-9,.86,.54),(1,-15,.69,.15)]
def bank(z): return 12+1.6*sin(.32*z)+.8*cos(.61*z)
def ground(x,z):
    d=bank(z)-x
    roll=.14*sin(x*.67+z*.35)+.12*cos(z*.65)+.07*sin(1.7*x-.8*z)
    hill=max(0,-x-14,-z-13,z-14)*max(0,min(1,(10-x)/.9))
    return .42+roll+hill*(.27+.16*cos(.24*x+.18*z)) - 1.65*max(0,min(1,(2.3-d)/4)) + max(0,x-20-sin(z*.5))* .6
paths=[((-4,0),(0,5),1.25),((-10,4),(1,5),1),((0,5),(12,4),1.15),((2,5),(3,-5),1),((1,5),(-1,18),1.35),((1,-14),(2,-2),.85),((-12,-8),(-10,3),.95)]
def path(x,z):
    near=100
    for (a,b),(u,v),w in paths:
        dx,dz=u-a,v-b
        t=max(0,min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
        near=min(near,((x-a-t*dx)**2+(z-b-t*dz)**2)/w**2)
    return near
def field(x,z): return -13<x<-3 and 7<z<14

def house(x,z,s,angle):
    y=ground(x,z)
    def P(i,j,k): return x+s*(cos(angle)*i+sin(angle)*k),y+s*j,z+s*(cos(angle)*k-sin(angle)*i)
    def B(a,b,r,c=oak): beam(P(*a),P(*b),s*r,c)
    def F(ps,c,w=1,h=1): face([P(*p) for p in ps],c,w,h)
    group("Timber")
    for d in (-1,1):
        for i in range(-3,3):
            F([(d*2.6,-.32,i),(d*2.6,-.32,i+1),(d*2.6,2.6,i+1),(d*2.6,2.6,i)],tint(chalk,R(.86,1)),1,3)
            if i%2: B((d*2.66,-.3,i),(d*2.66,2.68,i),.14)
        for h in (.34,2.42): B((d*2.65,h,-3.15),(d*2.65,h,3.15),.13)
        for i in range(14): rock(*P(d*2.67,.02,-3+i*.46),s*R(.31,.43),tint(stone,R(.8,1.25)),1.28)
        for i in (0,1,2,3,7,8,9,10): rock(*P(-2.5+i*.48,.02,d*3),s*R(.32,.43),stone,1.22)
        for a,b in [(-2.6,-.73),(.73,2.6)]:
            F([(a,-.25,d*3),(b,-.25,d*3),(b,2.46,d*3),(a,2.46,d*3)],chalk,2,3)
        F([(-.74,-.08,d*3),(.74,-.08,d*3),(.74,2.48,d*3),(-.74,2.48,d*3)],(32,23,17))
        for i in range(27):
            u=(i-13)*.195
            B((u,2.44,d*3),(u,5.25-abs(u)*1.02,d*3),.116,tint(oak,R(.76,1.26)))
        for u in (-2.56,-.8,.8,2.56): B((u,-.28,d*3.09),(u,2.64,d*3.09),.145)
        B((-2.94,2.46,d*3.14),(2.94,2.46,d*3.14),.17,bark)
        for u in (-1,1):
            B((u*2.96,2.14,d*3.34),(-u*.46,5.95,d*3.34),.135)
            B((0,2.46,d*3.2),(u*1.48,3.91,d*3.2),.102)
        for u in (-1.9,1.9):
            F([(u-.31,2.4,d*3.26),(u+.31,2.4,d*3.26),(u+.31,.75,d*3.28),(u-.31,.75,d*3.28)],blue)
            for h in (.92,1.03,2.22): F([(u-.31,h,d*3.3),(u+.31,h,d*3.3),(u+.31,h+.045,d*3.3),(u-.31,h+.045,d*3.3)],gold)
            F([(u,1.26,d*3.3),(u+.23,1.66,d*3.3),(u,2.06,d*3.3),(u-.23,1.66,d*3.3)],gold)
    for i in range(5): B((-.68,.08,3.17+i*.21),(.68,.08,3.17+i*.21),.12)
    group("Reed")
    for d in [-1,1]:
        for row in range(5):
            u=3.25-row*.66
            for i in range(68):
                a=-3.68+i*.108
                b=a+.113
                f=u+R(-.055,.065)
                h=5.59-f*1.07+R(-.04,.04)
                col=tint(straw,R(.78,1.15)*(1+row*.025))
                F([(d*f,h,a),(d*f,h,b),(d*(u-.77),5.49-(u-.77)*1.07,b),(d*(u-.77),5.49-(u-.77)*1.07,a)],col,.11,1.1)
                F([(d*f,h,a),(d*f,h,b),(d*(f-.06),h-.23,b),(d*(f-.06),h-.23,a)],tint(col,.63),.11,.22)
    group("Timber")
    B((0,5.61,-3.82),(0,5.61,3.82),.19,bark)
    for k in (-3.61,-1.85,0,1.85,3.61):
        for d in [-1,1]: B((d*3.31,2.13,k),(-d*.17,5.85,k),.067,oak)
def export(output):
    blob=bytearray()
    doc=dict(asset=dict(version="2.0"),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],accessors=[],bufferViews=[])
    for name,(v,i) in groups.items():
        attrs={}
        view=len(doc["bufferViews"])
        doc["bufferViews"].append(dict(buffer=0,byteOffset=len(blob),byteLength=len(v)*4,byteStride=44,target=34962))
        blob.extend(v.tobytes())
        for key,offset in [("POSITION",0),("NORMAL",12),("COLOR_0",24),("TEXCOORD_0",36)]:
            attrs[key]=len(doc["accessors"])
            acc=dict(bufferView=view,byteOffset=offset,componentType=5126,count=len(v)//11,type="VEC2" if offset==36 else "VEC3")
            if offset==0:
                for fn in (min,max): acc[fn.__name__]=[fn(v[j::11]) for j in range(3)]
            doc["accessors"].append(acc)
        doc["bufferViews"].append(dict(buffer=0,byteOffset=len(blob),byteLength=len(i)*4,target=34963))
        blob.extend(i.tobytes())
        doc["accessors"].append(dict(bufferView=view+1,componentType=5125,count=len(i),type="SCALAR"))
        doc["scenes"][0]["nodes"].append(len(doc["nodes"]))
        doc["nodes"].append(dict(mesh=len(doc["meshes"]),name=name))
        doc["meshes"].append(dict(primitives=[dict(attributes=attrs,indices=len(doc["accessors"])-1)]))
        print(name,len(i)//3,"triangles")
    doc["buffers"]=[dict(byteLength=len(blob))]
    header=json.dumps(doc).encode()
    header+=b" "*(-len(header)%4)
    with output.open("wb") as out:
        out.write(struct.pack("<4sIII4s",b"glTF",2,28+len(header)+len(blob),len(header),b"JSON"))
        out.write(header+struct.pack("<I4s",len(blob),b"BIN\0")+blob)
if "--lodge" in sys.argv:
    house(0,0,1,0)
    for i in range(1,len(groups["Timber"][0]),11):
        groups["Timber"][0][i]-=ground(0,0)
    for i in range(1,len(groups["Reed"][0]),11):
        groups["Reed"][0][i]-=ground(0,0)
    export(root.parent/"web"/"lodge.glb")
    sys.exit()

group("Land")
def terrain(x,z):
    y=ground(x,z)
    q=path(x,z)
    k=R(.9,1.05)+.12*cos(x*1.6+z)*sin(z*.9)+.09*sin(x*.57-z*.75)
    c=(116,125,65)
    if field(x,z): c=(101,76,45)
    if q<R(.7,1.55): c=(173,142,101)
    if bank(z)-x<R(1.4,2.4) and x<23: c=(151,135,105) if y>-.12 else (66,79,67)
    for a,b,s,_ in houses:
        k*=1-.56*exp(-((x-a)**2+(z-b)**2)/(10*s*s))
    return (x,y,z),tint(c,k)
# A shared grid blends footpaths and shoreline colours at vertex level.
for i in range(201):
    for j in range(201):
        x,z=i*.4-40,j*.4-40
        p,c=terrain(x,z)
        n=unit((ground(x-.1,z)-ground(x+.1,z),.2,ground(x,z-.1)-ground(x,z+.1)))
        verts.extend((*p,*n,*[(v/255)**2.2 for v in c],x,z))
        if i*j:
            a=i*201+j
            indices.extend((a-202,a-201,a,a-202,a,a-1))

for house_data in houses: house(*house_data)

group("Timber")
# Split-rail enclosures
def fence(x,z,u,v):
    count=round(length((x,z),(u,v))/1.65)
    for i in range(count+1):
        a,b=x+(u-x)*i/count,z+(v-z)*i/count
        y=ground(a,b)
        beam((a,y-.15,b),(a+R(-.12,.12),y+R(.94,1.24),b),.085,oak,5,.06)
        if i:
            for h in (.38,.83): beam((px,py+h,pz),(a,y+h,b),.065,oak,5)
        px,py,pz=a,y,b
for line in [(-13,7,-4,7),(-3,9,-3,14),(-13,14,-3,14),(-13,7,-13,14),(6,-1,9,1),(-9,-2,-8,2),(4,9,6,14),(-7,-12,-9,-6)]: fence(*line)
# Jetty and moorings
for i in range(27):
    x=9.7+i*.305
    beam((x,.68,2.7+R(-.1,.1)),(x,.68,5.3+R(-.1,.1)),.174,tint(oak,R(.87,1.42)),7)
for z in [2.83,5.17]:
    for x in [10,12.5,15,17.4]:
        beam((x,-1.55,z),(x,1.23,z),.14,bark,8)
        for h in [1,1.07]: beam((x,h,z),(x,h+.065,z),.157,straw,9)
for i in range(16):
    a=i*TAU/16
    rock(.94*cos(a),.53,4+.94*sin(a),.25,stone,1.1)
for i in range(9):
    a=i*TAU/9
    beam((.8*cos(a),.57,4+.8*sin(a)),(.22*cos(a),1.16,4+.22*sin(a)),.115,bark)
for x,z in [(-7,1),(6.9,-1.5),(-10,6),(8,6)]:
    y=ground(x,z)
    for j in range(3):
        for i in range(5-j):
            a=x+(i+j*.5)*.29
            beam((a,y+.13+j*.245,z),(a,y+.13+j*.245,z+R(1.1,1.6)),.146,tint(oak,R(.8,1.2)),7)
for x,z in [(-2,.4),(-1.35,.2),(-2.2,1.18),(3,-2),(10,5),(11,4.6),(-8,4)]:
    y=max(ground(x,z),.84 if x>=10 else 0)
    r=R(.2,.34)
    for i,(l,h) in enumerate(zip([.58,1,.97,.56,.67],[1,.97,.56,.67,.5])):
        beam((x,y,z),(x,y+r*.49,z),l*r,(153,74,43) if i!=1 else (187,116,75),12,h*r)
        y+=r*.49
    beam((x,y,z),(x,y+.01,z),r*.44,(38,27,17),12)
# Hollowed log canoe tied alongside the landing.
def hull(i,j):
    t=i/8-1
    w=.57*(1-.94*t*t)
    return 16.25+[-1,-.72,.72,1][j]*w, [.46,.14,.14,.46][j]+.32*t*t,8+t*2.35
for i in range(16):
    for j in range(3):
        face([hull(i,j),hull(i+1,j),hull(i+1,j+1),hull(i,j+1)],oak,.4,.32)
    for j in [0,3]: beam(hull(i,j),hull(i+1,j),.066,bark,5)
    if i in (4,10): beam(hull(i,0),hull(i,3),.084,oak)
beam(hull(0,0),(15,1,5.17),.025,straw)
beam((16,.51,7.1),(16.65,.62,9.12),.042,straw)
beam((16.65,.62,9.12),(16.78,.65,9.49),.092,oak)

# Rocks at the waterline and glacial outcrops
for i in range(410):
    z=R(-24,24)
    x=pick([bank(z)-R(-.75,1.9),R(21,24)])
    rock(x,ground(x,z),z,R(.1,.54),tint(stone,R(.6,1.31)),R(.65,1.5))
for i in range(145):
    x,z=R(-22,20),R(-24,22)
    if x<-15 or z<-16 or z>17:
        rock(x,ground(x,z)-.35,z,R(.7,2.8),tint(stone,R(.6,1.25)),R(.7,1.6))
for i in range(440):
    x,z=R(-15,11),R(-12,16)
    if .48<path(x,z)<2.8: rock(x,ground(x,z),z,R(.035,.18),stone)

group("Green")
# Conifers with irregular whorls of drooping branchlets
for i in range(610):
    x,z=R(-32,32),R(-31,26)
    if not (x<-16 or z<-18 or z>19 or x>23 or (x>8 and z<-9) or (x<-11 and z>10) or (x>7 and z>10)): continue
    y=ground(x,z)
    if y<.03 or (x>8 and x<24 and z>-12 and z<15): continue
    h=R(4,12)
    if z>10: h*=.58
    beam((x,y-.35,z),(x,y+h,z),h*.026,bark,5,.04)
    c=pick([(43,77,51),(65,92,54),(65,89,61),(77,101,56),(43,71,55)])
    for j in range(10):
        f=.22+j*.077
        for k in range(8):
            a=k*TAU/8+j*2.4+R(-.23,.23)
            r=h*(1-f)*R(.18,.32)
            v=y+h*f+R(-.2,.2)
            center=(x,v+h*.128,z)
            tip=(x+cos(a)*r,v-r*.22,z+sin(a)*r)
            col=tint(c,R(.72,1.28)*(.63+f*.61))
            for d in (-1,1):
                edge=(x+cos(a+d*.54)*r*.69,v-r*.03,z+sin(a+d*.54)*r*.69)
                face([center,tip,edge],col,shade=[.65,1.16,.89])
                for b in [.38,.67]:
                    mid=tuple(l+(u-l)*b for l,u in zip(center,tip))
                    leaf=(mid[0]+r*.35*cos(a+d*.66),mid[1]-.45*r,mid[2]+r*.35*sin(a+d*.66))
                    face([mid,leaf,edge],col,shade=[.72,1.14,.86])
# Grasses, rushes, cereal rows and wildflowers
for i in range(24500):
    x,z=R(-18,15),R(-17,18)
    grain=field(x,z)
    if grain: x=round(x*3)*.333+R(-.055,.055)
    y=ground(x,z)
    if y<-.16 or path(x,z)<R(.78,1.6) or any(abs(x-a)<2.85*s and abs(z-b)<3.15*s for a,b,s,_ in houses): continue
    reed=bank(z)-x<1.6
    h=R(.6,1) if grain else R(.35,1.3) if reed else R(.095,.41)
    c=tint((211,167,77) if grain else pick([(139,146,63),(106,127,61),(162,154,75)]),R(.76,1.22))
    for j in range(4):
        a=R(0,TAU)
        l=h*R(.65,1.1)
        w=.032 if grain else .049
        X,Z=x+cos(a)*.12,z+sin(a)*.12
        tip=(X+.11*cos(a)+.075,y+l,Z+.1*sin(a))
        face([(X-w,y-.035,Z),(X+w,y-.035,Z+.03),tip],c,shade=[.44,.55,1.25])
        if grain or (reed and j==1):
            u,v,t=tip
            face([(u-.04,v-.1,t),(u+.04,v-.1,t),(u+.08,v+.16,t+.03),(u+.04,v+.16,t+.03)],straw if reed else (249,206,113))
        elif j==1 and R(0,1)<.06:
            u,v,t=tip
            face([(u-.065,v,t),(u+.06,v+.045,t),(u,v+.08,t+.055)],pick([(238,218,162),(194,70,37)]))

export(root/"village.glb")
