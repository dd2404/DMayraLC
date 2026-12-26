import { PGlite } from '@electric-sql/pglite'; import fs from 'node:fs';
export const ADMIN='11111111-1111-1111-1111-111111111111', OTHER='22222222-2222-2222-2222-222222222222', BUYER='33333333-3333-3333-3333-333333333333';
export async function make(){ const db=new PGlite();
 await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,email text);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid',true),'')::uuid $$;
 grant usage on schema auth to anon, authenticated;
 alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant all on functions to anon, authenticated;
 create schema storage; create table storage.buckets(id text primary key,name text,public bool,file_size_limit bigint,allowed_mime_types text[]); create table storage.objects(bucket_id text);`);
 const sql=fs.readFileSync(new URL('../supabase/schema.sql', import.meta.url),'utf8'); await db.exec(sql); await db.exec(sql);
 await db.exec(`insert into auth.users values('${ADMIN}','a'),('${OTHER}','b'),('${BUYER}','c@d.my'); insert into admins values('${ADMIN}')`);
 const call=(uid,fn,p)=>db.transaction(async t=>{ if(!/^\w+$/.test(fn))throw Error('fn'); await t.query(`select set_config('t.uid',$1,true)`,[uid??'']); await t.exec('set local role '+(uid?'authenticated':'anon'));
  const r=await t.query(`select ${fn}(${p===undefined?'':'$1::jsonb'}) as r`,p===undefined?[]:[JSON.stringify(p)]); return r.rows[0].r});
 return {db,call}; }
