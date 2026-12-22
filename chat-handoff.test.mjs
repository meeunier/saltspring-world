import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chatUrl, mapPrompt } from './chat-handoff.ts';
import { shops } from './downtown/layout.ts';
import { getStorefrontContext, parseStorefrontBuildHash } from './storefront-chat/spec.ts';
import { parseWorld } from './world/codec.ts';

const base = 'https://preview.example.com/';
const href = base + '?unrelated=private#build?n=private';
const point = { x: 3563.8, y: 0, z: 9904.8 };
const links = prompt => prompt.match(/https:\/\/\S+/g).map(url => new URL(url));

test('one visible entry per context, with a remembered preference in help and no editor or prompt sheet', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /id="help-panel"[^]*?id="chat-app"/);
  // The dock, the More panel once a place takes over the dock, and a pinned spot.
  assert.equal(html.match(/data-open-chat/g).length, 3);
  assert.match(html, /<nav id="dock"[^]*?id="create-ai" data-open-chat[^]*?<\/nav>/);
  assert.doesNotMatch(html, /world-(editor|adjust|menu|swans|picking|size|count|heading)|build-prompt-dialog|chat-apps|Try in my world|Save changes|Copy prompt/);
});

test('each provider receives a complete prompt in one URL, with no incoming query or fragment', () => {
  const prompt = mapPrompt(href, { point, name: 'Fulford Harbour', water: true });
  for (const [name, expected] of Object.entries({ChatGPT:'https://chatgpt.com/', Claude:'https://claude.ai/new', Grok:'https://grok.com/', unknown:'https://chatgpt.com/'})) {
    const url = new URL(chatUrl(name, prompt));
    assert.equal(url.origin + url.pathname, expected);
    assert.equal(url.searchParams.get('q'), prompt);
    assert.equal(url.hash, '');
    assert(url.href.length < 2000);
    assert.doesNotMatch(prompt, /private/);
  }
  assert.match(prompt, /additions or revisions.*clickable Markdown/);
  assert.equal(links(prompt).length, 1);
  assert.doesNotMatch(prompt, /swans/i);
  const [place] = links(prompt);
  assert.equal(place.origin + place.pathname, base);
  assert.equal(parseWorld(place.hash).items[0].kind, 'place');
  assert.equal(parseWorld(place.hash).items[0].z, point.z);
});

test('land and every storefront get valid examples with their own coordinates or shop key', () => {
  const land = mapPrompt(href, {point: {...point,y:8.3}, water:false, name:'Salt Spring Island'});
  assert.equal(links(land).length, 1);
  assert.equal(parseWorld(links(land)[0].hash).items[0].y, 8.3);
  assert.equal(mapPrompt(href, {point:{...point,x:20000},water:false,name:'Outside'}), undefined);
  for (const {key} of shops) {
    const shop = getStorefrontContext(key, () => 3);
    const prompt = mapPrompt(href, {shop, hit:{x:0,y:3,z:1}});
    assert(prompt.includes(shop.name));
    assert(prompt.includes('0,3,1'));
    assert(!prompt.includes('private'));
    assert.equal(parseStorefrontBuildHash(links(prompt)[0].hash).build.shopKey, key);
    assert(chatUrl('Claude', prompt).length < 2000);
  }
});

test('corrections to existing scenery and revisions to personal designs have distinct instructions', () => {
  for (const site of [{point, name:'Fulford Harbour', water:true}, {point, name:'Salt Spring Island', water:false}, {shop:getStorefrontContext('salt-spring-books', () => 0)}]) {
    const prompt = mapPrompt(href, site);
    assert.match(prompt, /Existing map scenery cannot be moved or removed by link/);
    assert.match(prompt, /Use my photos and description.*flag guesses.*Never forward photos/);
    assert.match(prompt, /Draft a correction.*Report a correction.*confirm it myself/);
    assert.match(prompt, /Never ask for syntax/);
    assert.match(prompt, /Omit deleted parts of my design/);
    assert.doesNotMatch(prompt, /build it now/i);
  }
});

test('a generated pin can open a correction draft without disclosing previous query text', () => {
  const site = {point,name:'Fulford Harbour',water:true};
  const pin = base + '#spot?x=3563&y=1&z=9904&r=20&a=0&t=0.4&px=3563&py=0&pz=9904&f=t';
  const prompt = mapPrompt(href,site,pin);
  assert.ok(prompt.includes(pin+'&correction=NOTE'));
  assert.doesNotMatch(prompt,/private/);
  assert.ok(chatUrl('ChatGPT',prompt).length<2000);
  assert.ok(!mapPrompt(href,site,'https://example.net/#spot?x=1').includes('example.net'));
});
