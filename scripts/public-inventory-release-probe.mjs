// Overlay for an already validated disposable rehearsal connection only.
// Opens no connection, resets no catalog and makes no provider/hosted calls.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {identifier} from './qa-schema-rehearsal.mjs';

const MIGRATION='20261231205243_public_listing_exclusions.sql';
async function captureRows(db,shape) {
  if(!shape)shape=(await db.query(`select table_schema,table_name from information_schema.tables
    where table_schema in ('public','auth','storage','parkshare_private') and table_type='BASE TABLE'
    order by table_schema,table_name`)).rows;
  const rows=[];
  for(const table of shape) {
    const name=identifier(table.table_schema)+'.'+identifier(table.table_name);
    const value=(await db.query(`select count(*)::int count,
      md5(coalesce(string_agg(to_jsonb(t)::text,'|' order by to_jsonb(t)::text),'')) digest from ${name} t`)).rows[0];
    rows.push({table:name,...value});
  }
  return {shape,rows};
}
async function preservedFunctions(db) {
  return (await db.query(`select n.nspname schema,p.proname name,pg_get_function_identity_arguments(p.oid) args,
    pg_get_functiondef(p.oid) definition from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname in ('public','parkshare_private') and p.prokind='f'
    and not(n.nspname='public' and p.proname in('public_parking_page','reserve_priced_booking_hold','excluded_public_listing_ids'))
    order by n.nspname,p.proname,pg_get_function_identity_arguments(p.oid)`)).rows;
}
async function asRole(db,role,fn) {
  assert.ok(['anon','authenticated','service_role'].includes(role));
  await db.exec('savepoint public_inventory_role; set local role '+role);
  try {
    const value=await fn();
    await db.exec('reset role; release savepoint public_inventory_role');
    return value;
  } catch(error) {
    await db.exec('rollback to savepoint public_inventory_role; release savepoint public_inventory_role');
    throw error;
  }
}

export async function runPublicInventoryReleaseProbe(db,report) {
  report.checks??=[];report.migrations??=[];
  const check=async(name,fn)=>{await fn();report.checks.push({name:'public inventory release: '+name,status:'passed'});};
  assert.equal((await db.query("select to_regclass('parkshare_private.public_listing_exclusions')::text name")).rows[0].name,null,
    'Apply the inventory overlay once, after the guest release');
  assert.equal((await db.query('select public.guest_booking_participants_ready() ready')).rows[0].ready,true);
  const before=await captureRows(db),functions=await preservedFunctions(db);
  const sql=await readFile(new URL('../supabase/migrations/'+MIGRATION,import.meta.url),'utf8');
  await db.exec(sql);
  report.migrations.push({name:MIGRATION,sha256:createHash('sha256').update(sql).digest('hex'),status:'passed'});
  const unchanged=async()=>assert.deepEqual((await captureRows(db,before.shape)).rows,before.rows);
  await check('migration preserves every original row and field across the four application schemas',unchanged);
  await check('financial, participant and Host application function definitions remain unchanged',async()=>{
    assert.deepEqual(await preservedFunctions(db),functions);
  });
  await check('private exclusion table and bounded RPC grant only service read access',async()=>{
    assert.equal((await db.query("select relrowsecurity enabled from pg_class where oid='parkshare_private.public_listing_exclusions'::regclass")).rows[0].enabled,true);
    for(const role of ['anon','authenticated','service_role']) {
      const actual=(await db.query(`select has_table_privilege($1,'parkshare_private.public_listing_exclusions','SELECT') readable,
        has_table_privilege($1,'parkshare_private.public_listing_exclusions','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') writable,
        has_function_privilege($1,'public.excluded_public_listing_ids(bigint[])','EXECUTE') callable`,[role])).rows[0];
      assert.deepEqual(actual,{readable:role==='service_role',writable:false,callable:role==='service_role'});
    }
    const config=(await db.query(`select prosecdef definer,proconfig config from pg_proc where oid in(
      'public.excluded_public_listing_ids(bigint[])'::regprocedure,'public.public_parking_page(bigint)'::regprocedure,
      'public.reserve_priced_booking_hold(bigint,uuid,text,timestamptz,timestamptz,timestamptz,jsonb)'::regprocedure)`)).rows;
    assert.equal(config.length,3);assert.ok(config.every(fn=>!fn.definer&&fn.config.includes('search_path=""')));
  });

  await db.exec('begin');
  try {
    const page=async()=>asRole(db,'service_role',async()=>(await db.query('select * from public.public_parking_page(null)')).rows);
    const originalPage=await page();
    assert.ok(originalPage.length,'The existing rehearsal must provide synthetic public inventory');
    const target=(await db.query(`select l.id from public.listings l join public.profiles p on p.id=l.host_id
      join auth.users u on u.id=p.id where l.id=any($1::bigint[]) and l.title like 'Synthetic%'
      and p.role='host' and u.email like '%@example.invalid' order by l.id desc limit 1`,[originalPage.map(row=>row.id)])).rows[0];
    assert.ok(target,'Select only an existing synthetic rehearsal listing');
    const driver=(await db.query(`select p.id from public.profiles p join auth.users u on u.id=p.id
      where p.role='driver' and u.email like '%@example.invalid' order by p.id limit 1`)).rows[0];
    assert.ok(driver,'The existing rehearsal must provide a synthetic registered Driver');
    // The administrative seed follows the same sorted listing-lock order used
    // by deployment. This fixture changes visibility metadata only.
    for(const id of [target.id].sort((a,b)=>Number(a)-Number(b)))await db.query('select pg_advisory_xact_lock($1::bigint)',[id]);
    await db.query("insert into parkshare_private.public_listing_exclusions(listing_id,reason) values($1,'Synthetic native inventory rehearsal')",[target.id]);
    await check('service RPC and paged discovery consistently hide the seeded synthetic listing',async()=>{
      const excluded=await asRole(db,'service_role',async()=>(await db.query('select * from public.excluded_public_listing_ids($1::bigint[])',[[target.id]])).rows);
      assert.deepEqual(excluded.map(row=>Number(row.listing_id)),[Number(target.id)]);
      for(const invalid of [null,[0],Array(101).fill(target.id)]) {
        await assert.rejects(()=>asRole(db,'service_role',()=>db.query('select * from public.excluded_public_listing_ids($1::bigint[])',[invalid])),error=>error.code==='22023');
      }
      assert.ok(!(await page()).some(row=>String(row.id)===String(target.id)));
      for(const role of ['anon','authenticated']) {
        await assert.rejects(()=>asRole(db,role,()=>db.query('select * from public.excluded_public_listing_ids($1::bigint[])',[[target.id]])),error=>error.code==='42501');
        await assert.rejects(()=>asRole(db,role,()=>db.query('select * from parkshare_private.public_listing_exclusions')),error=>error.code==='42501');
      }
      await assert.rejects(()=>asRole(db,'service_role',()=>db.query('delete from parkshare_private.public_listing_exclusions where listing_id=$1',[target.id])),error=>error.code==='42501');
    });
    await check('excluded initial reservation fails P0081 before any hold, account or booking write',async()=>{
      await assert.rejects(()=>asRole(db,'service_role',()=>db.query(`select public.reserve_priced_booking_hold(
        $1,$2,'A',now()+interval '1 day',now()+interval '1 day 2 hours',now()+interval '30 minutes','{}'::jsonb)`,
      [target.id,driver.id])),error=>error.code==='P0081');
      await unchanged();
    });
    await check('removing the exclusion restores the exact original public page and all original rows',async()=>{
      await db.query('delete from parkshare_private.public_listing_exclusions where listing_id=$1',[target.id]);
      assert.deepEqual(await page(),originalPage);
      await unchanged();
    });
  } finally {
    await db.exec('rollback');
  }
  await check('synthetic visibility exercise rolls back without leaving exclusions or changing history',async()=>{
    assert.equal((await db.query('select count(*)::int n from parkshare_private.public_listing_exclusions')).rows[0].n,0);
    await unchanged();
  });
}
