// Run only against a fresh temporary PostgreSQL instance provisioned by native_design.py.
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {Client} = require(require.resolve("pg",{paths:[process.env.BR_NATIVE]}));

async function run() {
 const config = JSON.parse(fs.readFileSync(0, "utf8"));
 const clients = Array.from({length:3},()=>new Client({user:"br_test",host:"127.0.0.1",
  port:config.port,password:config.password,database:"postgres",statement_timeout:10000}));
 const [admin,a,b] = clients;
 try {
  await Promise.all(clients.map(c=>c.connect()));
  const rows = async(c,sql,args=[]) => (await c.query(sql,args)).rows;
  const one = async(c,sql,args=[]) => (await rows(c,sql,args))[0];
  assert.equal(path.resolve((await one(admin,"show data_directory")).data_directory),path.resolve(config.data));
  await admin.query("create role anon; create role authenticated; create role service_role bypassrls; create schema auth;"+
    "create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,last_sign_in_at timestamptz,is_anonymous boolean default false);"+
    "create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);"+
    "create function auth.uid() returns uuid language sql as $$select current_setting('request.actor',true)::uuid$$;grant usage on schema auth to authenticated;");
  const folder=path.resolve(__dirname,"../../supabase/migrations");
  for(const file of fs.readdirSync(folder).filter(f=>f.endsWith(".sql")).sort()){
   await admin.query(fs.readFileSync(path.join(folder,file),"utf8").replace("CREATE EXTENSION IF NOT EXISTS pgcrypto;",""));
  }
  const [owner,guest,pid,sid,cid]=Array.from({length:5},()=>randomUUID());
  await admin.query("insert into auth.users(id,email,email_confirmed_at) values($1,'owner@example.org',now())",[owner]);
  await admin.query("insert into auth.sessions(id,user_id) values($1,$2)",[sid,owner]);
  await admin.query("insert into clients(id,freelancer_id,name,email) values($1,$2,'Clinic','client@example.org')",[cid,owner]);
  await admin.query("insert into guest_sessions(id,token_digest,expires_at) values($1,'guest',now()+interval '4 hours')",[guest]);
  await admin.query("insert into projects(id,guest_session_id,name,original_request) values($1,$2,'Clinic','Clinic')",[pid,guest]);
  const analysis=JSON.parse(fs.readFileSync(path.join(process.env.PGDIR,"analysis.json"),"utf8").replace(/^\uFEFF/,""));
  const write=async(op,data)=>(await one(a,"select project_write($1,null,$2,$3,$4) x",[pid,guest,op,data])).x;
  const v=await write("apply",await write("review",{base:null,label:"Initial",analysis,changes:[]}));
  const draft=await write("draft",{analysis_id:v.context.analysis_id,title:"Preferences",questions:analysis.questions});
  const link=await write("publish",{id:draft.id,updated_at:draft.updated_at,hours:3,digest:"share"});
  const rpc=async(c,body,digest=null,uid=null,gid=null)=>(await one(c,
    "select design_action($1,$2,$3,$4,$5) x",[digest?null:pid,uid,gid,digest,body])).x;
  const offer={action:"offer",version:1,link_id:link.id,offered:[]};
  for(const role of ["anon","authenticated"]){
   await a.query("set role "+role);
   await assert.rejects(()=>rpc(a,offer,null,null,guest),e=>e.code==="42501");
   await assert.rejects(()=>a.query("select * from design_rounds"),e=>e.code==="42501");
  }
  assert.equal((await one(admin,"select relrowsecurity from pg_class where oid='design_rounds'::regclass")).relrowsecurity,true);
  await Promise.all([a,b].map(c=>c.query("set role service_role")));
  assert.equal((await rpc(a,offer,null,owner)).error,404);
  assert.equal((await rpc(a,offer,null,null,guest)).status,"awaiting_preferences");
  const submission={action:"preferences",revision_id:link.revision_id,choice:"recommend",references:[]};
  await admin.query("begin; update questionnaire_share_links set expires_at=now()-interval '1 second'");
  assert.equal((await rpc(admin,submission,"share")).error,410);
  await admin.query("rollback");
  const submissions=await Promise.all([a,b].map(c=>rpc(c,submission,"share")));
  assert.equal(submissions.filter(r=>r.error===409).length,1);
  assert.equal(submissions.filter(r=>r.preferences?.choice==="recommend").length,1);
  await admin.query("begin; update guest_sessions set expires_at=now()-interval '1 second'");
  assert.equal((await rpc(admin,{action:"read",version:1},null,null,guest)).error,410);
  await admin.query("select cleanup_expired_guest_sessions()");
  assert.equal((await one(admin,"select count(*) n from design_rounds")).n,"0");
  await admin.query("rollback");
  assert.equal((await one(a,"select transfer_guest_project($1,$2,$3,'guest') ok",[pid,owner,sid])).ok,true);
  assert.equal((await rpc(a,{action:"read",version:1},null,null,guest)).error,410);
  await admin.query("update projects set client_id=$1 where id=$2",[cid,pid]);
  const propose={action:"propose",version:1,revision:0,direction:"Editorial",references:[],feasibility:"Private"};
  const proposals=await Promise.all([a,b].map(c=>rpc(c,propose,null,owner)));
  assert.equal(proposals.filter(x=>x.error===409).length,1);
  const key="d".repeat(64), invite={action:"invite",digest:key,recipient:"client@example.org",version:1,revision:1,
    expires_at:new Date(Date.now()+3600000).toISOString()};
  assert.equal((await rpc(a,invite,null,owner)).status,"awaiting_approval");
  const vote={action:"approve",version:1,revision:1};
  await admin.query("begin; update design_rounds set expires_at=now()-interval '1 second'");
  assert.equal((await rpc(admin,vote,key)).error,410);
  await admin.query("rollback");
  const votes=await Promise.all([rpc(a,vote,null,owner),rpc(b,vote,key)]);
  assert.deepEqual(votes.map(x=>x.status).sort(),["agreed","one_approved"]);
  assert.equal((await rpc(a,vote,key)).error,409);
  assert.equal((await one(admin,"select count(*) n from notifications where event_type='design_approve'")).n,"2");
  assert.equal((await one(admin,"select count(*) n from notifications where event_type='design_preferences'")).n,"1");
  assert.equal((await rpc(a,{action:"read",version:1},null,owner)).preferences.choice,"recommend");
  console.log("Native PostgreSQL passed: RLS/privileges, concurrent submissions, proposals and votes, expiry, purge, transfer and replay");
 }finally{await Promise.all(clients.map(c=>c.end()))}
}
run().catch(e=>{console.error(e.code||e.name,e.message,e.where);process.exitCode=1});
