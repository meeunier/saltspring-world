"""Run from prototypes/harbour. Ray trace daylight visibility and first diffuse bounce."""
import gzip, json, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh

out = Path('study')
groups = json.loads(subprocess.check_output(['node','study/export.mjs']))
sites = {
    'manor':['Manor House','Verandah'],
    'barn':['The Barn','Reception','Housekeeping','Farmhouse','Post Cottage','Hillside Suites'],
    'pub':['Moby’s Pub','Pub entrance','Moby’s lower patio','Salt Spring Marina office','Marina ice machine'],
    'shops':[name for name in groups if name.startswith(('126 ','122 ','North commercial','Pacific Paint'))],
}
def faces(names):
    # Box axes are defined in the unrotated building frame. UVs stay locked
    # to the grain along the length of the timber and across the roof ridge.
    for name in names:
        for transform, hexcode in groups[name]:
            m = np.array(transform).reshape(4,4).T
            axes = m[:3,:3].T
            sizes = np.linalg.norm(axes,axis=1)
            if min(sizes)<0.00001: continue
            color = np.array(list(bytes.fromhex(hexcode)))
            if hexcode in ('68838c','48616a','34515c'): continue # replaced by one pane
            kind=0
            if hexcode in ('253844','213844','4c5f66','536881','a2b3b3'): kind=3
            elif hexcode in ('775d50','635449','4a4c49','6f6a62') and max(sizes)>1: kind=1
            elif hexcode in ('fbf6e4','988b72','b29f88','ccc6b7','e6e5da','c0c6c0','d2d5d1'):kind=2
            elif hexcode in ('323735','283337','c4cdca','647578','aeb6ba','59646a'):kind=4
            for axis in range(3):
                a,b=(axis+1)%3,(axis+2)%3
                if kind==1 and axis==1:
                    a,b=2,0
                elif (kind==3 and a==1) or (kind==0 and sizes[a]<sizes[b]):
                    a,b=b,a
                u,v=axes[a],axes[b]
                if np.dot(np.cross(u,v),axes[axis])<0:u=-u
                for s in [-1,1]:
                    center=m[:3,3]+axes[axis]*0.5*s
                    # Keep the world-space courses lined up on adjacent roof panels.
                    scale=[2.2,5.1,2.5,1,1.6][kind]
                    yield center,u*s,v,color,kind,scale

def trace(verts, colors, centers, normals, site):
    scene=EmbreeScene()
    tris=verts[:,[0,1,2,0,2,3]].reshape(-1,3,3).astype('f')
    geom=TriangleMesh(scene,tris)
    output=np.empty((len(centers),3),'f')
    # Cosine weighted hemisphere, low-discrepancy sample directions. Diffuse
    # reflectance at a hit is weighted by the sky exposure of its normal.
    samples=32
    k=np.arange(samples)
    phi=k*2.3999632
    r=np.sqrt((k+.5)/samples)
    fan=np.stack([np.cos(phi)*r,np.sin(phi)*r,np.sqrt(1-r*r)],axis=-1).astype('f')
    reflectance=(colors/255)**2.2
    for start in range(0,len(centers),8192):
        ix=slice(start,start+8192)
        n=normals[ix]
        tangent=np.cross(n,np.eye(3)[np.argmin(abs(n),axis=1)])
        tangent/=np.linalg.norm(tangent,axis=1)[:,None]
        directions=(fan@np.stack([tangent,np.cross(n,tangent),n],axis=1)).astype('f').reshape(-1,3)
        origin=np.repeat((centers[ix]+n*.006).astype('f'),samples,axis=0)
        hit=scene.run(origin,directions,output=1)
        ids=hit['primID']//2
        dist=hit['tfar']
        weight=np.where(ids<0,0,1/(1+(np.minimum(dist,100)/3.3)**2))
        norm=hit['Ng']
        facing=norm[:,1]/np.maximum(1.e-7,np.linalg.norm(norm,axis=1))
        bounce=reflectance[ids]*(.26+.21*facing[:,None])
        # Include the grass or decking below each site as a diffuse reflector.
        h=4 if site in ('pub','shops') else 12
        floor=(origin[:,1]-h)/np.maximum(.001,-directions[:,1])
        ground=(directions[:,1]<0)&(floor>0)&(floor<dist)
        bounce[ground]=[.225,.23,.16] if h==12 else [.29,.235,.175]
        weight[ground]=1/(1+(floor[ground]/6)**2)
        energy=1-weight[:,None]*(1-bounce)
        output[ix]=energy.reshape(-1,samples,3).mean(axis=1)
    return output

def bake(site,names):
    center,u,v,color,kind,scale=map(np.array,zip(*faces(names)))
    verts=np.stack([center+su*u*.5+sv*v*.5 for su,sv in [(-1,-1),(1,-1),(1,1),(-1,1)]],axis=1)
    n=np.cross(u,v)
    n/=np.linalg.norm(n,axis=1)[:,None]
    size=np.stack([np.linalg.norm(u,axis=1),np.linalg.norm(v,axis=1)],axis=1)
    # One UV island per quad. Sample inside the edge, clamp to texel centres.
    dims=np.clip(np.ceil(size*9),1,184).astype(int)
    width=1536
    rect=np.empty((len(n),2),int)
    x=y=bottom=0
    for i in np.argsort(-dims[:,1]):
        w,h=dims[i]
        if x+w>width:x,y=0,bottom
        rect[i]=x,y
        x+=w
        bottom=max(bottom,y+h)
    print(site,len(n),'quads',width,bottom,flush=True)
    assert bottom<=4096
    count=dims.prod(axis=1)
    idx=np.repeat(np.arange(len(n)),count)
    off=np.arange(len(idx))-np.repeat(count.cumsum()-count,count)
    xy=np.stack([off%dims[idx,0],off//dims[idx,0]],axis=1)
    st=(xy+.5)/dims[idx]-.5
    pts=center[idx]+st[:,0,None]*u[idx]+st[:,1,None]*v[idx]
    energy=trace(verts,color,pts,n[idx],site)
    atlas=np.zeros((bottom,width,3),np.uint8)
    xy+=rect[idx]
    atlas[xy[:,1],xy[:,0]]=np.clip(255*energy**.65,0,255).astype('uint8')
    atlas=(atlas//8)*8+3
    Image.fromarray(atlas).save(out/(site+'.webp'),lossless=True,method=4)
    corners=np.array([[0,0],[1,0],[1,1],[0,1]])
    light=(rect[:,None,:]+.5+(dims[:,None,:]-1)*corners)/[width,bottom]
    uv=corners*(size/scale[:,None])[:,None,:]
    if site == 'barn':
        # Offset the timber grain per plank rather than repeating the same
        # knot at the same height on every adjacent piece of siding.
        timber = (kind == 0) & (size.max(axis=1) > .65) & (size.min(axis=1) < .4)
        offset = (center[timber] @ np.array([[.31,.67],[.53,.21],[.81,.43]])) % 1
        uv[timber] += offset[:,None,:]
    uv[kind==3]=corners
    # One interleaved vertex buffer. Quantize material data before compression.
    data=np.empty((len(n),4,14),dtype='<f4')
    data[:,:,:3]=np.round(verts,4)
    data[:,:,3:6]=np.round(n[:,None,:],5)
    data[:,:,6:8]=np.round(uv,4)
    data[:,:,8:10]=light
    data[:,:,10:13]=(color[:,None,:]/255)**2.2
    data[:,:,13]=kind[:,None]
    (out/(site+'.bin')).write_bytes(gzip.compress(data.tobytes(),compresslevel=6,mtime=0))
for site,names in sites.items():
    if len(sys.argv)==1 or site in sys.argv:bake(site,names)
