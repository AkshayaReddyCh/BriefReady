// Isolated PostgreSQL WASM. Never opens a network/database connection.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const {PGlite}=require(require.resolve("@electric-sql/pglite",{paths:[process.env.PGDIR||process.cwd()]}));
async function run(){
 const db=new PGlite();
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,last_sign_in_at timestamptz,is_anonymous boolean default false);
 create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
 create function auth.uid() returns uuid language sql as $$select current_setting('request.actor',true)::uuid$$;
 grant usage on schema auth to authenticated;`);
 const folder=path.resolve(__dirname,"../../supabase/migrations");
 for(const file of fs.readdirSync(folder).filter(x=>x.endsWith(".sql")).sort()){
  console.log(file);
  await db.exec(fs.readFileSync(path.join(folder,file),"utf8").replace("CREATE EXTENSION IF NOT EXISTS pgcrypto;",""));
 }
 const query=async(sql,args=[])=>(await db.query(sql,args)).rows;
 const row=async(...args)=>(await query(...args))[0];
 if(process.argv.includes("--bridge")){
   await db.exec("set role service_role");
   console.log("READY");
   for await(const line of require("node:readline").createInterface({input:process.stdin})){
     const [sql,args]=JSON.parse(line);
     try{console.log(JSON.stringify({rows:await query(sql,args)}))}
     catch(e){console.log(JSON.stringify({error:e.message,detail:e.detail,where:e.where}))}
   }
   return db.close();
 }
 const uid=()=>require('node:crypto').randomUUID();
 const owner=uid(), outsider=uid(),sid=uid(), guest=uid(), pid=uid(),cid=uid();
 await query("insert into auth.users(id,email,email_confirmed_at) values($1,'a@example.org',now()),($2,'b@example.org',now())",[owner,outsider]);
 await query("insert into auth.sessions(id,user_id) values($1,$2)",[sid,owner]);
 await db.exec("set role service_role");
 await query("insert into clients(id,freelancer_id,name,email) values($1,$2,'Bakery','client@example.org')",[cid,owner]);
 await query("insert into guest_sessions(id,token_digest,expires_at) values($1,'guest',now()+interval '72 hours')",[guest]);
 await query("insert into projects(id,guest_session_id,name,original_request) values($1,$2,'Bakery','Bakery site')",[pid,guest]);
 let member=null,gid=guest;
 const write=async(action,body)=>(await row("select project_write($1,$2,$3,$4,$5) as x",[pid,member,gid,action,JSON.stringify(body)])).x;
 const analysis=JSON.parse(fs.readFileSync(path.join(process.env.PGDIR,'analysis.json'),'utf8').replace(/^\uFEFF/,''));
 const review=await write('review',{base:null,label:'Original',analysis,changes:[]});
 const v1=await write('apply',review);
 assert.equal((await write('apply',review)).id,v1.id);
 const draft=await write('draft',{analysis_id:v1.context.analysis_id,title:'Questions',questions:analysis.questions});
 const link=await write('publish',{id:draft.id,updated_at:draft.updated_at,hours:100,digest:'share'});
 assert(!link.token_digest);
 assert.equal((await row("select expires_at<now()+interval '73 hours' ok from questionnaire_share_links")).ok,true);
 const answers=analysis.questions.map(q=>({question_canonical_id:q.id,custom_answer_text:'Clarification'}));
 const submit=()=>row("select submit_client_questionnaire('share','te',$1) as id",[JSON.stringify(answers)]);
 const receipt=await submit();
 await assert.rejects(submit);
 assert.equal((await row('select count(*) n from notifications')).n,1);
 await db.exec("begin; update guest_sessions set expires_at=now()-interval '1 second'; select cleanup_expired_guest_sessions()");
 assert.equal((await row('select count(*) n from projects')).n,0);
 assert.equal((await row('select count(*) n from client_answers')).n,0);
 await db.exec("rollback");
 const transfer=async()=>row("select transfer_guest_project($1,$2,$3,'guest') ok",[pid,owner,sid]);
 assert.equal((await transfer()).ok,true);
 assert.equal((await transfer()).ok,false);
 await assert.rejects(()=>write('brief',{}));
 gid=null;member=owner;
 await query("update projects set client_id=$1 where id=$2",[cid,pid]);
 const rev2=await write('review',{base:v1.context.analysis_id,submission:receipt.id,label:'Update',analysis,changes:[]});
 const v=await write('apply',rev2);
 assert.equal(v.version_number,2);
 await write('resource',{name:'Logo',owner_role:'client',is_required:true,is_received:false,notes:''});
 await query("insert into alignment_access(project_id,version_id,digest,expires_at,recipient) values($1,$2,'client',now()+interval '1 day','client@example.org')",[pid,v.id]);
 const align=async(who,action,text='',revision=0)=>(await row("select project_alignment($1,$2,$3,$4) as x",[pid,who?owner:null,who?null:'client',JSON.stringify({version:v.id,decision:analysis.requirements[0].id,action,text,revision})])).x;
 assert.equal((await align(true,'interpret','Pickup')).state,'waiting');
 assert.equal((await align(false,'interpret','Delivery')).state,'review');
 await align(true,'propose','Pickup on Saturday');
 assert.equal((await align(true,'accept','',1)).state,'pending');
 await assert.rejects(()=>align(true,'accept','',1));
 assert.equal((await align(false,'accept','',1)).state,'agreed');
 assert.equal((await align(false,'propose','Delivery on Saturday',1)).state,'pending');
 assert.equal((await align(true,'reject','',2)).state,'rejected');
 await align(true,'propose','Latest proposal',2);
 await align(true,'accept','',3);
 await align(false,'accept','',3);
 const v3=await write("apply",await write("review",{base:v.context.analysis_id,label:"Scope",analysis,changes:[],affected:[]}));
 assert.equal(v3.context.agreements[analysis.requirements[0].id].revision,3);
 const v4=await write("apply",await write("review",{base:v3.context.analysis_id,label:"New scope",analysis,changes:[],affected:[analysis.requirements[0].id]}));
 assert.deepEqual(v4.context.agreements,{});
 assert.equal((await row('select freelancer_dashboard($1) d',[owner])).d.projects,1);
 await query("select cleanup_expired_guest_sessions()");
 assert.equal((await row("select count(*) n from projects")).n,1);
 await db.exec("reset role; set role authenticated; set request.actor='"+outsider+"'");
 assert.equal((await query('select * from projects')).length,0);
 await assert.rejects(()=>write('brief',{}));
 console.log('Postgres transactions, transfer, isolation, consent and replay passed');
 await db.close()
}
run().catch(e=>{console.error(e.message,e.detail,e.where,e.position);process.exitCode=1})
