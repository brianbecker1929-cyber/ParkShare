import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {LEGAL_PUBLISHED_DOCUMENTS,LEGAL_PUBLISHED_VERSION,LEGAL_PUBLISHED_DATE_LABEL} from '../src/legal/publishedPolicyContent.js';

const hash=value=>createHash('sha256').update(value).digest('hex');
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const directory=new URL(`../public/legal/versions/${LEGAL_PUBLISHED_VERSION}/`,import.meta.url);
const css='body{font:16px/1.7 Arial,sans-serif;color:#0E1B2E;background:#FAF7F0;margin:0}main{max-width:900px;margin:auto;padding:28px 22px 60px}aside{padding:16px;border:1px solid #E3DDC9;background:#FFF8E1;border-radius:10px}nav{display:flex;gap:10px;flex-wrap:wrap;margin:20px 0}a{color:#3F7A5E;overflow-wrap:anywhere}article{background:white;padding:24px;border-radius:12px}h1{line-height:1.25}h2{font-size:1.2rem;margin-top:28px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #E3DDC9;padding:9px;text-align:left;vertical-align:top}th{background:#FAF7F0}.table-wrap{overflow-x:auto}@media print{body{background:white;font-size:11pt}main,article{padding:0;max-width:none}nav{display:none}h2{break-after:avoid}tr{break-inside:avoid}}';
function blockMarkup(block) {
  if(block.type==='list')return '<ul>'+block.items.map(item=>'<li>'+escape(item)+'</li>').join('')+'</ul>';
  if(block.type==='table')return '<div class="table-wrap"><table><thead><tr>'+block.headers.map(item=>'<th scope="col">'+escape(item)+'</th>').join('')+'</tr></thead><tbody>'+block.rows.map(row=>'<tr>'+row.map(item=>'<td>'+escape(item)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  return '<p>'+escape(block.text)+'</p>';
}
async function writeOnce(file,content) {
  const current=await readFile(file,'utf8').catch(error=>{if(error.code==='ENOENT')return null;throw error;});
  if(current!==null&&current!==content)throw Error('A versioned policy cannot be overwritten: '+file.pathname);
  if(current===null)await writeFile(file,content);
}
await mkdir(directory,{recursive:true});
const documents=[];
for(const policy of LEGAL_PUBLISHED_DOCUMENTS) {
  const nav='<nav aria-label="Archived legal policies">'+LEGAL_PUBLISHED_DOCUMENTS.map(item=>`<a href="${item.id}.html">${escape(item.title)}</a>`).join('')+'</nav>';
  const clauses=policy.sections.map(section=>`<section id="${section.id.toLowerCase()}"><h2>${section.id}. ${escape(section.title)}</h2>${section.blocks.map(blockMarkup).join('')}</section>`).join('');
  const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+escape(policy.title)+' — MyParkShare</title><style>'+css+'</style></head><body><main><aside><strong>Retained policy copy</strong><p>Version '+LEGAL_PUBLISHED_VERSION+'. This version applies upon publication by MyParkShare to new agreements accepting it. Existing Reservations keep their originally accepted terms.</p><p>Planned effective date: '+LEGAL_PUBLISHED_DATE_LABEL+'. Publication pending.</p><a href="'+policy.slug+'">Current policy page</a></aside>'+nav+'<article><h1>'+escape(policy.title)+'</h1>'+clauses+'</article></main></body></html>\n';
  await writeOnce(new URL(policy.id+'.html',directory),html);
  documents.push({id:policy.id,url:`/legal/versions/${LEGAL_PUBLISHED_VERSION}/${policy.id}.html`,sha256:hash(html)});
}
const release={id:LEGAL_PUBLISHED_VERSION,status:'prepared-final',effectiveAt:null,sourceSha256:hash(JSON.stringify(LEGAL_PUBLISHED_DOCUMENTS)),bundleSha256:hash(JSON.stringify(documents)),documents};
await writeOnce(new URL('manifest.json',directory),JSON.stringify(release,null,2)+'\n');
// The current release index may advance; every versioned archive above remains write-once.
await writeFile(new URL('../shared/legalPublishedRelease.js',import.meta.url),'// Generated from the immutable final archive. Activation is separate from preparation.\nexport const LEGAL_PUBLISHED_RELEASE = Object.freeze('+JSON.stringify(release,null,2)+');\n');
console.log('Verified final legal archive '+release.id+' ('+documents.length+' policies).');
