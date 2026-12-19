"""Bake soft contact shadows in village coordinates and on individual wall faces.

The ground texture covers X [-48,144], Z [0,168]. It receives shadows from
above the apron, keeping painted lines and overlapping pieces of pavement
out of the ray geometry. Separate lightmap islands resolve the deep eaves,
window trim and the gaps between planks at pedestrian height.
"""
from pathlib import Path
import bpy
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from random import Random
from math import sin, cos
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh

OUT = Path(__file__).parent
ATLAS = {'Village shops','Fulford ferry landing','Finish wood','Finish wood_vertical',
         'Finish roof','Finish steel','Village streetscape','Tidal rock and village roads'}


def visibility(scene, origins, normals, count):
    # Cosine-weighted low-discrepancy directions about the local normal.
    i = np.arange(count)
    r = np.sqrt((i+.5)/count)
    fan = np.stack([r*np.cos(i*2.399963), r*np.sin(i*2.399963), np.sqrt(1-r*r)], axis=1)
    result = np.empty(len(origins), 'f')
    for start in range(0,len(origins),16384):
        sl = slice(start,start+16384)
        n = normals[sl]
        t = np.cross(n,np.eye(3)[np.argmin(abs(n),axis=1)])
        t /= np.maximum(1e-6,np.linalg.norm(t,axis=1)[:,None])
        dirs = (fan @ np.stack([t,np.cross(n,t),n],axis=1)).astype('f').reshape(-1,3)
        origin = np.repeat((origins[sl] + .012*n).astype('f'),count,axis=0)
        hit = scene.run(origin,dirs,output=1)
        d = np.minimum(hit['tfar'],50.)
        loss = np.where(hit['primID']<0,0.,1./(1.+(d/2.8)**2))
        result[sl] = 1.-loss.reshape(-1,count).mean(axis=1)
    return result


def save(data, name):
    # A single channel is sufficient for diffuse visibility.
    Image.fromarray(np.rint(data*63).astype('uint8')*4+3).save(OUT/name,lossless=True,method=4)


def wear(size):
    """Patch seams, interrupted tire tracks and worn parking surfaces."""
    import coast, terminal
    rng=Random(3157)
    marks=Image.new('L',size,255)
    draw=ImageDraw.Draw(marks)
    def line(points,shade,width):
        draw.line([((x+48)*6,z*6) for x,z in points],fill=shade,width=width)
    for _,rear,front,mid,_ in terminal._LANES:
        for track in (-.8,.8):
            for _ in range(8):
                start=rng.uniform(rear,front)
                y=mid+track+rng.uniform(-.25,.25)
                line([terminal._gf_to_xz(x,y) for x in [start,min(front,start+rng.uniform(3,14))]],
                     rng.randrange(173,220),rng.randrange(1,4))
    for path in (coast.avenue,coast.morning):
        for (x,z),(u,v) in zip(path,path[1:]):
            for ofs in (-2.8,-1.3,1.3,2.8):
                length=((x-u)**2+(v-z)**2)**.5
                dx,dz=ofs*(v-z)/length,ofs*(x-u)/length
                line([(x+dx,z+dz),(u+dx,v+dz)],208,4)
    marks=marks.filter(ImageFilter.GaussianBlur(radius=2))
    draw=ImageDraw.Draw(marks)
    for _ in range(850):
        x,z=rng.uniform(-24,142),rng.uniform(0,155)
        a=rng.uniform(0,6.28)
        points=[(x,z)]
        for _ in range(rng.randrange(2,22)):
            yaw=a+rng.uniform(-.69,.69)
            x+=cos(yaw)*.35
            z+=sin(yaw)*.35
            points.append((x,z))
        line(points,rng.randrange(151,219),1)
    return np.asarray(marks)/255


def bake():
    scene = EmbreeScene()
    triangles = []
    patches = []
    for mesh in bpy.data.meshes:
        if mesh.name not in ATLAS and mesh.name != 'Finish parking': continue
        xyz = np.array([v.co[:] for v in mesh.vertices],dtype='f')
        mesh.calc_loop_triangles()
        triangles.append(xyz[np.array([t.vertices[:] for t in mesh.loop_triangles])])
        if mesh.name == 'Finish parking': continue
        for face in mesh.polygons:
            if len(face.vertices)!=4 or face.area < .025: continue
            a,b,c,d = xyz[list(face.vertices)]
            u,v = b-a,d-a
            if np.linalg.norm(a+u+v-c)>.025: continue
            if max(abs(a[0]),abs(a[1]))>180: continue
            patches.append((mesh,face.loop_start,a,u,v,face.normal[:]))
    tri = np.concatenate(triangles)
    geometry = TriangleMesh(scene,tri)
    meshes, loops, a, u, v, n = zip(*patches)
    a,u,v,n = map(np.array,(a,u,v,n))
    size = np.stack([np.linalg.norm(u,axis=1),np.linalg.norm(v,axis=1)],axis=1)
    dims = np.clip(np.ceil(size*8),1,128).astype(int)
    width = 1536
    rect = np.empty_like(dims)
    x=y=bottom=0
    for i in np.argsort(-dims[:,1],kind='stable'):
        w,h = dims[i]
        if x+w>width:x,y=0,bottom
        rect[i] = x,y
        x += w
        bottom = max(bottom,y+h)
    if bottom>4096: raise ValueError('Lightmap is too tall')
    count = dims.prod(axis=1)
    idx = np.repeat(np.arange(len(n)),count)
    off = np.arange(len(idx))-np.repeat(count.cumsum()-count,count)
    xy = np.stack([off%dims[idx,0],off//dims[idx,0]],axis=1)
    st = (xy+.5)/dims[idx]
    origins = a[idx]+st[:,0,None]*u[idx]+st[:,1,None]*v[idx]
    sky = visibility(scene,origins,n[idx],24)
    atlas = np.ones((bottom,width),'f')
    xy += rect[idx]
    atlas[xy[:,1],xy[:,0]] = sky
    save(atlas,'faces.webp')
    corners = np.array([[0,0],[1,0],[1,1],[0,1]])
    light = (rect[:,None,:]+.5+(dims[:,None,:]-1)*corners)/[width,bottom]
    # Use the second UV set for metre-scaled materials, changing the starting
    # point per board so adjacent courses don't share a row of knots.
    grain = corners*(size[:,None,:])
    flip = size[:,0]>size[:,1]
    grain[flip] = grain[flip,:,::-1]
    grain += np.remainder(a @ [[.31,.67],[.53,.21],[.81,.43]],1)[:,None,:]
    buffers = {}
    for mesh in set(meshes):
        buffers[mesh] = np.zeros((2,len(mesh.loops),2),'f')
    for i,(mesh,start) in enumerate(zip(meshes,loops)):
        buffers[mesh][0,start:start+4] = light[i]
        buffers[mesh][1,start:start+4] = grain[i]
    for mesh,channels in buffers.items():
        for label,data in zip(('Visibility','Grain'),channels):
            data[:,1] = 1-data[:,1]
            mesh.uv_layers.new(name=label).data.foreach_set('uv',data.ravel())

    # A ground contact map also reaches under cars and the raised porches.
    gscene = EmbreeScene()
    blockers = TriangleMesh(gscene,tri[tri[:,:,2].max(axis=1)>3.15])
    height,width = 1008,1152
    y,x = np.indices((height,width))
    xyz = np.stack([(x+.5)/6-48,-(y+.5)/6,np.full_like(x,3.105,dtype='f')],axis=2).reshape(-1,3)
    floor = visibility(gscene,xyz,np.broadcast_to([0.,0.,1.],xyz.shape),16)
    save(floor.reshape(height,width)*wear((width,height)),'apron.webp')
