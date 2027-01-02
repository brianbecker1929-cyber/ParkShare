import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {LEGAL_DRAFT_DOCUMENTS,LEGAL_DRAFT_VERSION} from '../src/legal/policyContent.js';

const sha256=text=>createHash('sha256').update(text).digest('hex');
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const directory=new URL(`../public/legal/versions/${LEGAL_DRAFT_VERSION}/`,import.meta.url);
const css='body{font:16px/1.7 Arial,sans-serif;color:#0E1B2E;background:#FAF7F0;margin:0}main{max-width:900px;margin:auto;padding:28px 22px 60px}aside{background:#FFF8E1;border:1px solid #d6b34a;padding:16px;border-radius:10px}nav{display:flex;gap:10px;flex-wrap:wrap;margin:20px 0}a{color:#27583d;overflow-wrap:anywhere}article{background:white;padding:24px;border-radius:12px}h1{line-height:1.25}h2{font-size:1.2rem;margin-top:28px}table{border-collapse:collapse;width:100%;font-size:.94rem}td,th{border:1px solid #E3DDC9;padding:9px;text-align:left;vertical-align:top}th{background:#FAF7F0}.table-wrap{overflow-x:auto}@media(max-width:600px){main{padding:14px}article{padding:16px}table{min-width:490px}}@media print{body{background:white;font-size:11pt}main,article{padding:0;max-width:none}nav{display:none}aside{border:1px solid #777;background:white}h2{break-after:avoid}tr{break-inside:avoid}thead{display:table-header-group}}';
function renderBlock(block) {
  if(block.type==='list')return '<ul>'+block.items.map(x=>'<li>'+escape(x)+'</li>').join('')+'</ul>';
  if(block.type==='table')return '<div class="table-wrap"><table><thead><tr>'+block.headers.map(x=>'<th scope="col">'+escape(x)+'</th>').join('')+'</tr></thead><tbody>'+block.rows.map(row=>'<tr>'+row.map(x=>'<td>'+escape(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  return '<p>'+escape(block.text)+'</p>';
}
async function writeOnce(file,content) {
  const existing=await readFile(file,'utf8').catch(error=>{if(error.code==='ENOENT')return null;throw error;});
  if(existing!==null&&existing!==content)throw Error('Archived legal text already exists with different bytes. Create a new release ID instead of overwriting '+file.pathname);
  if(existing===null)await writeFile(file,content);
}
await mkdir(directory,{recursive:true});
const documents=[];
for(const policy of LEGAL_DRAFT_DOCUMENTS) {
  const nav='<nav aria-label="Archived legal policies">'+LEGAL_DRAFT_DOCUMENTS.map(x=>`<a href="${x.id}.html"${x.id===policy.id?' aria-current="page"':''}>${escape(x.title)}</a>`).join('')+'</nav>';
  const clauses=policy.sections.map(x=>`<section id="${x.id.toLowerCase()}"><h2>${x.id}. ${escape(x.title)}</h2>${x.blocks.map(renderBlock).join('')}</section>`).join('');
  const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+escape(policy.title)+' — MyParkShare review draft</title><style>'+css+'</style></head><body><main><aside role="note"><strong>QA review draft — not yet effective</strong><p>Version '+LEGAL_DRAFT_VERSION+'. Proposed policies dated January 1, 2027. This copy preserves the exact review text; it does not adopt these terms for Production or change existing reservations.</p><a href="'+policy.slug+'">View the policy page</a></aside>'+nav+'<article><h1>'+escape(policy.title)+'</h1>'+clauses+'</article></main></body></html>\n';
  await writeOnce(new URL(policy.id+'.html',directory),html);
  documents.push({id:policy.id,url:`/legal/versions/${LEGAL_DRAFT_VERSION}/${policy.id}.html`,sha256:sha256(html)});
}
const release={id:LEGAL_DRAFT_VERSION,status:'qa-draft',effectiveAt:null,sourceSha256:sha256(JSON.stringify(LEGAL_DRAFT_DOCUMENTS)),bundleSha256:sha256(JSON.stringify(documents)),documents};
const manifest=JSON.stringify(release,null,2)+'\n';
await writeOnce(new URL('manifest.json',directory),manifest);
await mkdir(new URL('../shared/',import.meta.url),{recursive:true});
await writeOnce(new URL('../shared/legalRelease.js',import.meta.url),'// Generated from the immutable QA archive. Create a new version to change adopted text.\nexport const LEGAL_DRAFT_RELEASE = Object.freeze('+JSON.stringify(release,null,2)+');\n');
console.log('Verified immutable draft archive for '+documents.length+' policies.');
