from pathlib import Path
from urllib import request, error, parse
import sys, re, json, secrets
v={}
for line in Path(sys.argv[1]).read_text().splitlines():
 m=re.match(r'([A-Z_]+)=(.*)',line.strip())
 if m: v[m[1]]=m[2].strip('"\'')
api=v.get('API_URL') or v.get('SUPABASE_URL')
key=v.get('ANON_KEY') or v.get('PUBLISHABLE_KEY') or v.get('SUPABASE_PUBLISHABLE_KEY')
assert api and key, 'Required local API URL or publishable key unavailable'
url=parse.urlparse(api); assert url.hostname in ('127.0.0.1','localhost','::1'), 'Non-loopback API rejected'
api=api.rstrip('/')
client=request.build_opener(request.ProxyHandler({}))
count=0
def call(method,path,token=None,body=None,headers=None):
 h={'apikey':key,'Accept':'application/json'}
 if token: h['Authorization']='Bearer '+token
 elif key.startswith('eyJ'): h['Authorization']='Bearer '+key
 if body is not None:h['Content-Type']='application/json'
 h.update(headers or {})
 req=request.Request(api+path,data=json.dumps(body).encode() if body is not None else None,headers=h,method=method)
 try:
  with client.open(req,timeout=45) as r: status=r.status; raw=r.read()
 except error.HTTPError as e: status=e.code;raw=e.read()
 try: data=json.loads(raw) if raw else None
 except Exception:data=None
 return status,data

def check(name,truth,status=None):
 global count
 if not truth: raise AssertionError(name+(' [HTTP '+str(status)+']' if status else ''))
 count+=1;print(f'PASS {count:02d}: {name}',flush=True)

catalog='/rest/v1/eger_catalog'; apps='/rest/v1/eger_applications'; tasks='/rest/v1/eger_tasks'; pref={'Prefer':'return=representation'}
fixture={'college':'qa-fictional','cycle':'Fall 2027'}
s,d=call('GET',catalog+'?select=college,cycle&college=eq.qa-fictional');check('guest reads reviewed synthetic catalog',s==200 and d==[fixture],s)
s,d=call('GET',apps+'?select=*');check('guest cannot read private applications',s in (401,403),s)
s,d=call('POST',catalog,body={'college':'qa-unreviewed','cycle':'Fall 2027','display_name':'QA bogus','source':'https://qa.invalid/catalog','checked_on':'2026-12-24'});check('guest cannot publish arbitrary catalog record',s in (401,403),s)
s,d=call('POST','/auth/v1/signup',body={});check('anonymous signup disabled',400<=s<500 and isinstance(d,dict) and d.get('error_code')=='anonymous_provider_disabled',s)
run=secrets.token_hex(5); password='QA8!'+secrets.token_urlsafe(24)
import time
def confirm_fixture(address):
 # The only mail service this harness may contact is the runner's Mailpit.
 try:
  for _ in range(30):
   with client.open('http://127.0.0.1:54324/api/v1/messages',timeout=3) as resp:
    messages=json.load(resp)['messages']
   for msg in messages:
    if not any(item['Address']==address for item in msg['To']): continue
    with client.open('http://127.0.0.1:54324/api/v1/message/'+parse.quote(msg['ID'],safe=''),timeout=3) as resp:
     html=json.load(resp)['HTML']
    match=re.search(r'http://127[.]0[.]0[.]1:3314/account#confirm=([a-f0-9]{40,128})',html)
    if not match:
     # Classify the template without emitting URLs, message bodies, or proof values.
     custom='Fictional student verification' in html
     href=re.search(r'href="([^"]+)"',html)
     link=parse.urlparse(href[1]) if href else None
     print('Mail diagnostic: custom marker='+str(custom)+', expected subject='+str(msg.get('Subject')=='Synthetic confirmation')+', local account route='+str(bool(link and link.hostname=='127.0.0.1' and link.port==3314 and link.path=='/account'))+', default verify route='+str(bool(link and link.path.endswith('/verify')))+', fragment length='+str(len(link.fragment) if link else 0),flush=True)
     raise SystemExit('Unexpected local confirmation template')
    return call('POST','/auth/v1/verify',body={'type':'signup','token_hash':match[1]})
   time.sleep(.25)
 except Exception:
  raise SystemExit('Local mail reader unavailable') from None
 raise SystemExit('Local confirmation missing')

users=[]
for label in ('a','b'):
 email=f'eger-qa-{label}-{run}@example.invalid'; s,d=call('POST','/auth/v1/signup',body={'email':email,'password':password})
 check(f'synthetic {label} signup needs confirmation',s in (200,201) and isinstance(d,dict) and not d.get('access_token'),s)
 s,d=confirm_fixture(email)
 check(f'fictional user {label.upper()} receives valid auth session',s in (200,201) and isinstance(d,dict) and bool(d.get('access_token')) and bool(d.get('user',{}).get('id')),s);users.append((email,d['user']['id'],d['access_token'],d.get('refresh_token')))
ea,ua,ta,ra=users[0];eb,ub,tb,rb=users[1]
check('two synthetic identities are distinct',ua!=ub)
s,d=call('POST',apps,ta,fixture,pref);check('A creates an owned application',s==201 and d[0]['owner_id']==ua,s)
s,d=call('POST',apps,ta,fixture,pref);check('duplicate same-cycle application rejected',s==409,s)
s,d=call('GET',apps+'?select=*',tb);check('B cannot see A application',s==200 and d==[],s)
s,d=call('PATCH',apps+'?owner_id=eq.'+ua,tb,{'admission_target':'2027-01-01'},pref);check('B cannot update A application',s==200 and d==[],s)
s,d=call('DELETE',apps+'?owner_id=eq.'+ua,tb,headers=pref);check('B cannot delete A application',s==200 and d==[],s)
s,d=call('POST',apps,tb,{**fixture,'owner_id':ua},pref);check('B cannot forge A ownership',s in (401,403),s)
s,d=call('POST',apps,tb,fixture,pref);check('B creates separate own plan for same cycle',s==201 and d[0]['owner_id']==ub,s)
s,d=call('PATCH',apps+'?owner_id=eq.'+ua,ta,{'admission_target':'2027-01-02'},pref);check('A updates personal target',s==200 and len(d)==1 and d[0]['admission_target']=='2027-01-02',s)
s,d=call('PATCH',apps+'?owner_id=eq.'+ua,ta,{'owner_id':ub},pref);check('ownership key is not changeable',s in (400,401,403),s)
record={**fixture,'track':'admission','task':'route','done':False}
s,d=call('POST',tasks,ta,record,pref);check('A creates own checklist task',s==201 and d[0]['owner_id']==ua,s)
s,d=call('GET',tasks+'?select=*',tb);check('B cannot see A checklist task',s==200 and d==[],s)
s,d=call('POST',tasks,tb,{**record,'owner_id':ua},pref);check('B cannot forge A checklist ownership',s in (401,403),s)
s,d=call('POST',tasks,ta,{**record,'cycle':'Fall 2028'},pref);check('invalid cycle link rejected',s in (400,409),s)
s,d=call('POST',tasks,ta,{**record,'task':'unapproved-task'},pref);check('invalid task rejected',s in (400,409),s)
s,d=call('PATCH',tasks+'?owner_id=eq.'+ua,ta,{'done':True},pref);check('A completes own task',s==200 and len(d)==1 and d[0]['done']==True,s)
s,d=call('GET','/rest/v1/drafts?select=*',ta,headers={'Accept-Profile':'eger_private'});check('private editorial schema excluded from external Data API',s in (400,401,403,404,406),s)
s,d=call('GET',apps+'?select=*','invalid-token');check('fabricated bearer token rejected',s in (400,401,403),s)
s,d=call('POST','/auth/v1/logout?scope=global',ta);check('A logout succeeds',s in (200,204),s)
check('A received refresh token before revocation',bool(ra))
s,d=call('POST','/auth/v1/token?grant_type=refresh_token',body={'refresh_token':ra});check('A revoked refresh token denied',s in (400,401,403),s)
s,d=call('POST','/auth/v1/token?grant_type=password',body={'email':ea,'password':password});check('A can sign back in with a new session',s==200 and isinstance(d,dict) and bool(d.get('access_token')),s); ta2=d['access_token']
s,d=call('GET',apps+'?select=*',ta2);check('A personal target persists across sessions',s==200 and len(d)==1 and d[0]['admission_target']=='2027-01-02' and d[0]['owner_id']==ua,s)
s,d=call('GET',tasks+'?select=*',ta2);check('A completed task persists across sessions',s==200 and len(d)==1 and d[0]['done']==True,s)
s,d=call('DELETE',apps+'?owner_id=eq.'+ua,ta2,headers=pref);check('A can remove own application',s==200 and len(d)==1,s)
s,d=call('GET',tasks+'?select=*',ta2);check('application deletion cascades only own checklist',s==200 and d==[],s)
s,d=call('GET',apps+'?select=*',tb);check('B plan survives A deletion',s==200 and len(d)==1 and d[0]['owner_id']==ub,s)
s,d=call('DELETE',apps+'?owner_id=eq.'+ub,tb,headers=pref);check('B clears API-only fixture before browser tests',s==200 and len(d)==1,s)
print(f'PASS: {count} actual local Auth/PostgREST checks. No credentials printed.',flush=True)

# Run the built Next app with only the generated fixture credentials and public key.
import os, subprocess, time
# Staff fixtures are enrolled by this disposable harness, not by the web app.
from base64 import b32decode
import struct, hmac, hashlib
def totp(secret):
 raw=b32decode(secret.upper()+'='*((8-len(secret)%8)%8))
 digest=hmac.new(raw,struct.pack('>Q',int(time.time())//30),hashlib.sha1).digest()
 offset=digest[-1]&15
 return str((struct.unpack('>I',digest[offset:offset+4])[0]&0x7fffffff)%1000000).zfill(6)
staff={}
for role in ('editor','reviewer','publisher'):
 email=f'eger-qa-{role}-{run}@example.invalid'
 s,d=call('POST','/auth/v1/signup',body={'email':email,'password':password})
 check('synthetic staff signup requires confirmation',s in (200,201) and not d.get('access_token'),s)
 s,d=confirm_fixture(email)
 check('synthetic staff confirmed',s in (200,201) and bool(d.get('user',{}).get('id')),s)
 uid=d['user']['id']; token=d['access_token']
 assert re.fullmatch(r'[a-f0-9-]{36}',uid)
 # No privileged key enters Next or browser. The loopback operator provisions roles.
 subprocess.run([sys.argv[2],'db','query',f"insert into eger_private.staff(actor,duty) values ('{uid}','{role}')"],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 s,d=call('POST','/auth/v1/factors',token,{'factor_type':'totp','friendly_name':'Synthetic authenticator'})
 check('provider enrolls TOTP fixture',s in (200,201) and bool(d.get('totp',{}).get('secret')),s)
 factor=d['id']; secret=d['totp']['secret']
 s,d=call('POST',f'/auth/v1/factors/{factor}/challenge',token,{})
 check('provider issues enrollment challenge',s in (200,201) and bool(d.get('id')),s)
 s,d=call('POST',f'/auth/v1/factors/{factor}/verify',token,{'challenge_id':d['id'],'code':totp(secret)})
 check('provider verifies enrolled TOTP',s in (200,201) and bool(d.get('access_token')),s)
 staff[role]={'secret':secret,'id':uid,'enrolled_step':int(time.time())//30}

assert api == 'http://127.0.0.1:54321'
env=dict(os.environ,EGER_MODE='isolated-ci',EGER_TEST_URL=api,EGER_TEST_PASSWORD=password,
         EGER_TEST_RUN=run,EGER_TEST_PUBLIC_KEY=key)
server=subprocess.Popen(['node','node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3314'],
                        env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 for _ in range(40):
  if server.poll() is not None: raise SystemExit('Test app stopped during startup')
  try:
   with client.open('http://127.0.0.1:3314/sign-in',timeout=3) as r:
    if r.status==200: break
  except Exception: time.sleep(.5)
 else: raise SystemExit('Test app unavailable')
 student=subprocess.Popen(['node','tests/student.mjs'],env=dict(os.environ,EGER_TEST_PUBLIC_KEY=key))
 try:
  result=subprocess.run(['node','tests/lifecycle.mjs'],env=dict(os.environ,EGER_TEST_RUN=run,EGER_TEST_PUBLIC_KEY=key))
 finally:
  student.wait(timeout=200)
 if student.returncode or result.returncode: raise SystemExit('Browser checks failed')
 s,d=call('POST','/auth/v1/token?grant_type=password',body={'email':eb,'password':password})
 check('B account survives C deletion',s==200 and d.get('user',{}).get('id')==ub,s)
 s,d=call('GET',apps+'?select=college,cycle,owner_id',d['access_token'])
 check('B plans survive C deletion',s==200 and any(row['owner_id']==ub and row['college']=='northfield' for row in d),s)
 print('PASS: 2 cross-account privacy survival checks',flush=True)
 result=subprocess.run(['node','tests/staff.mjs'],env=dict(os.environ,EGER_STAFF_FIXTURES=json.dumps(staff),EGER_TEST_PUBLIC_KEY=key,EGER_TEST_CLI=sys.argv[2]))
 if result.returncode: raise SystemExit('Staff checks failed')
 # Reuse the last disposable MFA fixture only after the staff suite has revoked its role.
 # The isolated staging SQL creates no roles and has no dependency on app tables.
 db_command=['docker','exec','-i','supabase_db_eger-ci-test','psql','-X','-U','postgres','-d','postgres','-At','-v','ON_ERROR_STOP=1']
 with Path('staging/session.sql').open('rb') as migration:
  subprocess.run(db_command,stdin=migration,check=True,stdout=subprocess.DEVNULL)
 rpc='/rest/v1/rpc/eger_stage_active'
 args={'expected_user':uid,'expected_factor':factor}
 for attempt in range(15):
  status,_=call('POST',rpc,body=args)
  if status in (401,403):break
  time.sleep(1)
 check('anonymous staging RPC denied',status in (401,403),status)
 status,login=call('POST','/auth/v1/token?grant_type=password',body={'email':email,'password':password})
 check('staging AAL1 credential',status==200,status)
 status,active=call('POST',rpc,login['access_token'],args)
 check('password alone denied',status==200 and active is False,status)
 call('POST','/auth/v1/logout?scope=local',login['access_token'],{})
 # Use a fresh TOTP step. No fixture values go into command arguments or output.
 time.sleep(31-time.time()%30)
 fixture=dict(email=email,password=password,id=uid,factor=factor,key=key,code=totp(secret))
 result=subprocess.run(['node','tests/owner-browser.mjs','--loopback'],env=dict(os.environ,EGER_STAGE_TEST=json.dumps(fixture)))
 if result.returncode: raise SystemExit('Isolated staging journey failed')
 print('PASS: staging RPC anonymous and AAL1 denial, MFA browser and logout',flush=True)
 # The isolated runner uses only local Mailpit and the ephemeral test service.
 fixture_email='eger-owner@example.invalid'
 status,_=call('POST','/auth/v1/signup',body={'email':fixture_email,'password':password})
 check('loopback enrollment fixture',status in (200,201),status)
 status,owner=confirm_fixture(fixture_email)
 check('local test mailbox confirmation',status in (200,201),status)
 call('POST','/auth/v1/logout?scope=local',owner['access_token'],{})
 enrollment=dict(uid=owner['user']['id'],password=password,key=key)
 result=subprocess.run(['node','tests/enroll-owner.mjs','--loopback'],env=dict(os.environ,EGER_ENROLL_TEST=json.dumps(enrollment)))
 if result.returncode: raise SystemExit('Private enrollment test failed')
finally:
 server.terminate()
 server.wait(timeout=10)
