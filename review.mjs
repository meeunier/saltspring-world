import {parseWorld,worldHash} from './world/codec.ts';
import {parseStorefrontBuildHash,encodeStorefrontBuildHash} from './storefront-chat/spec.ts';
import {parseShareHash,encodeShareHash} from './spot-share.ts';

export function submission(input) {
  if (input?.consent !== true || typeof input.fragment !== 'string' || input.fragment.length > 8192 ||
      typeof input.note !== 'string' || input.note.length > 500 || Object.keys(input).some(k=>!['fragment','note','consent'].includes(k))) return null;
  const {fragment}=input, note=input.note.trim();
  let canonical;
  if(fragment.startsWith('#spot?')){
    const pin=parseShareHash(fragment);
    if(!pin.ok || pin.payload.kind!=='spot' || !note) return null;
    canonical=encodeShareHash(pin.payload);
  } else if(fragment.startsWith('#build?')){
    const shop=parseStorefrontBuildHash(fragment);
    if(!shop.ok) return null;
    canonical=encodeStorefrontBuildHash(shop.build);
  } else if(fragment.startsWith('#world?')){
    const world=parseWorld(fragment);
    if(!world?.items.length) return null;
    canonical=worldHash(world);
  } else return null;
  return {version:1,kind:canonical.startsWith('#spot?')?'correction':'design',url:'https://saltspring.world/'+canonical,note,consent:true};
}
