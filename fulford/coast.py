"""Illustrated Fulford shoreline. The terminal apron is the local 3 m datum."""
from math import sin, cos, atan2, hypot, tau
from random import Random
from terminal import build_vehicle
from model import poly, cone, box, beam, finish, surface, solid

rng = Random(917)
# Clockwise along the shoreline from the north cove through the wharves.
shore = [(-420,-68),(-252,-58),(-135,-65),(-102,-50),(-70,-47),
         (-36,-38),(-5,-32),(16,-20),(29,-5),(38,13),(39,32),(46,45),
         (52,65),(35,73),(17,68),(11,66),(0,70),(-10,78),(-18,82),
         (-22,94),(-17,101),(-3,111),(21,124),(29,125),(39,120),
         (45,124),(43,129),(50,133),(66,138),(72,144),(90,149),
         (114,166),(154,195),(223,225),(282,291),(345,452)]
avenue = [(23,114),(38,112),(52,106),(65,100),(71,91),(94,64),(112,42),(118,27.81),
          (121,20),(126,4),(128,-20.46),(125,-41),(119,-55),(113,-70),(81,-132),
          (49,-141),(22,-130),(-3,-118),(-48,-105),(-188,-116),(-310,-115)]
morning = [(65,100),(85,117),(106,134),(127,151),(135,156),(156,169),(195,190)]
cream = '#f8e8b8'


def dist(x,z,path):
    best = 1e6
    for (u,v),(i,j) in zip(path,path[1:]):
        dx,dz = i-u,j-v
        t = min(1,max(0,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz)))
        best = min(best,hypot(x-u-t*dx,z-v-t*dz))
    return best


def elevation(x,z):
    # Estimated approach grade. Keep the terminal, shop foundations and
    # shoreline horizontal and taper the slope into the forest at the edges.
    ramp = max(0,min((64-z)*.21,7.6,(55+z)*.22))
    bank = max(0,min((x-52)/24,1,(144-x)/10))
    return 3 + max(0, x-144, -z-55)*.27 + ramp*bank


def green(x,z):
    # Ray from the cove to the east. Exclude the ferry apron and shop clearings.
    if z >= -68 and not sum(1 for (a,b),(c,d) in zip(shore,shore[1:])
               if (b>z)!=(d>z) and x>a+(z-b)*(c-a)/(d-b))%2:
        return False
    if z>59 and x<132 and z<147: return False
    if z>42 and 99<x<145 and z<86: return False
    if any(hypot(x-u,z-v)<10 for u,v in [(121,151),(133,51),(132,-64),(95,-44),(-125,-81)]):
        return False
    return dist(x,z,avenue)>7 and dist(x,z,morning)>7 and dist(x,z,shore)>2


# Compact planting records in decimetres. Store the location once and instance
# the same native trees, leaf sprays and flowers used in Ganges at runtime.
planting = []


def plant(kind,x,z,base,height):
    planting.append([kind, round(x*10), round(base*10), round(z*10), round(height*10)])


def tree(x,z,size):
    plant('fir' if rng.random()<.89 else 'maple',x,z,elevation(x,z)-.33,size)


def blob(x,z,h,w,t,color):
    def ring(y,r):
        return [(x+cos(i*tau/6)*r*rng.uniform(.75,1.1),
                 z+sin(i*tau/6)*r*rng.uniform(.75,1.1),y+rng.uniform(-.13,.13)*t) for i in range(6)]
    # Cap riprap under the two pier abutments below the supporting timbers.
    if on_bridge(x,z): h=min(h,2.68-1.18*t)
    low,mid,top=ring(h-t,.46*w),ring(h,w),ring(h+t,.43*w)
    faces=[]
    for i in range(6):
        j=(i+1)%6
        faces.extend([(i,i+6,j+6,j),(i+6,i+12,j+12,j+6)])
    solid(low+mid+top, [*faces,range(17,11,-1),range(6)], color)


def road(path,width):
    # Miter adjoining sections and split each strip at changes in slope.
    # This also keeps the paint, shoulders and tarmac parallel over the crest.
    normals=[]
    for (x,z),(u,v) in zip(path,path[1:]):
        length=hypot(u-x,v-z)
        normals.append(((z-v)/length,(u-x)/length))
    offsets=[normals[0]]
    for (a,b),(c,d) in zip(normals,normals[1:]):
        scale=1+a*c+b*d
        offsets.append(((a+c)/scale,(b+d)/scale))
    offsets.append(normals[-1])
    def point(i,l):
        x,z=path[i]
        dx,dz=offsets[i]
        return x+l*dx,z+l*dz
    def strip(i,left,right,height,col):
        ring=[point(i,left),point(i,right),point(i+1,right),point(i+1,left)]
        for cut in [-55,-20.46,27.81,64,10000]:
            if not ring: break
            below,above=[],[]
            for (x,z),(u,v) in zip(ring,ring[1:]+ring[:1]):
                if z<=cut: below.append((x,z))
                if z>=cut: above.append((x,z))
                if (z-cut)*(v-cut)<0:
                    joint=(x+(u-x)*(cut-z)/(v-z),cut)
                    below.append(joint)
                    above.append(joint)
            if len(below)>=3:
                poly([(x,z,elevation(x,z)+height) for x,z in below],col)
            ring=above
    r=width/2
    for i in range(len(path)-1):
        with surface('gravel'):
            strip(i,-r-1,r+1,.016,'#958b72')
        with surface('asphalt'):
            strip(i,-r,r,.05,'#62615e')
        if i<(2 if path is morning else 4): continue
        for l,c in [(-r+.38,'#d2cabb'),(0,'#c49c48'),(r-.38,'#d2cabb')]:
            strip(i,l,l+.11,.069,c)


def on_bridge(x,z):
    return (dist(x,z,[(36.5,76.2),(-21.5,26.2)])<3.05 or
            dist(x,z,[(35.7,128.8),(30.2,139.8)])<4.1)


def shore_detail():
    # Smaller broken ledges between the large riprap. Recessed, darkened
    # stones run down to the water with a thin line of grass along the crown.
    for (x,z),(u,v) in zip(shore,shore[1:]):
        if not (-144<x<155): continue
        length=hypot(u-x,v-z)
        dx,dz=(z-v)/length,(u-x)/length
        for i in range(int(length*3)):
            t=i/(length*3)
            a,b=x+t*(u-x),z+t*(v-z)
            off=rng.uniform(0,3.8)
            w=rng.uniform(.32,.92)
            with surface('rock'):
                blob(a+dx*off,b+dz*off,2.83-off*.87,w,w*.78,
                     rng.choice(['#857966','#746550','#aca288','#69614e','#635f51']))
            if i%2 or on_bridge(a,b) or -24<a<34 and 68<b<126: continue
            for j in range(3):
                inset=rng.uniform(.15,1.5)
                plant('grass',a-dx*inset,b-dz*inset,elevation(a,b)-.08,rng.uniform(.3,.9))
            if 49<a<149 and b>132 or b<45 and a<43:
                plant('shrub',a-dx*1.2,b-dz*1.2,elevation(a,b)-.3,rng.uniform(.7,2.5))
    # Fill in the north shore to water level where the main bank is steeper.
    for _ in range(720):
        x=rng.uniform(-405,-15)
        z=rng.uniform(-99,-26)
        if green(x,z): plant('fir',x,z,elevation(x,z)-2.1,rng.uniform(8,23))


def build():
    # Three planar slopes meet at the village. Split the apron along both creases.
    with surface('meadow'):
        poly([(x,z,3) for x,z in [(-110,-55),(-102,-50),*shore[4:32],(144,187),(144,-55)]],'#788152')
        xs = [52,76,134,144]
        zs = [-55,-20.46,27.81,64]
        for x,u in zip(xs,xs[1:]):
            for z,v in zip(zs,zs[1:]):
                poly([(a,b,elevation(a,b)-.008) for a,b in [(x,z),(x,v),(u,v),(u,z)]],'#586339')
    poly([(-420,-68,6.51),(-252,-58,3.81),(-135,-65,5.7),(-110,-55,3),
          (144,-55,3),(439,-350,82.65),(-420,-350,82.65)],'#446842')
    poly([(439,-350,82.65),(144,-55,3),(144,187,3),(154,195,5.7),
          (223,225,24.33),(282,291,40.26),(345,452,57.27),(600,460,126.12),
          (600,-350,126.12)],'#4f7149')
    for i,((x,z),(u,v)) in enumerate(zip(shore,shore[1:])):
        ang=atan2(v-z,u-x)
        dx,dz=-sin(ang),cos(ang)
        # Round the headland down to the water beyond the detailed village shore.
        # The shared offset at each endpoint keeps adjacent sloping banks joined.
        def toe(a,b):
            slope = min(100,max(0,a-145)*.46)
            return a-slope, b+slope*.37, -.7
        if x>=154:
            a,b=toe(x,z),toe(u,v)
            poly([(x,z,elevation(x,z)),(u,v,elevation(u,v)),b,a],'#405e45')
            bank_rng = Random(i)
            for _ in range(int(hypot(u-x,v-z)*1.45)):
                t=bank_rng.random()
                f=bank_rng.uniform(.04,.94)
                base=elevation(x+t*(u-x),z+t*(v-z))*(1-f)-2.4
                tx=x+t*(u-x)+f*((1-t)*(a[0]-x)+t*(b[0]-u))
                tz=z+t*(v-z)+f*((1-t)*(a[1]-z)+t*(b[1]-v))
                plant('fir',tx,tz,base,bank_rng.uniform(7,19))
        else:
            with surface('rock'):
                poly([(x,z,elevation(x,z)),(u,v,elevation(u,v)),(u+dx*2,v+dz*2,-.7),
                      (x+dx*2,z+dz*2,-.7)],'#5a5346')
        n=int(hypot(u-x,v-z)*1.5)
        for j in range(n):
            a=x+(u-x)*j/n
            b=z+(v-z)*j/n
            if not (-135<a<155 and -65<b<192):continue
            w=rng.uniform(.46,1.45)
            off=rng.uniform(.35,2.8)
            with surface('rock'):
                blob(a+dx*off,b+dz*off,max(.15,2.86-off),w,w*.87,
                     rng.choice(['#726c62','#58584f','#806f5e','#827b71','#5a5852']))
            if j%3==0 and not on_bridge(a,b):
                plant('grass',a-dx*.25,b-dz*.25,2.98,rng.uniform(.21,.52))
    # The bank curves out of sight behind the last promontory.
    poly([(345,452,57.27),(600,460,126.12),(614,635,-.7),(253,486,-.7)],'#395842')
    road(avenue,8.6)
    road(morning,6.5)
    # Graded shop forecourts and footpath around the bend.
    for ring in [[(70,95),(85,80),(102,66),(124,82),(137,143),(104,130)],
                 [(37,117),(66,97),(74,107),(65,131),(47,127)]]:
        with surface('asphalt'):
            poly([(x,z,3.012) for x,z in ring],'#57585a')
    # Parallel bays by the eastern and southern edges of the paved forecourt.
    for x,z,angle,style,color in [(103,92,.43,'sedan','#556976'),(106,87,.54,'suv','#af4833'),
                                  (94,111,.42,'pickup','#f4ebd1'),(90,114,.7,'sedan','#255d5a'),
                                  (116,95,.51,'suv','#9aa29b'),(124,104,.54,'sedan','#654545')]:
        build_vehicle(x,z,3.02,angle,style,color)
        box(x+2.8*cos(angle),z+2.8*sin(angle),3.115,.18,2.1,.18,'#978b73',angle)
    for i in range(7):
        x,z=79+i*2.4,109+i*2
        beam((x,z,3.12),(x+1.88,z+1.58,3.12),.19,'#8b7355')
        for t in (.15,.85):
            cone(x+t*1.88,z+t*1.58,3.02,.125,.12,.39,'#755942')
    finish('Tidal rock and village roads')
    # Distant timber on the north and east slopes has a much simpler silhouette.
    for _ in range(6400):
        x,z=rng.uniform(-415,538),rng.uniform(-343,366)
        if (-175<x<211 and -171<z<175) or not green(x,z): continue
        h=elevation(x,z)-3.5
        plant('fir' if rng.random()<.93 else 'maple',x,z,h,rng.uniform(14,32))
    for _ in range(3440):
        x,z=rng.uniform(-184,242),rng.uniform(-209,196)
        if green(x,z):
            tree(x,z,rng.uniform(9,28))
    for _ in range(310):
        x,z=rng.uniform(36,139),rng.uniform(-53,72)
        if green(x,z):
            plant('shrub',x,z,elevation(x,z),rng.uniform(.65,2.3))
    for x,z,h in [(9,70,11),(48,66,13),(54,72,9),(67,78,12),(82,70,11),
                 (90,58,14),(121,86,12),(125,91,10),(79,141,7),(113,150,12)]:
        plant('arbutus' if x in (9,67,79,121) else 'douglas',x,z,elevation(x,z)-.1,h)
    # Shrubby road verges with grass, golden seed heads and red-flowering currant.
    for _ in range(1100):
        x,z=rng.uniform(43,124),rng.uniform(20,105)
        if not green(x,z) and not (55<x<80 and 61<z<78 and dist(x,z,avenue)>5.3):
            continue
        plant('grass',x,z,elevation(x,z)-.05,rng.uniform(.22,.68))
        if rng.random()<.14:
            plant('bloom',x,z,elevation(x,z)+.15,rng.uniform(.27,.72))
    # The pole line on the inland shoulder is particularly visible looking downhill.
    poles=[(135,-20),(128,23),(110,54),(85,84),(78,104),(100,122),(129,144)]
    for i,(x,z) in enumerate(poles):
        base=elevation(x,z)
        with surface('wood_vertical'):
            cone(x,z,base-.16,.17,.114,10.76,'#785433')
        for height in (6.6,7.0,9.95):
            cone(x,z,base+height,.17,.17,.07,'#454032')
        if i in (2,3,4):
            beam((x,z,base+6.6),(x+.55,z,base+6.6),.085,'#53544a')
            cone(x+.4,z,base+6.22,.21,.21,.66,'#78817c')
            cone(x+.4,z,base+6.88,.23,.23,.055,'#bcb8a7')
        beam((x-1.7,z,base+10.22),(x+1.7,z,base+10.22),.16,'#76523b')
        for off in (-1.45,0,1.45):
            cone(x+off,z,base+10.3,.08,.08,.22,'#334642')
            if not i:continue
            u,v=poles[i-1]
            def wire(t):
                h=(1-t)*elevation(u,v)+t*base
                return (u+(x-u)*t+off,v+(z-v)*t,h+10.5-3.2*t*(1-t))
            for j in range(6):beam(wire(j/6),wire((j+1)/6),.034,'#403d37')
            if off==0:
                for k in range(2):
                    def service(t):
                        a,b,y=wire(t)
                        return (a+.22*k,b,y-3.1-.32*k-(1.8+k)*t*(1-t))
                    for j in range(10):
                        beam(service(j/10),service((j+1)/10),.027,'#393929')
    for x,z in [(75,99),(98,120),(87,85),(117,142),(81,122),(60,92)]:
        box(x,z,3.29,1.4,1.4,.56,'#68543e')
        for y in (3.09,3.30,3.51):
            box(x,z,y,1.44,1.44,.045,'#917357')
        for i in range(10):
            u,v=x+rng.uniform(-.54,.54),z+rng.uniform(-.54,.54)
            plant('shrub',u,v,3.45,rng.uniform(.35,.6))
            plant('bloom',u,v,3.75,rng.uniform(.21,.56))
    # Shrubs between the forest and shoulder. Keep pedestrian sight lines clear.
    for _ in range(270):
        x,z=rng.choice([(rng.uniform(70,114),rng.uniform(131,159)),
                        (rng.uniform(113,129),rng.uniform(67,86)),
                        (rng.uniform(124,144),rng.uniform(102,156))])
        if dist(x,z,morning)<5 or dist(x,z,shore)<3 or z>.6*x+92:continue
        if any(hypot(x-u,z-v)<7 for u,v in [(86,134),(121,151),(133,118)]):continue
        if rng.random()<.08:tree(x,z,rng.uniform(6,12))
        else:plant('shrub',x,z,2.92,rng.uniform(1.2,3.7))
    for _ in range(280):
        x,z=rng.uniform(39,100),rng.uniform(30,96)
        if x<52 and z>61 or x<55 and z>66 or dist(x,z,avenue)<5:continue
        if x<46 or x>75 or z>79:continue
        plant('shrub',x,z,2.94,rng.uniform(.9,2.2))
    # Ferns, brambles and young conifers climb beside the downhill lane.
    for _ in range(370):
        z=rng.uniform(32,80)
        x=94+(64-z)*.83-rng.uniform(7.6,14)
        if x<56: continue
        plant('shrub',x,z,elevation(x,z)-.12,rng.uniform(.75,3.6))
    for _ in range(46):
        x,z=rng.uniform(96.2,99),rng.uniform(72,76)
        plant('shrub',x,z,2.92,rng.uniform(.4,1.35))
        plant('bloom',x,z,3.46,rng.uniform(.2,.42))
    shore_detail()
    finish('Village streetscape')


def cottage(x,z,w,d,angle,color):
    """Simplified forms for the buildings outside the four shop fronts."""
    h=elevation(x,z)
    def point(i,j,y):
        return (x+i*cos(angle)-j*sin(angle),z+i*sin(angle)+j*cos(angle),h+y)
    box(x,z,h+1,w,d,5.7,color,angle)
    for side in (-1,1):
        i=side*w/2
        poly([point(i,-d/2,3.8),point(i,d/2,3.8),point(i,0,5.8)],color)
        e=side*(d/2+.44)
        poly([point(-w/2-.55,e,3.7),point(w/2+.55,e,3.7),
              point(w/2+.55,0,5.81),point(-w/2-.55,0,5.81)],'#4a5554')
        beam(point(-w/2-.55,e,3.7),point(w/2+.55,e,3.7),.22,cream)
        for j in (-.3,0,.3):
            box(*point(w*j,side*d/2,2.04),1.82,.17,1.73,cream,angle)
            box(*point(w*j,side*(d/2+.05),2.04),1.55,.22,1.45,'#354e57',angle)
            box(*point(w*j,side*(d/2+.14),2.04),.09,.086,1.5,cream,angle)


def backdrop():
    # Distant silhouettes break up the horizon behind the working harbour.
    for layer,(base,height,colors) in enumerate([
            (675,56,['#305748','#315e50','#365e50']),
            (1050,133,['#354f54','#375357','#3a5557'])]):
        def bank(j,depth):
            a=tau*j/340
            r=base+90*sin(a*5)+depth*95
            y=height+30*cos(4*a+layer)+16*sin(9*a)+7*cos(23*a)+3*sin(77*a)
            return (r*cos(a),r*sin(a),y*depth-3)
        for k in range(340):
            a,b=bank(k,1),bank(k+1,1)
            poly([bank(k,0),bank(k+1,0),b,a],rng.choice(colors))
            for j in range(9):
                p=[a[i]+(b[i]-a[i])*j/9 for i in range(3)]
                x,z,h=p
                # A tree line aligned to the ridge, with irregular crown heights.
                dx,dz=-z/base,x/base
                size=rng.uniform(3,13)
                w=size*.29
                poly([(x-dx*w,z-dz*w,h-5),(x,z,h+size),(x+dx*w,z+dz*w,h-5)],rng.choice(colors))
    finish("Distant ridges")
    for x,z,w,d,a,c in [(133,118,11,7,.44,'#b78659'),(86,134,10,6,1.94,'#705e60'),
                         (121,151,10,6,-1.05,'#b59260'),(133,51,8,7,.25,'#917664'),
                         (132,-64,10,7,-.46,'#b26f48'),(95,-44,15,12,.65,'#a58061'),
                         (-125,-81,19,11,.08,'#b5a585')]:
        cottage(x,z,w,d,a,c)
    finish('Neighbouring roofs')
