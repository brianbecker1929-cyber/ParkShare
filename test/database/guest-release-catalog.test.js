import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {uuid_ossp} from '@electric-sql/pglite/contrib/uuid_ossp';
import {loadSnapshot,restoreSnapshot,applyProposals} from '../../scripts/qa-schema-rehearsal.mjs';
import {runGuestCheckoutReleaseProbe,guestReleaseMigrations} from '../../scripts/guest-checkout-release-probe.mjs';

test('guest release rehearses the captured QA catalog before native full-release CI',async()=>{
 const db=await PGlite.create({extensions:{btree_gist,uuid_ossp}}),report={checks:[],migrations:[]};
 try{
   await restoreSnapshot(db,await loadSnapshot());await applyProposals(db);
   for(const name of ['20261019182335_multiple_refund_ledger_005188.sql','20261020205407_extension_settlement_005116_005260.sql','20261021210715_initial_booking_refund_history.sql','20261101195507_qa_listing_pause_005445.sql','20261111033631_cancellation_reason_fee_policy.sql'])await db.exec(await readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8'));
   const host='00000000-0000-4000-8000-00000000e201';
   await db.query("insert into auth.users(id,email,raw_user_meta_data) values($1,'host@example.invalid','{\"name\":\"Synthetic host\",\"role\":\"host\"}')",[host]);
   await db.query("insert into public.listings(host_id,title,address,price,spaces,lat,lng,time_zone) values($1,'Synthetic driveway','123 Synthetic Street, Toronto ON M5V 2T6',3,1,43.65,-79.38,'America/Toronto')",[host]);
  await runGuestCheckoutReleaseProbe(db,report);
  assert.equal(report.checks.length,5);assert.ok(report.checks.every(check=>check.status==='passed'));
  assert.deepEqual(report.migrations.map(migration=>migration.name),guestReleaseMigrations);
  assert.ok(report.migrations.every(migration=>/^[0-9a-f]{64}$/.test(migration.sha256)));
 }finally{await db.close();}
});
