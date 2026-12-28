import {SourceTextModule} from 'node:vm';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
const root=resolve(import.meta.dirname,'../app/build/generated/gameAssets');
const modules=new Map();
function parse(path) {
  if (!modules.has(path)) modules.set(path,new SourceTextModule(readFileSync(path,'utf8'),{identifier:path}));
  return modules.get(path);
}
const link=(name,parent)=>parse(resolve(dirname(parent.identifier),name));
const html=readFileSync(root+'/index.html','utf8');
new SourceTextModule(html.match(/<script type="module">([\s\S]*?)<\/script>/)[1]);
await parse(root+'/js/main.js').link(link);
console.log(modules.size,'modules linked starting at main.js');
for (const file of readdirSync(root+'/js')) {
  const m=parse(root+'/js/'+file);
  if(m.status==='unlinked')await m.link(link);
}
console.log('All',modules.size,'modules parsed and linked');
