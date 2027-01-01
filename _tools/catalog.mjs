// Node 20+. Keep all plaintext outside the Pages checkout.
import {readFile, writeFile} from 'node:fs/promises';
import {randomBytes, webcrypto} from 'node:crypto';
import {resolve, relative, sep, isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {strict as assert} from 'node:assert';
const {subtle} = webcrypto;
const root = fileURLToPath(new URL('../', import.meta.url));
const index = resolve(root, 'index.html');
const [mode, file] = process.argv.slice(2);
const outside = relative(root, resolve(file || '.'));
if (!['open','seal'].includes(mode) || !file || !(outside.startsWith('..'+sep) || isAbsolute(outside)))
  throw Error('Usage: node _tools/catalog.mjs open|seal ../catalog.local.html');
const page = await readFile(index, 'utf8');
const previous = page.match(/id="catalog">([^<]+)</)?.[1];
const readSecret = async () => {
  const input = process.stdin;
  input.setEncoding('utf8');
  if (input.isTTY) input.setRawMode(true);
  console.error('Password (hidden):');
  let pass = '';
  for await (const chunk of input) {
    for (const c of chunk) {
      if (c === '\u0003') process.exit(130);
      if (c === '\r' || c === '\n') return pass;
      if (c === '\b' || c === '\x7f') pass = pass.slice(0,-1);
      else pass += c;
    }
  }
  return pass;
};
const secret = await readSecret();
if (!secret) throw Error('Missing password');
const material = await subtle.importKey('raw', Buffer.from(secret), 'PBKDF2', false, ['deriveKey']);
const key = ({salt,rounds}) => subtle.deriveKey(
  {name:'PBKDF2', salt:Buffer.from(salt,'base64'), iterations:rounds, hash:'SHA-256'},
  material, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
const cipher = data => ({name:'AES-GCM',iv:Buffer.from(data.iv,'base64')});
const decrypt = async data => Buffer.from(await subtle.decrypt(cipher(data), await key(data), Buffer.from(data.box,'base64')));
const old = previous ? await decrypt(JSON.parse(previous)) : null;
if (mode === 'open') {
  assert(old, 'No catalog');
  await writeFile(file,old,{flag:'wx',mode:0o600});
} else {
  const plain = await readFile(file);
  assert(plain.includes('id="camel-software-finder"') && plain.includes('product-entry') && plain.includes('</html>'));
  const data = {salt:randomBytes(16).toString('base64'), iv:randomBytes(12).toString('base64'), rounds:1200000};
  data.box = Buffer.from(await subtle.encrypt(cipher(data),await key(data),plain)).toString('base64');
  assert((await decrypt(data)).equals(plain), 'Catalog verification failed');
  const template = await readFile(resolve(root,'_tools/gate.html'),'utf8');
  assert.equal(template.split('__PAYLOAD__').length,2);
  const output = template.replace('__PAYLOAD__',JSON.stringify(data));
  assert(!output.includes(secret) && !output.includes('product-entry'));
  assert.equal(await readFile(index,'utf8'),page,'index.html changed');
  await writeFile(index,output);
}
console.log('OK');
