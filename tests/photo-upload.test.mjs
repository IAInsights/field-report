import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../supabase/functions/field-report-photos/upload-handler.js';

const requestId = 'a22cb16e-0cd6-42a0-a637-2ee856644d00';
const photoId = '76252a9b-f1e7-4446-bd21-9ebc8f0bd200';
const userId = '2bccf148-f3b1-43b4-999f-379401962100';
const pictureUrl = 'https://stpublicclient.blob.core.windows.net/photo/Globe%20TR/Gallerypictures/Marque%20fictive/Boutique%20fictive/' + photoId + '.png';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jmZkAAAAASUVORK5CYII=', 'base64');
const environment = {
  SUPABASE_URL: 'https://example.supabase.co', SUPABASE_ANON_KEY: 'public-key',
  SUPABASE_SERVICE_ROLE_KEY: 'eyJserver-only', AZURE_BLOB_SAS_TOKEN: 'sig=test-secret',
};
const receipt = { pictures: [{ id: 99, url: pictureUrl }] };

async function fixture({ azureStatus = 201, finishStatus = 200, alreadySaved = false, bytes = png, denied = false, preparedUrl = pictureUrl, corruptHash = false, emptyPrepared = false } = {}) {
  const hash = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex');
  const photo = { id: photoId, brand_id: 574, name: 'Shelf.png', mime: 'image/png', size: bytes.length, sha256: hash, label: 'Shelf' };
  const calls = [];
  const handler = createHandler({
    env: name => environment[name],
    fetch: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith('/auth/v1/user')) return Response.json({ id: userId });
      if (url.endsWith('/prepare_field_report_photos')) {
        if (denied) return Response.json({ message: 'Account is not enabled.' }, { status: 403 });
        return Response.json({ result: alreadySaved ? receipt : null, photos: emptyPrepared?[]:[{ ...photo, brand_name:'Marque fictive',store_name:'Boutique fictive',url: preparedUrl }] });
      }
      if (url.startsWith('https://stpublicclient.blob.core.windows.net/')) {
        assert.equal(options.headers['Content-Type'], 'image/png');
        assert.equal(options.headers['x-ms-meta-sha256'], hash);
        assert.equal(options.headers['x-ms-blob-type'], 'BlockBlob');
        assert.deepEqual(options.body, new Uint8Array(bytes));
        return new Response('', { status: azureStatus });
      }
      if (url.endsWith('/finish_field_report_photos')) {
        assert.equal(options.headers.Authorization, 'Bearer eyJserver-only');
        assert.deepEqual(JSON.parse(options.body), { p_request_id: requestId, p_user_id: userId });
        return Response.json(finishStatus === 200 ? receipt : {}, { status: finishStatus });
      }
      throw Error('Unexpected destination');
    },
  });
  const form = new FormData();
  form.set('submission', JSON.stringify({ request_id: requestId, details: { date: '2026-12-01', store_id: 32465, brand_id: 574 }, photos: [{...photo,...(corruptHash?{sha256:'0'.repeat(64)}:{})}] }));
  form.set(photoId, new Blob([bytes], { type: 'image/png' }), 'Shelf.png');
  return { calls, response: await handler(new Request('https://example.test', {
    method: 'POST', headers: { Authorization: 'Bearer user-token' }, body: form,
  })) };
}

test('uploads image bytes before committing photo metadata and returns the saved receipt', async () => {
  const { calls, response } = await fixture();
  assert.equal(response.status, 200);
  const body = await response.text();
  assert.deepEqual(JSON.parse(body), receipt);
  assert.equal(calls.length, 4);
  assert.match(calls[2].url, /sig=test-secret$/);
  assert.ok(!body.includes('test-secret'));
});

test('Azure failure prevents photo finalization', async () => {
  const { calls, response } = await fixture({ azureStatus: 403 });
  assert.equal(response.status, 502);
  assert.ok(!calls.some(call => call.url.endsWith('/finish_field_report_photos')));
});

test('a completed retry returns its existing receipt without uploading again', async () => {
  const { calls, response } = await fixture({ alreadySaved: true });
  assert.equal(response.status, 200);
  assert.equal(calls.length, 2);
  assert.deepEqual(await response.json(), receipt);
});

test('a rejected account cannot upload to Azure', async () => {
  const { calls, response } = await fixture({ denied: true });
  assert.equal(response.status, 403);
  assert.equal(calls.length, 2);
});

test('image signatures are checked before an upload is reserved', async () => {
  const { calls, response } = await fixture({ bytes: Buffer.from('<html>not an image</html>') });
  assert.equal(response.status, 400);
  assert.equal(calls.length, 1);
});

test('database failure produces a retryable error without revealing storage credentials', async () => {
  const { response } = await fixture({ finishStatus: 500 });
  assert.equal(response.status, 503);
  const body = await response.text();
  assert.match(body, /Réessaie/);
  assert.ok(!body.includes('test-secret'));
});

test('anonymous upload requests are rejected', async () => {
  const handler = createHandler({ env: name => environment[name], fetch: () => { throw Error('Unexpected request'); } });
  const response = await handler(new Request('https://example.test', { method: 'POST' }));
  assert.equal(response.status, 401);
});

test('hash mismatch is rejected before reservation',async()=>{
  const {calls,response}=await fixture({corruptHash:true});assert.equal(response.status,400);assert.equal(calls.length,1);
});
test('untrusted Azure destinations, unexpected paths and incomplete manifests cannot receive files',async()=>{
  for(const preparedUrl of ['https://example.invalid/photo.png',pictureUrl.replace('Marque%20fictive','Autre%20marque'),pictureUrl+'?sig=leak',pictureUrl+'#fragment']){
    const {calls,response}=await fixture({preparedUrl});assert.equal(response.status,503);assert.equal(calls.length,2);
  }
  const {calls,response}=await fixture({emptyPrepared:true});assert.equal(response.status,503);assert.equal(calls.length,2);
});
