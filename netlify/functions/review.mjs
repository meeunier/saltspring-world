import {getStore} from '@netlify/blobs';
import {createHash} from 'node:crypto';
import {submission} from '../../review.mjs';

export const config = {path:'/api/review', rateLimit:{windowLimit:10,windowSize:60,aggregateBy:['ip']}};
export default async function review(request) {
  if(request.method!=='POST')return new Response(null,{status:405});
  if(request.headers.get('origin')!==new URL(request.url).origin ||
     request.headers.get('content-type')!=='application/json') return new Response(null,{status:403});
  let data;
  try {
    const body=await request.text();
    if(body.length>15000)return new Response(null,{status:413});
    data=submission(JSON.parse(body));
  } catch {return new Response(null,{status:400});}
  if(!data)return new Response(null,{status:422});
  const receipt=createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0,24);
  const store=getStore({name:'island-review',consistency:'strong'});
  await store.setJSON(receipt,{...data,received:new Date().toISOString()},{onlyIfNew:true});
  if(!await store.getMetadata(receipt))return new Response(null,{status:503});
  return Response.json({receipt},{headers:{'Cache-Control':'no-store'}});
}
