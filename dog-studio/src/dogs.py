"""Generate the Hidamari eight from procedural lofts, Blender voxels and keyed rigs.
Run: blender -b -t 4 -P dogs.py [-- corgi ...]
Coordinates below are (forward, left, up) in multiples of shoulder height.
"""
import bpy, bmesh, os, sys, math, json
from mathutils import Vector as V, Matrix as M, Quaternion as Q
from math import sin,cos,sqrt,atan2,pi,exp,acos
from pathlib import Path
from functools import lru_cache

OUT=Path(__file__).resolve().parent.parent
TAU=pi*2
# h,axle,chest width,belly,skullX,skullZ,head radii,snout length,leg width,ear scale,
# coat, shade, bib, trim, ear lining, tongue, walk duration(frames), run duration
data={
'chihuahua':(.19,.83,.202,.490,.650,1.245,.262,.254,.265,.185,.060,1.00,
'ce8043','8b452d','fff2dc','f1b165','e99486','f3777f',18,11),
'dachshund':(.205,1.43,.244,.315,1.030,1.168,.312,.226,.262,.373,.081,1.00,
'363240','201e2d','ce7835','f7b65d','a2584c','fc8192',21,13),
'poodle':(.273,.760,.191,.518,.583,1.330,.225,.213,.238,.220,.062,1.00,
'cb733c','8c422a','ffcc8d','efa254','bd6b51','fa7882',22,13),
'pomeranian':(.225,.820,.253,.394,.568,1.267,.269,.244,.267,.183,.066,.70,
'e58d36','b15b22','fff5dd','ffc46a','db8468','ef6979',19,12),
'corgi':(.282,1.185,.262,.351,.856,1.192,.293,.271,.301,.275,.095,.994,
'dc762b','9f4624','fff6df','faad50','df866f','f96d76',23,14),
'schnauzer':(.335,.820,.183,.480,.650,1.282,.253,.204,.227,.258,.068,.9,
'686b78','363749','f7f2ec','b7bdc6','a06962','fa7985',24,14),
'frenchie':(.30, .810,.267,.415,.618,1.190,.236,.264,.267,.113,.093,.91,
'e1ac6b','463a3c','fff5e7','ffd390','db907b','f46e79',24,15),
'maltese':(.225,.910,.196,.432,.642,1.233,.235,.227,.242,.174,.061,.93,
'fffaf1','ccac96','fffefa','f1e3ce','e3a196','ff7e94',20,13)}
# All transformations and pose keys are applied using the same basis conversion.
def blender(v): return V((v[1],-v[0],v[2]))
def clamp(x,lo=0.,hi=1.): return min(hi,max(lo,x))
def smooth(x):
    x=clamp(x)
    return x*x*(3.-2.*x)
def mix(a,b,u):return a+(b-a)*u
def rot(a=0,b=0,c=0):return Q((0,0,1),c)@Q((0,1,0),b)@Q((1,0,0),a)
def weights(a,b,t):
    if a==b:return {a:1.}
    t=clamp(t)
    return {a:1.-t,b:t}
@lru_cache(None)
def linear(c):
    def f(k):
        u=int(c[k:k+2],16)/255
        return u/12.92 if u<.04045 else ((u+.055)/1.055)**2.4
    return f(0),f(2),f(4),1.
def init():
    global pts,fs,cols,wg
    pts=[];fs=[];cols=[];wg=[]
def vertex(p,w):
    pts.append(V(p));wg.append(w if type(w)==dict else {w:1})
    return len(pts)-1
def face(q,col):
    fs.append(tuple(q));cols.append(col)
def rings(grid,w,col,fn=None,close=True):
    n=len(grid[0]);ids=[]
    for i,ring in enumerate(grid):
        wt=w(i) if callable(w) else w
        ids.append([vertex(p,wt) for p in ring])
    for i in range(len(grid)-1):
        for j in range(n):
            k=(j+1)%n
            q=(ids[i][j],ids[i][k],ids[i+1][k],ids[i+1][j])
            face(q,fn(i,j) if fn else col)
    if close:
        face(ids[0][::-1],col);face(ids[-1],col)
def orb(p,r,col,w='Head',n=14,m=10,angle=0,base=None):
    p=V(p)
    R=rot(0,angle,0) if base is None else base
    grid=[]
    for i in range(m):
        b=-pi/2+.072+(pi-.144)*i/(m-1)
        grid.append([p+R@V((r[0]*cos(b)*cos(TAU*j/n),r[1]*cos(b)*sin(TAU*j/n),r[2]*sin(b))) for j in range(n)])
    rings(grid,w,col)
def loftX(rows,col,w='Body',n=24):
    grid=[]
    for x,z,ry,rz in rows:
        grid.append([(x,ry*cos(TAU*j/n),z+rz*sin(TAU*j/n)) for j in range(n)])
    rings(grid,w,col)
def loftZ(rows,col,w='Body',n=16):
    # ascending height
    grid=[]
    for x,y,z,rx,ry in rows:
        grid.append([(x+rx*cos(TAU*j/n),y+ry*sin(TAU*j/n),z) for j in range(n)])
    rings(grid,w,col)
def sweep(path,radii,col,w='Head',n=12,basis=(0,1,0),fn=None):
    grid=[];last=V(basis)
    for i,p in enumerate(map(V,path)):
        axis=(V(path[min(i+1,len(path)-1)])-V(path[max(i-1,0)])).normalized()
        r=radii[i] if isinstance(radii,list) else radii
        if type(r)!=tuple:r=(r,r)
        v=axis.cross(last).normalized();u=v.cross(axis).normalized();last=u
        grid.append([p+r[0]*cos(TAU*j/n)*u+r[1]*sin(TAU*j/n)*v for j in range(n)])
    rings(grid,w,col,fn)
def convert_to_bmesh(name):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(p) for p in pts],[],fs)
    mesh.update()
    bm=bmesh.new();bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh);bm.free();return mesh
def fuse(name,resolution,count,smoothing=6):
    mesh=convert_to_bmesh(name)
    ob=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(ob);bpy.context.view_layer.objects.active=ob
    ob.select_set(True);mesh.remesh_voxel_size=resolution
    mesh.use_remesh_preserve_volume=False
    bpy.ops.object.voxel_remesh()
    sm=ob.modifiers.new('Silhouette','SMOOTH');sm.factor=.72;sm.iterations=smoothing
    bpy.ops.object.modifier_apply(modifier=sm.name)
    dec=ob.modifiers.new('Retopology','DECIMATE');dec.ratio=min(1,count/(2*len(ob.data.vertices)))
    dec.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier=dec.name)
    vertices=[v.co.copy() for v in ob.data.vertices]
    faces=[tuple(f.vertices) for f in ob.data.polygons]
    bpy.data.objects.remove(ob,do_unlink=True)
    if not mesh.users:bpy.data.meshes.remove(mesh)
    init()
    return vertices,faces
def paint(base,verts,polys,weight,fields):
    # Clip the surface exactly at the zero crossings of each marking.
    # Adjacent triangles share vertices and normals even across a colour change.
    ix=[vertex(p,weight(p)) for p in verts]
    polygons=[([ix[i] for i in f],base) for f in polys]
    for color,field in fields:
        values={v:field(*pts[v]) for v in {j for f,_ in polygons for j in f}}
        cuts={};new=[]
        for poly,old in polygons:
            if old==color:
                new.append((poly,old));continue
            inside=[];outside=[]
            for k,i in enumerate(poly):
                j=poly[k-1];a=values[j];b=values[i]
                if (a>=0)!=(b>=0):
                    key=tuple(sorted((j,i)))
                    if key not in cuts:
                        t=a/(a-b);p=pts[j].lerp(pts[i],t)
                        cuts[key]=vertex(p,weight(p))
                    inside.append(cuts[key]);outside.append(cuts[key])
                (inside if b>=0 else outside).append(i)
            if len(inside)>=3:new.append((inside,color))
            if len(outside)>=3:new.append((outside,old))
        polygons=new
    for f,c in polygons:face(f,c)
def legname(fr,s):
    return ('Fore' if fr else 'Hind')+('L' if s>0 else 'R')
def define():
    global fore,rear,hindH,foreH,feet,bones,root,N,H,front,back,dogleg,pawH,pace,cadence
    fore=length/2;rear=-fore
    foreH=.733;hindH=.761
    root=V((0,0,.722));N=V((fore-.057,0,.816));H=V((hx-.093,0,hz-.085))
    bones={}
    def bn(id,p,parent='Body'):
        bones[id]=(V(p),parent)
    bn('Root',(0,0,0),None);bn('Body',root,'Root')
    bn('Neck',N);bn('Head',H,'Neck')
    bn('Fringe',(0,0,.72))
    bn('Jaw',(hx+rx*.37,0,hz-.118),'Head')
    bn('Tongue',(hx+rx*.76+snout-.104,0,hz-.160),'Jaw')
    bn('Mouth',(hx+rx*.76+snout,0,hz-.167),'Jaw')
    for s in (-1,1):
        side='L' if s>0 else 'R'
        bn('Ear'+side,(hx-rx*.33,s*ry*.68,hz+rz*.49),'Head')
        bn('Eye'+side,(hx+rx*.787,s*ry*.546,hz+.013),'Head')
    feet={};pawH=leg*1.41
    for fr in [True,False]:
        for s in (-1,1):
            y=s*width*(.685 if fr else .66)
            ref=legname(fr,s)
            bp=fore if fr else rear
            hip=V((bp,y,foreH if fr else hindH))
            elbow=V((bp+(-.078 if fr else .111),y,belly+.004 if fr else .46))
            wrist=V((bp+(-.028 if fr else -.097),y,pawH))
            ankle=V((bp-.127,y,.243)) if not fr else wrist
            feet[ref]=(hip,elbow,ankle,wrist)
            bn(ref+'Upper',hip);bn(ref+'Lower',elbow,ref+'Upper')
            if not fr:bn(ref+'Hock',ankle,ref+'Lower')
            bn(ref+'Paw',wrist,ref+('Lower' if fr else 'Hock'))
    pace=.79 if short else .995
    if dog=='frenchie':pace=.83
    cadence=pace*1.80
def body():
    init()
    # Ribcage and tucked loin; rear, flank, waist, brisket, shoulders.
    rows=[]
    deep=belly+.012
    for x,top,bottom,w in [
        (rear-.233,.771,.627,.18),(rear-.196,.873,.54,.556),
        (rear-.104,.965,.479,.836),(rear,.978,.462,.874),
        (rear+.14,.951,belly+.112,.754),
        (rear+length*.411,.949,belly+.091,.789),
        (rear+length*.61,.974,belly+.022,.964),
        (fore-.127,.993,deep,1.043),(fore+.027,.987,deep,1.0),
        (fore+.137,.925,deep+.035,.823),
        (fore+.211,.843,deep+.109,.54),
        (fore+.245,.79,deep+.189,.172)]:
        rows.append((x,(top+bottom)*.5,width*w,(top-bottom)*.5))
    loftX(rows,coat)
    neckr=width*(1.16 if pom or mal else .885)
    sweep([(fore-.059,0,.704),(fore+.035,0,.854),
           (hx-.137,0,hz-.152),(hx-.064,0,hz-.062)],
          [(neckr*1.13,.211),(neckr,.204),(neckr*.86,.158),(neckr*.71,.101)],coat,n=22)
    if pom:
        orb((fore+.018,0,.897),(.354,.339,.428),coat,n=20,m=13)
    if mal:
        loftX([(rear-.21,.573,.041,.147),(rear-.1,.601,.216,.327),
               (rear+.09,.571,.235,.392),(0,.567,.234,.387),
               (fore-.037,.581,.239,.389),(fore+.113,.62,.214,.287),(fore+.207,.654,.08,.127)],coat)
    for ref,(u,k,a,w) in feet.items():
        fr=ref[:4]=='Fore';s=1 if u.y>0 else -1
        l=leg
        broad=.989 if fr else 1.21
        if not fr:
            # Reverse-bending hock, thick rear thigh.
            sweep([u+V((0,0,.107)),u,u.lerp(k,.55),k,k.lerp(a,.45),a,w,w-V((0,0,.038))],
                [(.079,.102),(.117,.197),(.106,.151),(.086,.103),(.068,.081),(l*.72,l*.87),(l*.70,l*.74),l*.43],coat)
        else:
            sweep([u+V((-.06,0,.111)),u,u.lerp(k,.57),k,k.lerp(w,.5),w,w-V((0,0,.035))],
                [(.075,.105),(.099,.123),(.092,.107),(l*1.04,l*1.1),(l*.789,l*.816),(l*.773,l*.845),l*.667],coat)
        if po:
            orb(w.lerp(a if not fr else k,.245 if fr else .444),(.096,.089,.109),coat)
        # Paw pads plus individual toe arcs.
        orb((w.x+l*.22,w.y,l*.710),(l*1.20,l*1.034,l*.727),coat,n=12,m=8)
        for j in range(-1,2):
            orb((w.x+l*(1.207-.151*abs(j)),w.y+l*.64*j,l*.459),
                (l*.781,l*.488,l*.499),coat,n=10,m=6)
    verts,polys=fuse('Torso',.013,4540,7)
    for p in verts:
        if p.z<.017:p.z=0.
    return verts,polys
def weightsBody(p):
    x,y,z=p;s=1 if y>0 else -1;fr=x>0
    # Contiguous torso / limbs. Ease out the hip weights at the shoulder.
    ref=legname(fr,s)
    hip,knee,ank,w=feet[ref]
    k=clamp((x-(fore-.19))/.29)*smooth((z-.743)/.323)
    if z>.79 and x>fore-.24:
        g=smooth((z-(hz-.227))/.197)
        return {'Body':(1.-g)*(1.-k),'Neck':k*(1.-g),'Head':g}
    if mal and z<.66 and abs(x-hip.x)>.152 and not (x<rear and z<.278):return {'Fringe':1.}
    if z>.793 or abs(x-hip.x)>.34:return {'Body':1}
    t=min(smooth((.807-z)/.245),max(smooth((belly+.02-z)/.105),smooth((abs(y)-.04)/.072)*smooth((.295-abs(x-hip.x))/.14)))
    if mal and abs(x-hip.x)>.167:t*=smooth((.23-abs(x-hip.x))/.083)
    a=smooth((knee.z+.085-z)/.163)
    b=smooth((ank.z+.057-z)/.125) if not fr else 0.
    c=smooth((w.z+.035-z)/.077)
    d={'Body':1.-t,ref+'Upper':t*(1.-a),ref+'Lower':t*a*(1.-b)*(1.-c),ref+'Paw':t*a*c}
    if not fr:d[ref+'Hock']=t*a*b*(1.-c)
    return d
def markings():
    # Anatomical strokes, in local space, not UV-painted billboards.
    fields=[]
    if dach:
        fields.extend([(bib,lambda x,y,z:max(.238-z,min(x-fore-.061,.682-z,.092-abs(y)),min(.035-abs(x-fore),.417-z))),
            (trim,lambda x,y,z:.073-z)])
    elif sch:
        fields.extend([(shade,lambda x,y,z:z-.765+.041*sin(7*x)),
                    (trim,lambda x,y,z:.45-z+.049*cos(x*8)),
                    (bib,lambda x,y,z:max(.220-z,min(x-fore+.004,.15-abs(y),.934-z)))])
    elif po:fields=[(trim,lambda x,y,z:min(x-fore-.08,.085-abs(y),.902-z,z-.561))]
    elif mal:fields=[(trim,lambda x,y,z:.214-z)]
    else:
        fields=[(trim,lambda x,y,z:.679-z+.084*cos(x*7))]
        if corgi:
            fields+=[(bib,lambda x,y,z:max(.205-z+.023*cos(x*12),min(x-fore+.078,.167-abs(y)),min(x-fore+.074+.091*(z-.79)+.042*cos(9*y+2*z),z-.781+.12*y*y,1.169-z-1.21*y*y),.463-z-.142*abs(y)))]
        elif chi or french:
            fields+=[(bib,lambda x,y,z:max(.119-z,min(x-fore+.096,.132-abs(y)+.028*cos(z*11),1.203-z),.514-z-.302*abs(y)))]
        elif pom:
            fields+=[(bib,lambda x,y,z:max(.309-z,min(x-fore+.142,1.128-z,.259-abs(y)),.6-z-.287*abs(y)))]
    return fields
def skull():
    init()
    orb((hx,0,hz),(rx,ry,rz),coat,n=32,m=22)
    # Taper at the stop and carry the bridge through to the nose.
    start=hx+rx*.38; tip=hx+rx*.76+snout
    m=ry*(.635 if french else .444 if dach else .506)
    z=hz-(.084 if not french else .095)
    loftX([(start,z+.018,m*1.22,.131),(hx+rx*.75,z+.009,m*1.09,.113),
           (mix(hx+rx*.75,tip,.56),z,m*.836,.084),
           (tip-.018,z+.009,m*.73,.066),(tip+.002,z+.014,m*.38,.041)],coat)
    # Layered whisker pads.
    for s in (-1,1):
        orb((tip-.049,s*m*.375,z-.013),(.074 if not dach else .098,m*.513,.063),coat)
        orb((hx+.033,s*ry*.529,hz-.082),(.186,ry*.478,.147),coat)
    if po:
        for i in range(11):
            a=TAU*i/11
            orb((hx+.155*cos(a),.158*sin(a),hz+.143+.023*sin(4*a)),(.105,.095,.107),coat,n=12,m=8)
        orb((hx-.019,0,hz+.179),(.223,.214,.149),coat)
        orb((tip-.087,0,z-.004),(.113,.137,.087),coat)
    if pom or mal:
        for s in (-1,1):
            orb((hx+.001,s*ry*.688,hz-.091),(.174,.14,.174),coat)
    if french:
        for s in (-1,1):
            orb((hx+.137,s*.108,hz+.066),(.084,.099,.069),coat)
    return fuse('Skull',.009,2310,6)
def facePaint():
    delta=.055 if chi or po else .059
    fields=[]
    if po:
        fields=[(trim,lambda x,y,z:min(x-hx-rx*.691,hz-.042-z))]
    elif dach:
        fields=[(bib,lambda x,y,z:min(x-hx-.097,hz-.108-z+.041*sin((x-hx)*7),.153-abs(y)))]
    elif french:
        fields=[(shade,lambda x,y,z:max(min(x-hx-.134,hz+.081-z+abs(y)*.31),min(x-hx-.038,hz-.103-z))),
                (bib,lambda x,y,z:min(x-hx,hz+.23-z,.044-abs(y),z-hz-.101))]
    elif corgi or chi:
        fields=[(trim,lambda x,y,z:min(x-hx+.021,hz-z+.052-.831*abs(y))),
                (bib,lambda x,y,z:max(min(x-hx+.037,hz-z+.011-.82*abs(y)),min(x-hx-.056,hz+.221-z-23*y*y,.026+.133*abs(z-hz)-abs(y)+.005*sin(z*26)),min(x-hx-rx*.793,hz-.035-z),hz-z-.152))]
    elif pom:fields=[(trim,lambda x,y,z:hz+.042-z-.54*abs(y)),(bib,lambda x,y,z:max(hz-z-.022-.476*abs(y),min(x-hx-rx*.77,hz-.039-z)))]
    elif sch:fields=[(shade,lambda x,y,z:min(x-hx+.008,z-hz+.084)),(trim,lambda x,y,z:min(hz-z-.043,x-hx-.058))]
    return fields
def detail():
    tip=hx+rx*.76+snout+(.034 if po else 0); m=ry*(.635 if french else .444 if dach else .506)
    z=hz-(.084 if not french else .095)
    nr=.077 if french else .052 if dach or po or mal else .061
    ink='291f29';nose='382b31'
    # Nose, nostril insets, centre groove and the two expressive corners.
    orb((tip+.002,0,z+.039),(nr*.68,nr,nr*.713),nose,n=17,m=9,angle=-.16)
    for s in (-1,1):
        orb((tip+nr*.568,s*nr*.503,z+.035),(nr*.146,nr*.221,nr*.218),'1d1720',n=9,m=6,angle=-.17)
    orb((tip+.022,-nr*.18,z+.039+nr*.57),(.009,nr*.394,.008),'796266',n=9,m=6,angle=-.16)
    sweep([(tip+.015,0,z+.02),(tip+.014,0,z-.026),(tip+.004,0,z-.064)],[.006,.004,.005],ink)
    # Slender hinged lower jaw and tongue geometry, both carried by the same rig.
    x0=hx+rx*.464; mouthbase=(tip+x0)/2
    orb((mouthbase,0,z-.087),((tip-x0)*.526,m*.868,.044),ink,'Jaw',n=18,m=9)
    orb((mouthbase-.012,0,z-.108),((tip-x0)*.499,m*.851,.042),
        shade if french else bib,'Jaw',n=17,m=9)
    sweep([(tip-.113,0,z-.069),(tip-.024,0,z-.069),(tip+.014,0,z-.077),(tip+.034,0,z-.114),(tip+.038,0,z-.136),(tip+.038,0,z-.147)],
          [(.034,.011),(.049,.014),(.047,.012),(.042,.011),(.028,.010),(.01,.006)],tongue,'Tongue',n=12)
    sweep([(tip+.026,0,z-.081),(tip+.037,0,z-.097),(tip+.046,0,z-.117)],.003,'b84355','Tongue',n=6)
    for s in (-1,1):
        sweep([(tip+.003,0,z-.052),(tip-.01,s*m*.432,z-.071),(tip-.063,s*m*.76,z-.064),
               (hx+rx*.786,s*m*1.045,z-.057),(hx+rx*.655,s*ry*.73,z-.031)],
                [.006,.008,.009,.01,.005],ink,n=8,basis=(0,0,1))
    for s in (-1,1):
        suffix='L' if s>0 else 'R';bone='Eye'+suffix
        p=bones[bone][0]
        sideangle=s*(.512 if not french else .444)
        axis=rot(0,-.067,sideangle)
        def eye(dp,r,c,n=14,m=9):
            orb(p+axis@V(dp),r,c,bone,n=n,m=m,base=axis)
        r=.060 if chi or french else .047 if dach or sch else .052
        if french:p=p+V((.018,0,.0))
        eye((0,0,0),(.045,r*1.144,r*1.087),'402729' if not dach else '15141e')
        eye((.015,0,-.001),(.039,r*.971,r*.957),'171521')
        eye((.034,-s*.004,-.009),(.023,r*.821,r*.715),'8c4a27')
        eye((.037,-s*.005,.003),(.024,r*.779,r*.79),'1c1621')
        eye((.057,-.012,.021),(.009,.014,.014),'fffdf6',10,7)
        eye((.056,.016,-.009),(.006,.006,.006),'fffadc',8,5)
        if dach or sch or french:
            base=p+V((-.016,0,.084))
            if sch:
                sweep([base+V((.039,-s*.069,.014)),base+V((.025,-s*.017,.024)),base+V((0,s*.036,.027)),base+V((-.043,s*.102,-.024))],
                      [.017,.045,.036,.006],bib,basis=(0,0,1))
            else:orb(base,(.035,.05,.021),bib if dach else coat,base=rot(.201*s,0,sideangle),n=12,m=6)
        # Drop ears and upright ears have different cross-sections, both bend at the poll.
        ear='Ear'+suffix
        if chi or pom or corgi or french:
            a=ears*(.836 if chi else .878 if corgi else 1.)
            shape=[(0,.092,.055),(.077,.147,.060),(.18,.136,.047),(.275,.111,.04),(.324,.092,.029),(.357,.067,.021),(.381,.037,.012),(.388,.011,.004)] if french else [
                (0,.095,.058),(.07,.144,.059),(.16,.141,.048),(.25,.122,.044),(.335,.088,.033),(.395,.052,.024),(.422,.011,.007)]
            tilt=.178 if french else .412 if pom else .555 if corgi else .63
            shaft=bones[ear][0]+V((0,0,-.032))
            def leaf(d,kind):
                points=[]
                for i,(t,r,k) in enumerate(shape):
                    t=(t*.725+.063) if d else t
                    r*=.73 if d else 1.
                    line=shaft+V((.045-.094*t,s*a*tilt*t,t*a))
                    u=V((-.27*s,1,-s*tilt*.72)).normalized()
                    v=V((1,.27*s,0)).normalized()
                    if d:line+=v*((1-t)*.060)
                    points.append([line+u*(r*a*cos(TAU*j/16))-v*((.009 if d else k)*sin(TAU*j/16)) for j in range(16)])
                rings(points,ear,kind)
            leaf(False,shade if dach or french else coat)
            leaf(True,inner)
        else:
            base=bones[ear][0]
            drop=.460 if dach or mal else .381 if po else .235
            thick=.096 if po else .067 if mal else .045
            path=[base+V((-.021,-s*.061,-.002)),base+V((-.013,s*.027,.016)),base+V((-.029,s*.083,-drop*.195)),base+V((-.031,s*.118,-drop*.544)),base+V((-.028,s*.113,-drop*.874)),base+V((-.026,s*.104,-drop)),base+V((-.024,s*.105,-drop*1.037))]
            if sch:
                path=[p+V((.213*(i/6),0,.054)) for i,p in enumerate(path)]
            wid=.125 if not mal else .149
            sweep(path,[(r*wid,q*thick) for r,q in [(.55,.634),(.86,.865),(.995,.961),(1.063,1),(.88,.85),(.531,.51),(.225,.26)]],
                  trim if mal else shade,ear,n=16,basis=(1,0,0))
            if po:
                for j in range(7):
                    a=TAU*j/7
                    orb(path[4]+V((.077*cos(a),s*.031,.093*sin(a))),(.065,.069,.073),shade,ear,n=9,m=6)
        if sch:
            for j in range(4):
                u=j/3
                start=V((tip-.055-.135*u,s*(.047+.109*u),z+.009))
                sweep([start,start+V((.009,.016*s,-.105)),start+V((-.029,.014*s,-.192-.056*(1-u))),start+V((-.045,0,-.232-.059*(1-u)))],
                    [.049,.071,.041,.01],bib if j!=3 else trim,n=11)
        if pom:
            for i in range(6):
                t=i/5;r=V((fore+.22-.27*t,.142*s+.12*s*t,.99+.097*sin(t*pi)))
                sweep([r,r+V((-.041,s*.045,-.118)),r+V((-.071,s*.05,-.222)),r+V((-.123,s*.058,-.311))],
                [.091,.082,.064,.011],bib if i<3 else trim,'Neck',n=10)
        if mal:
            for i in range(7):
                t=i/6;r=V((rear-.075+(length+.117)*t,s*.167,.763))
                sweep([r,r+V((0,s*.038,-.186)),r+V((-.008,.035*s,-.417)),r+V((-.051,s*.053,-.507-.044*sin(9*t)**2))],
                      [(.067,.093),(.063,.125),(.041,.109),(.019,.055)],coat,'Fringe',n=9)
        if po:
            for fr in [True,False]:
                ref=legname(fr,s)
                hip,knee,ank,w=feet[ref]
                for j in range(6):
                    a=TAU*j/6
                    p=w+V((.063*cos(a),.066*sin(a),.092+.016*sin(3*a)))
                    orb(p,(.051,.052,.089),coat,ref+('Lower' if fr else 'Hock'),n=8,m=6)
def tail():
    global tailPts
    if dach:
        path=[(0,.813,.071),(-.119,.775,.057),(-.277,.692,.05),(-.466,.664,.042),(-.627,.690,.036),(-.776,.772,.021),(-.856,.851,.006)]
    elif corgi or french:
        path=[(0,.832,.078),(-.078,.818,.079),(-.123,.808,.064),(-.164,.793,.053),(-.190,.787,.043),(-.218,.801,.021),(-.228,.825,.006)]
    elif po or sch:
        path=[(0,.844,.063),(-.138,.893,.054),(-.220,1.002,.041),(-.237,1.12,.039),(-.233,1.21,.035),(-.208,1.297,.022),(-.171,1.351,.005)]
    elif pom or mal:
        path=[(0,.81,.087),(-.095,.922,.108),(-.072,1.083,.126),(.071,1.156,.147),(.262,1.146,.136),(.383,1.062,.091),(.449,.966,.025)]
    else:
        path=[(0,.824,.059),(-.159,.859,.049),(-.256,.984,.041),(-.239,1.128,.035),(-.139,1.224,.027),(-.003,1.249,.019),(.093,1.217,.006)]
    tailPts=[V((rear-.136+x,0,z)) for x,z,r in path]
    for i in range(3):bones['Tail'+str(i)]=(tailPts[2*i],'Tail'+str(i-1) if i else 'Body')
    def weight(i):
        return weights('Tail'+str(min(i//2,2)),'Tail'+str(min(i//2+1,2)),.4 if i%2 else 0)
    sweep(tailPts,[p[2] for p in path],coat,weight,n=13,fn=lambda i,j:bib if i>=4 and not (po or dach or french) else coat)
    if po:orb(tailPts[-2],(.107,.103,.118),coat,'Tail2',n=13,m=9)
    if pom or mal:
        for s in (-1,1):
            for i in range(3):
                off=V((0,s*(.038+i*.028),.021+.067*sin(pi*i/3)))
                piece=[v+off for v in tailPts[1:]]
                piece[-1]=piece[-1]+V((.044*i,0,-.021*i))
                sweep(piece,[.044,.063,.069,.074,.057,.007],bib if i==1 else trim,lambda j: weight(j+1),n=9)
def assemble():
    global rig,skin
    mesh=bpy.data.meshes.new(dog.title()+'_Coat')
    mesh.from_pydata([tuple(blender(p)*height) for p in pts],[],fs);mesh.update()
    # Keep sharp colour boundaries on face corners while smoothing the silhouette.
    vcol=mesh.color_attributes.new(name='Palette',type='BYTE_COLOR',domain='CORNER')
    for f,c in zip(mesh.polygons,cols):
        f.use_smooth=True
        for i in f.loop_indices:vcol.data[i].color=linear(c)
    bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free()
    mat=bpy.data.materials.new('Hidamari_Palette');mat.use_nodes=True;mat.use_backface_culling=True
    bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=1
    node=mat.node_tree.nodes.new('ShaderNodeVertexColor');node.layer_name='Palette';node.location=(-240,150)
    mat.node_tree.links.new(node.outputs[0],bs.inputs['Base Color'])
    mesh.materials.append(mat);skin=bpy.data.objects.new('Coat',mesh);bpy.context.collection.objects.link(skin)
    arm=bpy.data.armatures.new('Hidamari');rig=bpy.data.objects.new('Dog',arm);bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig;rig.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
    for key,(p,par) in bones.items():
        b=arm.edit_bones.new(key);b.head=height*blender(p);b.tail=b.head+V((0,.058*height,0))
        if par:b.parent=arm.edit_bones[par]
    bpy.ops.object.mode_set(mode='OBJECT')
    rig.data.display_type='STICK';skin.parent=rig;mod=skin.modifiers.new('Hidamari','ARMATURE');mod.object=rig
    groups={key:skin.vertex_groups.new(name=key) for key in bones}
    for i,w in enumerate(wg):
        ls=sorted([(f,n) for n,f in w.items() if f>1e-6],reverse=True)[:4];total=sum(f for f,n in ls)
        for f,n in ls:groups[n].add([i],f/total,'REPLACE')
    assert all(v.groups for v in mesh.vertices)
    rig.animation_data_create()
    for p in rig.pose.bones:p.rotation_mode='QUATERNION'
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active;space.shading.type='SOLID';space.shading.color_type='VERTEX';space.overlay.show_overlays=False
            space.region_3d.view_distance=height*3.;space.region_3d.view_location=V((0,0,height*.797))
def build(name):
    global dog,height,length,width,belly,hx,hz,rx,ry,rz,snout,leg,ears,coat,shade,bib,trim,inner,tongue,walk,run
    global chi,dach,po,pom,corgi,sch,french,mal,short
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps=30
    dog=name
    chi,dach,po,pom,corgi,sch,french,mal=[dog==x for x in data];short=dach or corgi
    height,length,width,belly,hx,hz,rx,ry,rz,snout,leg,ears,coat,shade,bib,trim,inner,tongue,walk,run=data[dog]
    define();v,f=body();v2,f2=skull()
    paint(coat,v,f,weightsBody,markings())
    paint(coat,v2,f2,lambda p:'Head',facePaint())
    detail();tail();assemble()
    clips=actions()
    path=OUT/'models'/dog
    bpy.context.scene.frame_set(0)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'src'/(dog+'.blend')),compress=True)
    bpy.ops.export_scene.gltf(filepath=str(path)+'.glb',export_format='GLB',export_yup=True,
      export_skins=True,export_animations=True,export_animation_mode='ACTIONS',export_force_sampling=True,
      export_vertex_color='MATERIAL',export_optimize_animation_size=True)
    skin.data.calc_loop_triangles();count=len(skin.data.loop_triangles)
    return dict(id=dog,height=height,clips=clips,walkSpeed=round(pace*height*30/walk,5),
                runSpeed=round(cadence*height*30/run,5),triangles=count)
def pose(clip,u):
    """Compute each joint's target in armature space; limbs use analytic IK."""
    T=TAU*u
    walk=clip=='Walk';run=clip=='Run';wag=clip=='Wag'
    bow=clip=='Bow';sit=clip=='Sit';eat=clip=='Eat';drink=clip=='Drink'
    active=walk or run
    # Hold the pose in the middle of the clip; use a smooth approach and release.
    hold=smooth(min(u,1-u)/(.298 if bow or sit else .225))
    b=hold if bow else 0.;q=hold if sit else 0.;d=hold if eat or drink else 0.
    amp=1.06 if chi or po else .91 if french or short else 1.
    # Coordinate chest and haunches; breath is slow and asymmetric.
    bob=.012*sin(T)+.003*sin(2*T)
    shift=.006*sin(T)
    tilt=.006*sin(T-.73)
    yaw=.013*sin(T);roll=0.
    if walk:
        bob=-.021+.021*cos(2*T-.45);shift=.018*sin(T-.74)
        tilt=.028*sin(2*T+.46);yaw=.041*sin(T+.82);roll=.019*sin(T)
    if run:
        bob=-.005+.057*sin(2*T-1.75)+.010*sin(T)
        tilt=.112*sin(T-.33);shift=.007*cos(T);yaw=.019*cos(T)
    if wag:
        shift=.037*sin(4*T);bob=.019*sin(4*T-.35);yaw=-.068*sin(4*T)
    if bow:
        tilt+=atan2(.365 if not short else .256,length)*b
        bob-=(.187 if not short else .138)*b
    if sit:
        tilt-=atan2(.442 if not short else .353,length)*q
        bob-=(.246 if not short else .207)*q
    if d:
        tilt+=(.193 if not short else .081 if dach else .126)*d
        bob-=.098*d
    R=rot(roll,tilt,yaw)
    origin=root+V((.043*d-.063*b-.131*q,shift,bob))
    transforms={}
    def place(id,pos,orientation):
        transforms[id]=(pos,orientation)
    def rigid(id,rr=Q()):
        p,par=bones[id]
        pp,pr=transforms[par]
        place(id,pp+pr@(p-bones[par][0]),pr@rr)
    place('Root',V(),Q());place('Body',origin,R)
    # Eating and drinking lower both shoulder and neck instead of stretching the snout.
    nod=.051*sin(T-.43);turn=.19*sin(T)+.104*sin(2*T-.16)
    cock=.073*sin(T+.48);neckTilt=.014*cos(T)
    if active:
        nod=(.042 if walk else .087)*sin(2*T-.85)
        neckTilt=(.023 if walk else .046)*sin(2*T-.78)+(.023 if walk else .159)
        turn=.061*sin(T+.43);cock=.031*sin(T)
    if wag:
        nod=-.103+.044*sin(4*T+.79);turn=.173*sin(2*T-.3);cock=.069*cos(2*T)
    if q or b:
        nod-=.17*q+.078*b;turn*=.691;cock+=.13*q*sin(T)
        neckTilt+=.345*b+.044*q
    if d:
        wave=sin((7 if drink else 5)*T)
        neckTilt=d*( .669 if dach else .896 if corgi else 1.254 if po or pom or mal or french else 1.152)+.038*wave*d
        nod+=d*((.679 if dach else .78 if corgi else .866)+.041*wave);turn*=1-.817*d;cock*=1-.84*d
    rigid('Neck',rot(0,neckTilt-tilt*.63,turn*.333))
    # Counter-rotate head so the gaze remains steady during a stride.
    rigid('Head',transforms['Neck'][1].inverted()@rot(cock,nod,turn))
    baseMouth=.16 if dach or sch else .77 if corgi or pom else .54
    aperture=baseMouth+.095*math.sin(2*T-.16)
    if active:aperture=.71+.114*sin(2*T-.63) if run else baseMouth+.06*sin(2*T)
    if wag:aperture=.845+.12*sin(4*T)
    if bow:aperture+=.32*b
    if q:aperture*=1-.801*q
    if d:aperture=d*(.38+.29*sin((7 if drink else 5)*T))+(1-d)*aperture
    rigid('Fringe',rot(0,.26*q-.12*b,0))
    rigid('Jaw',rot(0,-.095+.211*aperture,0))
    rigid('Tongue',rot(0,.08*sin(T*2),0))
    rigid('Mouth')
    # One deliberate blink, never a machine-gun flash at the gait loop boundary.
    blink=0. if active else smooth(1-abs(u-(.42 if sit else .72))/.039)
    for s in (-1,1):
        side='L' if s>0 else 'R'
        flop=cos(2*T-.49+s*.42)*(.139 if run else .081 if walk else .02)
        if not active:flop+=.05*math.sin(2*T+s*.26)
        earLag=-.537*d if (dach or po or sch or mal) else -.098*d
        rigid('Ear'+side,rot(s*flop*.59,flop+earLag,-s*.036*cos(T+.74)))
        rigid('Eye'+side)
    for i in range(3):
        hzTail=(4 if wag or bow else 1 if active else 2)
        wave=sin(hzTail*T-.52*i)
        swish=.395 if wag or b else .123 if active else .191
        if pom or mal:swish*=.565
        rigid('Tail'+str(i),rot(-wave*swish*.59,.081*sin(2*T-i*.4)+(.31*q if dach and i==0 else -.052*q),wave*swish*(.79 if i else 1.)))
    for ref,(hip,elbow,ankle,wrist) in feet.items():
        fr=ref.startswith('Fore');s=1 if ref[-1]=='L' else -1
        top=origin+R@(hip-root)
        foot=wrist.copy()
        stride=pace if walk else cadence
        phase=0.;raisePaw=0.;toeAngle=0.
        if active:
            # Lateral sequence at a walk; staggered fore and hind pairs in canter.
            offset=((.26 if fr else .0)+(.5 if s>0 else .0)) if walk else ((.504 if fr else .0)+(.115 if s>0 else .0))
            phase=(u-offset)%1.
            stance=.603 if walk else .337
            if phase<stance:
                foot.x+=stride*(stance*.5-phase)
            else:
                f=(phase-stance)/(1-stance)
                # C1 horizontal velocity at toe-off and paw strike.
                foot.x+=stride*(stance*(smooth(f)-.5)-(1-stance)*f*(1-f)*(1-2*f))
                raisePaw=sin(pi*f)**2
                foot.z+=raisePaw*(.112 if walk else .192)*amp*(.80 if short else 1.)
                toeAngle=raisePaw*(.358 if walk else .52)*cos(pi*f-.64)
            top.x+=.036*cos(TAU*(phase-.001))
        if fr:
            foot.x+=.212*b-.063*q+.036*d
            foot.y+=s*.027*b
        else:
            foot.x+=.303*q-.027*b
            foot.y+=s*.041*q
        lower=foot
        if not fr:
            # Hind feet roll through the metatarsus; hock trails the planted paw.
            flex=.089*raisePaw+.113*q
            lower=foot+V((ankle.x-wrist.x-flex,0,(ankle.z-wrist.z)*(1.-.73*q)-.027*raisePaw))
        vec=lower-top;lengthIK=vec.length
        first=(elbow-hip).length;second=(ankle-elbow).length
        a=clamp((first**2-second**2+lengthIK**2)/(2*lengthIK),.025,lengthIK-.02)
        ring=sqrt(max(.0015,first*first-a*a))
        a=min(lengthIK-.03,a)
        # Soft extension at full reach. The paw never floats or moves vertically in stance.
        bend=V((-vec.z,0,vec.x)).normalized()*(-1 if fr else 1)
        mid=top+vec.normalized()*a+bend*ring
        mid.z=max(mid.z,.138 if fr else .122)
        def angle(a):return atan2(-a.x,-a.z)
        def rotsegment(a,b):return rot(0,angle(b)-angle(a),0.)
        place(ref+'Upper',top,rotsegment(elbow-hip,mid-top))
        place(ref+'Lower',mid,rotsegment(ankle-elbow,lower-mid))
        if not fr:place(ref+'Hock',lower,rotsegment(wrist-ankle,foot-lower))
        place(ref+'Paw',foot,rot(0,toeAngle,0))
    # Convert armature-space targets to parent-space delta channels.
    result={}
    for name,(p,par) in bones.items():
        pos,orient=transforms[name]
        if par:
            pp,pr=transforms[par];delta=pr.inverted()@(pos-pp)-(p-bones[par][0])
            orient=pr.inverted()@orient
        else:delta=pos-p
        scale=(1,1,1)
        if name=='Fringe':scale=(1,1,1-.366*b-.388*q-.099*d)
        if name.startswith('Eye'):scale=(1,1,1.-.929*blink)
        if name=='Tongue':
            scale=(1.,clamp(.5+aperture*.625,.47,1.),clamp(.31+.80*aperture,.3,1.))
        quat=Q((orient.w,orient.y,-orient.x,orient.z))
        if quat.w<0:quat.negate()
        result[name]=(blender(delta)*height,quat,scale)
    return result
def actions():
    clips={'Idle':120,'Walk':walk,'Run':run,'Wag':63,'Bow':76,'Eat':90,'Drink':96,'Sit':117}
    for clip,dur in clips.items():
        action=bpy.data.actions.new(clip);action.use_fake_user=True
        rig.animation_data.action=action
        samples=[pose(clip,f/dur) for f in range(dur)];samples.append(samples[0])
        for name in bones:
            for ch,prop in enumerate(('location','rotation_quaternion','scale')):
                for i in range(len(samples[0][name][ch])):
                    vals=[sample[name][ch][i] for sample in samples]
                    if max(vals)-min(vals)<1e-6 and abs(vals[0]-int(ch==2 or (ch==1 and i==0)))<1e-6:continue
                    fc=action.fcurves.new('pose.bones["'+name+'"].'+prop,index=i,action_group=name)
                    fc.keyframe_points.add(len(samples))
                    for k,(pt,val) in enumerate(zip(fc.keyframe_points,vals)):
                        pt.co=(k,val);pt.interpolation='LINEAR'
                    fc.update()
    rig.animation_data.action=bpy.data.actions['Idle']
    bpy.context.scene.frame_start=0;bpy.context.scene.frame_end=clips['Idle']
    return {k:f/30 for k,f in clips.items()}
if __name__=='__main__':
    names=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else list(data)
    jf=OUT/'breeds.json'
    info={d['id']:d for d in json.loads(jf.read_text())} if jf.exists() else {}
    for name in names:
        print('BUILD',name,flush=True)
        info[name]=build(name);print(info[name],flush=True)
        jf.write_text(json.dumps([info[n] for n in data if n in info],indent=2)+'\n')
