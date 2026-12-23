"""Build an original, editable blue educational figure.

Blender rest space is Z up with the face toward -Y. glTF export is Y up,
face +Z. All visible parts are weighted to an actual Blender armature.
"""
import bpy
import math
import json
from mathutils import Vector
from pathlib import Path

ROOT = Path(__file__).resolve().parent
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for block in bpy.data.meshes:
    if block.users == 0:
        bpy.data.meshes.remove(block)

def material(name, rgb, rough=.47, metal=.06, coat=.16):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*rgb,1)
    m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*rgb,1)
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Coat Weight'].default_value=coat
    bs.inputs['Coat Roughness'].default_value=.29
    return m

blue=material('01 • satin cerulean enamel',(.055,.35,.52),.46,.09,.20)
blue_top=material('02 • shoulder cyan',(.068,.385,.54),.48,.06,.18)
blue_dark=material('03 • deep blue joints',(.025,.16,.27),.54,.08,.11)
blue_mid=material('04 • muted collar blue',(.059,.275,.40),.54,.04,.11)
shorts=material('05 • fitted indigo hip shell',(.012,.105,.18),.61,.03,.06)
sole=material('06 • shoe sole',(.018,.11,.19),.65,.04,.05)
face_dark=material('07 • ink facial marks',(.009,.060,.087),.67,.0,.035)
eye_glint=material('08 • subtle eye light',(.48,.73,.79),.44,.0,.0)
cheek=material('09 • muted cheek',(.23,.35,.39),.7,.0,.0)

# Joint locations. A front-facing right arm is negative X.
S={
 'root':((0,0,0),(0,0,.1),None),
 'pelvis':((0,0,.88),(0,0,1.03),'root'),
 'spine_lower':((0,0,1.03),(0,0,1.22),'pelvis'),
 'spine_upper':((0,0,1.22),(0,0,1.47),'spine_lower'),
 'neck':((0,0,1.47),(0,0,1.55),'spine_upper'),
 'head':((0,0,1.55),(0,0,1.77),'neck')
}
for side,sign in [('R',-1),('L',1)]:
    S.update({
       f'shoulder.{side}':((sign*.175,0,1.43),(sign*.235,0,1.395),'spine_upper'),
       f'upper_arm.{side}':((sign*.235,0,1.395),(sign*.275,0,1.165),f'shoulder.{side}'),
       f'forearm.{side}':((sign*.275,0,1.165),(sign*.245,-.014,.924),f'upper_arm.{side}'),
       f'hand.{side}':((sign*.245,-.014,.924),(sign*.240,-.032,.83),f'forearm.{side}'),
       f'thigh.{side}':((sign*.115,.005,.87),(sign*.14,-.015,.495),'pelvis'),
       f'shin.{side}':((sign*.14,-.015,.495),(sign*.13,-.035,.114),f'thigh.{side}'),
       f'foot.{side}':((sign*.13,-.035,.114),(sign*.13,-.115,.066),f'shin.{side}'),
       f'toe.{side}':((sign*.13,-.115,.066),(sign*.13,-.21,.055),f'foot.{side}')
    })
    for finger,offset in [('thumb',sign*.055),('index',sign*.035),('middle',sign*.012),('ring',-sign*.018),('pinky',-sign*.047)]:
        x=sign*.240+offset
        if finger=='thumb':
            joints=[(x,-.065,.872),(x+sign*.020,-.078,.852),
                    (x+sign*.034,-.084,.832),(x+sign*.046,-.079,.813)]
        else:
            heights={'index':(.793,.774,.756),'middle':(.788,.765,.744),
                     'ring':(.792,.772,.757),'pinky':(.800,.785,.772)}[finger]
            joints=[(x,-.050,.817),(x,-.063,heights[0]),
                    (x,-.070,heights[1]),(x,-.061,heights[2])]
        parent=f'hand.{side}'
        for seg in range(3):
            n=f'{finger}_{seg+1:02d}.{side}'
            S[n]=(joints[seg],joints[seg+1],parent)
            parent=n

arm_data=bpy.data.armatures.new('BehaviorFigure Armature')
rig=bpy.data.objects.new('Rig',arm_data)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name,(a,b,parent) in S.items():
    bone=arm_data.edit_bones.new(name)
    bone.head=a
    bone.tail=b
    bone.use_deform=True
for name,(_,_,parent) in S.items():
    if parent:
        arm_data.edit_bones[name].parent=arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
rig.select_set(False)

def mesh(name, vertices, faces, mat, bone, subdivision=0):
    geo=bpy.data.meshes.new(name)
    geo.from_pydata(vertices,[],faces)
    geo.update()
    o=bpy.data.objects.new(name,geo)
    bpy.context.collection.objects.link(o)
    o.parent=rig
    o.data.materials.append(mat)
    for poly in o.data.polygons:
        poly.use_smooth=True
    vg=o.vertex_groups.new(name=bone)
    vg.add(list(range(len(vertices))),1.0,'REPLACE')
    modifier=o.modifiers.new('Rigged skin','ARMATURE')
    modifier.object=rig
    if subdivision:
        smooth=o.modifiers.new('Smooth organic contour','SUBSURF')
        smooth.levels=subdivision
        smooth.render_levels=subdivision
    return o

def ellipsoid(name,center,radii,mat,bone,segments=24,rings=14):
    vertices=[];faces=[]
    for j in range(rings+1):
        ang=math.pi*j/rings
        for i in range(segments):
            p=2*math.pi*i/segments
            vertices.append((center[0]+radii[0]*math.sin(ang)*math.cos(p),
                             center[1]+radii[1]*math.sin(ang)*math.sin(p),
                             center[2]+radii[2]*math.cos(ang)))
    for j in range(rings):
        for i in range(segments):
            a=j*segments+i;b=j*segments+(i+1)%segments
            c=(j+1)*segments+(i+1)%segments;d=(j+1)*segments+i
            faces.append((a,d,c,b))
    return mesh(name,vertices,faces,mat,bone)

def z_loft(name,levels,mat,bone,n=28,phase=0,shape=None):
    """Ring sections level = (z, x radius, y radius, x center, y center)."""
    vertices=[];faces=[]
    if len(levels)>3:
        smoothed=[]
        for j in range(len(levels)-1):
            p0=levels[max(0,j-1)]
            p1=levels[j]
            p2=levels[j+1]
            p3=levels[min(len(levels)-1,j+2)]
            for k in range(4):
                t=k/4
                point=[]
                for c in range(5):
                    v=.5*((2*p1[c])+(-p0[c]+p2[c])*t+
                          (2*p0[c]-5*p1[c]+4*p2[c]-p3[c])*t*t+
                          (-p0[c]+3*p1[c]-3*p2[c]+p3[c])*t*t*t)
                    point.append(v)
                smoothed.append(tuple(point))
        smoothed.append(levels[-1])
        levels=smoothed
    for j,(z,rx,ry,cx,cy) in enumerate(levels):
        for i in range(n):
            p=phase+2*math.pi*i/n
            x=rx*math.cos(p);y=ry*math.sin(p)
            if shape:
                x,y=shape(x,y,z,p)
            vertices.append((cx+x,cy+y,z))
    for j in range(len(levels)-1):
        for i in range(n):
            a=j*n+i;b=j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    faces.append(tuple(reversed(range(n))))
    faces.append(tuple((len(levels)-1)*n+i for i in range(n)))
    return mesh(name,vertices,faces,mat,bone)

def link_loft(name,a,b,profile,mat,bone,n=20):
    """Profile sample = (axial fraction, horizontal radius, depth radius)."""
    a,b=Vector(a),Vector(b)
    axis=(b-a).normalized()
    helper=Vector((0,1,0))
    if abs(axis.dot(helper))>.97:helper=Vector((1,0,0))
    u=axis.cross(helper).normalized();v=axis.cross(u).normalized()
    vertices=[];faces=[]
    for f,r1,r2 in profile:
        center=a.lerp(b,f)
        for i in range(n):
            p=math.tau*i/n
            point=center+u*math.cos(p)*r1+v*math.sin(p)*r2
            vertices.append(point)
    for j in range(len(profile)-1):
        for i in range(n):
            faces.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    faces.append(tuple(reversed(range(n))))
    faces.append(tuple((len(profile)-1)*n+i for i in range(n)))
    return mesh(name,vertices,faces,mat,bone)

def tube(name,points,radius,mat,bone,n=8):
    # A small tube as a single skinned mesh.
    vertices=[];faces=[]
    for j,p in enumerate(points):
        p=Vector(p);t=(Vector(points[min(j+1,len(points)-1)])-Vector(points[max(0,j-1)])).normalized()
        v=t.cross(Vector((0,0,1)))
        if v.length<.1:v=t.cross(Vector((1,0,0)))
        v.normalize();u=v.cross(t).normalized()
        for i in range(n):
            theta=math.tau*i/n
            vertices.append(p+radius*(u*math.cos(theta)+v*math.sin(theta)))
    for j in range(len(points)-1):
        for i in range(n):
            faces.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    faces.append(tuple(reversed(range(n))))
    faces.append(tuple((len(points)-1)*n+i for i in range(n)))
    return mesh(name,vertices,faces,mat,bone)

def shoe_loft(name,sections,mat,bone,n=28):
    """A shaped shoe last from heel to toe, cross sections in the XZ plane."""
    vertices=[];faces=[]
    for y,half_w,zc,half_h,x in sections:
        for i in range(n):
            a=math.tau*i/n
            vertices.append((x+half_w*math.cos(a),y,zc+half_h*math.sin(a)))
    for j in range(len(sections)-1):
        for i in range(n):
            faces.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    faces.append(tuple(reversed(range(n))))
    faces.append(tuple((len(sections)-1)*n+i for i in range(n)))
    return mesh(name,vertices,faces,mat,bone)

# A continuous breast and waist silhouette. A restrained shell split is visible at the waist.
z_loft('Chest • sculpted sternum and ribcage',[
 (1.02,.151,.090,0,.008),(1.075,.167,.103,0,.006),(1.14,.183,.113,0,.008),
 (1.22,.196,.119,0,.006),(1.31,.213,.126,0,.001),(1.39,.231,.119,0,0),
 (1.43,.187,.101,0,0),(1.47,.105,.082,0,0)],blue,'spine_upper')
z_loft('Waist • articulated abdomen',[
 (.895,.139,.087,0,.006),(.945,.148,.087,0,.007),(1.01,.145,.087,0,.007),
 (1.08,.151,.090,0,.004),(1.13,.145,.083,0,.003)],blue_mid,'spine_lower')
z_loft('Hip • fitted deep blue shell',[
 (.835,.13,.094,0,.008),(.87,.172,.116,0,.001),(.93,.180,.122,0,.002),
 (.99,.167,.111,0,.002),(1.015,.147,.097,0,.001)],shorts,'pelvis')
z_loft('Waist • subtle joint seam',[(1.006,.154,.097,0,.004),(1.011,.158,.099,0,.004),(1.020,.157,.098,0,.004)],blue_dark,'pelvis')
z_loft('Neck • natural trapezius bridge',[
 (1.445,.094,.074,0,0),(1.49,.070,.063,0,0),(1.56,.068,.057,0,0),(1.60,.073,.064,0,0)],blue_mid,'neck')
z_loft('Collar • soft contour',[(1.487,.081,.070,0,0),(1.493,.082,.071,0,0),(1.503,.077,.068,0,0)],blue_dark,'neck')

# Character head has flat-ish sides, a forehead and a chin instead of a sphere.
def head_shape(x,y,z,p):
    x*=1-.10*abs(math.cos(p))**8
    if z<1.633:
        x*=.92+.08*(z-1.54)/.093
        y*=.90+.10*(z-1.54)/.093
    if y<0:
        y-=.009*math.exp(-((z-1.680)/.045)**2)*max(0,1-abs(x)/.16)
    if y<0:
        y-=.009*math.exp(-(x/.029)**2-((z-1.646)/.027)**2)
        y-=.004*math.exp(-(x/.020)**2-((z-1.684)/.040)**2)
        y-=.010*math.exp(-(x/.080)**2-((z-1.572)/.018)**2)
    return x,y
HEAD_LEVELS=[
 (1.542,.052,.063,0,-.004),(1.565,.098,.091,0,-.005),
 (1.594,.133,.101,0,-.004),(1.635,.148,.107,0,-.003),
 (1.675,.151,.110,0,-.002),(1.715,.145,.111,0,.002),
 (1.750,.127,.102,0,.003),(1.773,.109,.087,0,.006),
 (1.785,.087,.071,0,.007),(1.793,.065,.055,0,.007),
 (1.798,.041,.039,0,.007),(1.800,.015,.017,0,.007),
 (1.8005,.001,.001,0,.007)]
z_loft('Head • rounded square brow and tapered jaw',HEAD_LEVELS,blue,'head',n=48,shape=head_shape)
for side,sgn in [('R',-1),('L',1)]:
    x=sgn*.147
    ellipsoid(f'Ear • rim.{side}',(sgn*.145,.001,1.657),(.010,.017,.031),blue,'head')
    ellipsoid(f'Ear • inner fold.{side}',(sgn*.153,-.013,1.657),(.002,.008,.018),blue_dark,'head')
    # eyes are compact ink ovals set directly against the face
    ellipsoid(f'Eye • dark inset.{side}',(sgn*.058,-.112,1.687),(.014,.004,.020),face_dark,'head')
    ellipsoid(f'Eye • soft glint.{side}',(sgn*.055,-.119,1.696),(.003,.001,.004),eye_glint,'head')
    lid=ellipsoid(f'Eye_Lid.{side}',(sgn*.058,-.119,1.688),(.016,.004,.003),blue_dark,'head')
    lid.hide_render=True
    brow=tube(f'Brow.{side}',[
        (sgn*.032,-.106,1.741),(sgn*.041,-.106,1.746),
        (sgn*.052,-.106,1.748),(sgn*.063,-.103,1.746),
        (sgn*.075,-.100,1.741)],.0043,face_dark,'head')
neutral=tube('Mouth_Neutral',[
    (-.033,-.111,1.604),(-.016,-.115,1.600),(0,-.117,1.599),
    (.016,-.115,1.600),(.033,-.111,1.604)],.0040,face_dark,'head')
smile=tube('Mouth_Smile',[
    (-.045,-.107,1.616),(-.028,-.115,1.602),(0,-.119,1.593),
    (.028,-.115,1.602),(.045,-.107,1.616)],.0044,face_dark,'head')
smile.hide_render=True
cough=ellipsoid('Mouth_Cough',(0,-.116,1.605),(.014,.005,.021),face_dark,'head')
cough.hide_render=True

def front_surface(x,z):
    lo=HEAD_LEVELS[0];hi=HEAD_LEVELS[-1]
    for a,b in zip(HEAD_LEVELS,HEAD_LEVELS[1:]):
        if a[0]<=z<=b[0]:
            lo,hi=a,b
            break
    q=max(0,min(1,(z-lo[0])/(hi[0]-lo[0])))
    rx=lo[1]*(1-q)+hi[1]*q
    ry=lo[2]*(1-q)+hi[2]*q
    cy=lo[4]*(1-q)+hi[4]*q
    cosv=min(.999,max(-.999,x/max(rx,.001)))
    for _ in range(4):
        cosv=min(.999,max(-.999,x/max(rx*(1-.10*abs(cosv)**8),.001)))
    y=cy-ry*math.sqrt(max(0,1-cosv*cosv))
    if z<1.633:
        y=cy+(y-cy)*(.90+.10*(z-1.54)/.093)
    y-=.009*math.exp(-((z-1.680)/.045)**2)*max(0,1-abs(x)/.16)
    y-=.009*math.exp(-(x/.029)**2-((z-1.646)/.027)**2)
    y-=.004*math.exp(-(x/.020)**2-((z-1.684)/.040)**2)
    y-=.010*math.exp(-(x/.080)**2-((z-1.572)/.018)**2)
    return y

ellipsoid('Nose • tiny rounded highlight',
          (0,front_surface(0,1.642)-.004,1.642),
          (.013,.010,.011),blue_top,'head')

for o in list(bpy.data.objects):
    if not o.type=='MESH':
        continue
    if not o.name.startswith(('Eye •','Eye_Lid.','Brow.','Cheek •','Mouth_')):
        continue
    ys=[v.co.y for v in o.data.vertices]
    mid=(max(ys)+min(ys))*.5
    thickness=max(max(ys)-min(ys),.0001)
    for v in o.data.vertices:
        v.co.y=front_surface(v.co.x,v.co.z)-.002+(v.co.y-mid)/thickness*.0010
    o.data.update()

def shape_key(o,name,transform,default=0):
    if o.data.shape_keys is None:
        o.shape_key_add(name='Basis',from_mix=False)
    key=o.shape_key_add(name=name,from_mix=False)
    for i,point in enumerate(key.data):
        point.co=transform(o.data.vertices[i].co.copy())
    key.value=default
    key.slider_min=0
    key.slider_max=1
    return key

for o in list(bpy.data.objects):
    n=o.name
    if n in ('Mouth_Smile','Mouth_Cough','Eye_Lid.R','Eye_Lid.L'):
        coords=[v.co.copy() for v in o.data.vertices]
        center=sum(coords,Vector())/len(coords)
        # Hidden target retracts beneath the head and contracts to subpixel size.
        shape_key(o,'Hide',lambda co,c=center:c+(co-c)*.015+Vector((0,.050,0)),1)
    elif n=='Mouth_Neutral':
        coords=[v.co.copy() for v in o.data.vertices]
        center=sum(coords,Vector())/len(coords)
        shape_key(o,'Hide',lambda co,c=center:c+(co-c)*.015+Vector((0,.050,0)),0)
    elif n.startswith('Eye • dark inset.') or n.startswith('Eye • soft glint.'):
        coords=[v.co.copy() for v in o.data.vertices]
        center=sum(coords,Vector())/len(coords)
        shape_key(o,'Blink',lambda co,c=center:Vector((co.x,co.y,c.z+(co.z-c.z)*.06)),0)
    elif n.startswith('Brow.'):
        coords=[v.co.copy() for v in o.data.vertices]
        cx=sum(v.x for v in coords)/len(coords)
        side=1 if '.L' in n else -1
        shape_key(o,'Concern',lambda co,c=cx,s=side:Vector((co.x,co.y,co.z+.008*(c-co.x)*s/.05)),0)

def joint(name,a,rx,ry=None,rz=None,mat=None,bone=None):
    if isinstance(rx,tuple):
        rx,ry,rz,mat,bone=rx[0],rx[1],rx[2],ry,rz
    return ellipsoid(name,a,(rx,ry,rz),mat,bone,segments=24,rings=12)

for side,sgn in [('R',-1),('L',1)]:
    sh=Vector(S[f'upper_arm.{side}'][0]);el=Vector(S[f'forearm.{side}'][0])
    wr=Vector(S[f'hand.{side}'][0])
    joint(f'Shoulder • softly bevelled joint.{side}',sh,(.059,.063,.066),blue_top,f'shoulder.{side}')
    # understated circumferential collar signifies motion without a hard gap
    joint(f'Shoulder • inner socket.{side}',sh,(.053,.055,.052),blue_dark,f'shoulder.{side}')
    link_loft(f'Upper arm • contoured.{side}',sh,el,[
        (-.07,.057,.060),(.04,.064,.061),(.23,.065,.062),(.45,.061,.058),
        (.70,.056,.055),(.91,.051,.051),(1.03,.053,.052)],blue,f'upper_arm.{side}')
    joint(f'Elbow • inset ball.{side}',el,(.050,.049,.051),blue_mid,f'forearm.{side}')
    link_loft(f'Forearm • anatomical taper.{side}',el,wr,[
        (-.06,.048,.049),(.06,.053,.052),(.24,.057,.056),(.40,.055,.053),
        (.66,.050,.048),(.87,.043,.042),(1.03,.041,.041)],blue_top,f'forearm.{side}')
    joint(f'Wrist • soft cuff.{side}',wr,(.041,.041,.040),blue_mid,f'hand.{side}')
    # Palm includes a continuous thenar web so the thumb grows out of the hand.
    def palm_shape(x,y,z,p,s=sgn):
        out=max(0,s*math.cos(p))
        envelope=math.exp(-((z-.852)/.034)**2)
        return x+s*.019*out*envelope,y-.005*out*envelope
    z_loft(f'Palm • metacarpal contour.{side}',[
      (.795,.040,.021,sgn*.242,-.047),(.814,.053,.024,sgn*.242,-.044),
      (.853,.061,.027,sgn*.245,-.039),(.883,.050,.025,sgn*.245,-.029),
      (.924,.036,.021,sgn*.245,-.014)],blue,f'hand.{side}',n=30,shape=palm_shape)
    for finger in ('thumb','index','middle','ring','pinky'):
        for seg in range(1,4):
            n=f'{finger}_{seg:02d}.{side}'
            a,b,_=S[n]
            rad={'thumb':.021,'index':.013,'middle':.014,'ring':.013,'pinky':.011}[finger]
            link_loft(f'{finger.capitalize()} • phalanx {seg}.{side}',a,b,[
              (0,rad*.87,rad*.92),(.12,rad,rad),(.42,rad*.92,rad*.89),
              (.77,rad*.81,rad*.79),(1,rad*.78,rad*.79)],blue_top,n,n=12)
            joint(f'{finger.capitalize()} • knuckle {seg}.{side}',b,rad*.79,rad*.79,rad*.79,blue,n)
    hip=Vector(S[f'thigh.{side}'][0]);knee=Vector(S[f'shin.{side}'][0])
    ankle=Vector(S[f'foot.{side}'][0])
    joint(f'Hip • recessed socket.{side}',hip,(.072,.068,.070),shorts,f'thigh.{side}')
    z_loft(f'Shorts • fitted leg sleeve.{side}',[
        (.754,.118,.104,sgn*.115,0),(.775,.124,.108,sgn*.115,0),
        (.831,.125,.110,sgn*.115,.003),(.865,.115,.106,sgn*.115,.004),
        (.891,.112,.104,sgn*.115,.004),(.919,.088,.083,sgn*.115,.004)],shorts,f'thigh.{side}',n=28)
    z_loft(f'Shorts • stitched cuff.{side}',[
        (.755,.119,.105,sgn*.115,0),(.763,.126,.109,sgn*.115,0),
        (.776,.127,.110,sgn*.115,0)],blue_dark,f'thigh.{side}',n=24)
    tube(f'Shorts • side seam.{side}',[
        (sgn*.241,0,.777),(sgn*.245,.003,.807),
        (sgn*.236,.003,.841)],.0022,blue_mid,f'thigh.{side}')
    link_loft(f'Thigh • long rounded taper.{side}',hip,knee,[
      (-.015,.083,.086),(.07,.102,.092),(.24,.104,.091),(.50,.088,.080),
      (.74,.070,.069),(.94,.063,.061),(1.035,.064,.060)],blue,f'thigh.{side}')
    joint(f'Knee • recessed moving cap.{side}',knee,(.067,.068,.068),blue_top,f'shin.{side}')
    link_loft(f'Shin • calf to ankle.{side}',knee,ankle,[
      (-.01,.063,.062),(.08,.063,.063),(.30,.072,.075),(.43,.074,.071),
      (.67,.055,.054),(.89,.044,.047),(1.02,.048,.048)],blue,f'shin.{side}')
    joint(f'Ankle • band.{side}',ankle,(.050,.053,.052),blue_mid,f'foot.{side}')
    # shoe stretches forward and keeps all toes entirely under the body
    shoe_loft(f'Foot • tailored ankle to toe.{side}',[
        (.033,.044,.067,.038,sgn*.13),(-.024,.061,.072,.052,sgn*.13),
        (-.075,.068,.069,.048,sgn*.13),(-.155,.076,.063,.041,sgn*.13),
        (-.222,.074,.051,.030,sgn*.13),(-.272,.066,.039,.022,sgn*.13),
        (-.290,.050,.034,.014,sgn*.13)],blue_mid,f'foot.{side}')
    shoe_loft(f'Shoe • bevelled low sole.{side}',[
        (.035,.045,.019,.009,sgn*.13),(-.024,.064,.019,.011,sgn*.13),
        (-.075,.072,.018,.010,sgn*.13),(-.155,.080,.018,.009,sgn*.13),
        (-.222,.078,.017,.008,sgn*.13),(-.274,.068,.017,.007,sgn*.13),
        (-.293,.051,.017,.005,sgn*.13)],sole,f'foot.{side}')
    tube(f'Shoe • fine upper seam.{side}',[
        (sgn*.193,-.03,.043),(sgn*.205,-.08,.040),
        (sgn*.210,-.14,.035),(sgn*.199,-.20,.031)],.002,blue_top,f'foot.{side}')

def landmark(name,point,bone):
    o=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(o)
    o.empty_display_type='PLAIN_AXES'
    o.empty_display_size=.018
    o.parent=rig
    o.parent_type='BONE'
    o.parent_bone=bone
    bpy.context.view_layer.update()
    o.matrix_world.translation=point
    return o

landmark('Mouth_Target',(0,-.1083184863846361,1.605),'head')
landmark('Palm_Target.R',(-.245,-.09,.846),'hand.R')
landmark('Palm_Target.L',(.245,-.09,.846),'hand.L')
landmark('Elbow_Target.R',(-.275,-.064,1.165),'forearm.R')
landmark('Elbow_Target.L',(.275,-.064,1.165),'forearm.L')
# grip is an external fixed prop target, not a child of the animated body.
grip=bpy.data.objects.new('Grip_Target.R',None)
bpy.context.collection.objects.link(grip)
grip.empty_display_type='PLAIN_AXES'
grip.empty_display_size=.018
grip.location=(-.66,-.09,1.08)
rig['model_contract']=json.dumps({'height_m':1.8,'front':'Blender -Y, glTF +Z','ground':0,'handedness':'right arm -X','expression_nodes':['Eye_Lid.R','Eye_Lid.L','Brow.R','Brow.L','Mouth_Neutral','Mouth_Smile','Mouth_Cough'],'morph_targets':['Hide','Blink','Concern']},ensure_ascii=False)
(ROOT/'model_contract.json').write_text(json.dumps({
    'unit':'meters','height':1.8,'coordinate_system':{'blender':'Z up, face -Y','gltf':'Y up, face +Z','right_arm':'-X'},
    'armature':'Rig',
    'bones':{name:{'head':a,'tail':b,'parent':parent} for name,(a,b,parent) in S.items()},
    'landmarks':{
        'Mouth_Target':(0,-.1083184863846361,1.605),
        'Palm_Target.R':(-.245,-.09,.846),
        'Palm_Target.L':(.245,-.09,.846),
        'Elbow_Target.R':(-.275,-.064,1.165),
        'Elbow_Target.L':(.275,-.064,1.165),
        'Grip_Target.R':(-.66,-.09,1.08)},
    'expressions':{'neutral':'Mouth_Neutral','smile':'Mouth_Smile','cough':'Mouth_Cough',
                   'blink':['Eye_Lid.R','Eye_Lid.L'],'brows':['Brow.R','Brow.L'],
                   'morphs':{'Mouth_Neutral':{'Hide':0},'Mouth_Smile':{'Hide':1},
                             'Mouth_Cough':{'Hide':1},'Eye_Lid.R':{'Hide':1},
                             'Eye_Lid.L':{'Hide':1},'Eye • dark inset.R':{'Blink':0},
                             'Eye • dark inset.L':{'Blink':0},'Brow.R':{'Concern':0},
                             'Brow.L':{'Concern':0}}}
},indent=2,ensure_ascii=False),encoding='utf8')

# A quiet studio preview exists only in the editable .blend.
world=bpy.data.worlds.new('Deep petrol studio')
world.use_nodes=True
world.node_tree.nodes['Background'].inputs[0].default_value=(.012,.037,.067,1)
world.node_tree.nodes['Background'].inputs[1].default_value=.42
bpy.context.scene.world=world
def area(name,pos,power,color,size,target=(0,0,1.0)):
    data=bpy.data.lights.new(name,'AREA')
    o=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(o)
    o.location=pos
    d=Vector(target)-o.location
    o.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
    data.energy=power;data.color=color;data.shape='DISK';data.size=size
area('Studio • broad key',(-1.4,-2.4,2.7),95,(.84,.96,1),3)
area('Studio • cyan rim',(1.5,1.2,2.2),110,(.31,.78,1),2)
area('Studio • gentle fill',(.5,-2,1.1),28,(.7,.84,1),2)
cam=bpy.data.cameras.new('Preview camera')
camera=bpy.data.objects.new('Preview camera',cam)
bpy.context.collection.objects.link(camera)
camera.location=(2.6,-4.5,1.48)
direction=Vector((0,0,.92))-camera.location
camera.rotation_euler=direction.to_track_quat('-Z','Y').to_euler()
cam.type='ORTHO';cam.ortho_scale=2.18
bpy.context.scene.camera=camera
bpy.context.scene.render.engine='BLENDER_EEVEE_NEXT'
bpy.context.scene.render.resolution_x=720
bpy.context.scene.render.resolution_y=960
bpy.context.scene.render.resolution_percentage=100
bpy.context.scene.render.image_settings.file_format='PNG'
bpy.context.scene.view_settings.view_transform='AgX'
bpy.context.scene.render.film_transparent=True

# Save the lights and mesh construction. Export only the model hierarchy.
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'actor.blend'))
bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
for o in bpy.data.objects:
    if o.type=='MESH' and o != camera:
        o.select_set(True)
    if o.type=='EMPTY':
        o.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(ROOT/'actor.glb'),export_format='GLB',
    use_selection=True,export_lights=False,export_cameras=False,
    export_extras=True,export_yup=True,export_apply=False,
    export_animations=False,export_materials='EXPORT')
print('BUILD_OK',len([o for o in bpy.data.objects if o.type=='MESH']),len(S),
      (ROOT/'actor.glb').stat().st_size)
