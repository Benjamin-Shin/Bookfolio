import {createCipheriv,createDecipheriv,createHash,randomBytes,createHmac,randomUUID} from 'node:crypto';
import {createRemoteJWKSet,jwtVerify} from 'jose';
import {createSupabaseAdminClient} from '@/lib/supabase/server';
import {getAuthSecret} from './get-auth-secret';
import {verifyAppUserCredentials} from './verify-app-user-credentials';

export const ssoIssuer=process.env.ENJOY_SSO_ISSUER || 'https://tynpcelplhlrrtgmegar.supabase.co/auth/v1';
const api=process.env.ENJOY_SSO_API_URL || 'https://api.enjoydev.net/v1';
const jwks=createRemoteJWKSet(new URL(ssoIssuer+'/.well-known/jwks.json'));
interface Credentials {accessToken:string;refreshToken:string;expiresAt:number}
interface State {account:{id:string;email:string;nickname?:string|null;displayName?:string|null;avatarUrl?:string|null}}
interface Stored {id:string;app_user_id:string|null;central_account_id:string;subject:string;client_id:string;credentials:string;revoked_at:string|null}
function key(){return createHash('sha256').update('bookfolio-sso-v1:'+getAuthSecret()).digest();}
export function encrypt(value:Credentials){const iv=randomBytes(12);const c=createCipheriv('aes-256-gcm',key(),iv);const ciphertext=Buffer.concat([c.update(JSON.stringify(value),'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),ciphertext]).toString('base64url');}
function decrypt(value:string):Credentials{const b=Buffer.from(value,'base64url');const d=createDecipheriv('aes-256-gcm',key(),b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]).toString());}
async function identity(token:string,expectedClient:string){const {payload}=await jwtVerify(token,jwks,{issuer:ssoIssuer,audience:'authenticated',algorithms:['ES256','RS256']});if(!payload.sub||payload.client_id!==expectedClient||typeof payload.session_id!=='string'||typeof payload.exp!=='number')throw new Error('Unauthorized');return {subject:payload.sub,expiresAt:payload.exp*1000};}
async function central(token:string,activity=false):Promise<State>{const response=await fetch(api+'/session/'+(activity?'activity':'current'),{method:activity?'POST':'GET',headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(8000)});if(!response.ok)throw new Error(response.status===401||response.status===403?'Unauthorized':'SSO_UNAVAILABLE');return response.json();}
function profile(state:State){return {p_account:state.account.id,p_email:state.account.email,p_name:state.account.nickname||state.account.displayName||null,p_image:state.account.avatarUrl||null};}
async function resolve(state:State,subject:string,proven:string|null=null):Promise<string|null>{const {data,error}=await createSupabaseAdminClient().rpc('bookfolio_resolve_sso',{...profile(state),p_subject:subject,p_proven_user:proven});if(error)throw new Error('SSO_ACCOUNT_LINK_FAILED');return data as string|null;}
export async function createSsoSession(accessToken:string,refreshToken:string,clientId:string){
 const id=await identity(accessToken,clientId);const state=await central(accessToken);
 const userId=await resolve(state,id.subject);
 const {data,error}=await createSupabaseAdminClient().from('bookfolio_sso_sessions').insert({app_user_id:userId,central_account_id:state.account.id,subject:id.subject,client_id:clientId,credentials:encrypt({accessToken,refreshToken,expiresAt:id.expiresAt})}).select('id').single();
 if(error)throw new Error('SSO_SESSION_CREATE_FAILED');return {id:data.id as string,userId,state};
}
export async function readSsoSession(id:string):Promise<Stored|null>{if(!/^[0-9a-f-]{36}$/i.test(id))return null;const {data,error}=await createSupabaseAdminClient().from('bookfolio_sso_sessions').select('*').eq('id',id).is('revoked_at',null).maybeSingle();if(error)throw new Error('SSO_STORAGE_UNAVAILABLE');return data;}
async function credentials(row:Stored):Promise<Credentials>{
 let value=decrypt(row.credentials);if(value.expiresAt>Date.now()+30000)return value;
 const db=createSupabaseAdminClient();const now=new Date().toISOString();
 const {data:lease,error}=await db.from('bookfolio_sso_sessions').update({refresh_lock_until:new Date(Date.now()+15000).toISOString()}).eq('id',row.id).is('revoked_at',null).or('refresh_lock_until.is.null,refresh_lock_until.lt.'+now).select('id').maybeSingle();
 if(error)throw new Error('SSO_STORAGE_UNAVAILABLE');
 if(!lease){for(let i=0;i<20;i++){await new Promise(r=>setTimeout(r,250));const current=await readSsoSession(row.id);if(!current)throw new Error('Unauthorized');value=decrypt(current.credentials);if(value.expiresAt>Date.now()+30000)return value;}throw new Error('SSO_REFRESH_BUSY');}
 try{
  const body=new URLSearchParams({grant_type:'refresh_token',refresh_token:value.refreshToken,client_id:row.client_id});
  if(row.client_id===process.env.ENJOY_SSO_WEB_CLIENT_ID&&process.env.ENJOY_SSO_WEB_CLIENT_SECRET)body.set('client_secret',process.env.ENJOY_SSO_WEB_CLIENT_SECRET);
  const res=await fetch(ssoIssuer+'/oauth/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body,cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!res.ok)throw new Error(res.status<500?'Unauthorized':'SSO_UNAVAILABLE');
  const next=await res.json();const verified=await identity(next.access_token,row.client_id);if(verified.subject!==row.subject)throw new Error('Unauthorized');
  value={accessToken:next.access_token,refreshToken:next.refresh_token||value.refreshToken,expiresAt:verified.expiresAt};
  const {error:save}=await db.from('bookfolio_sso_sessions').update({credentials:encrypt(value),refresh_lock_until:null}).eq('id',row.id).is('revoked_at',null);if(save)throw new Error('SSO_STORAGE_UNAVAILABLE');return value;
 }finally{await db.from('bookfolio_sso_sessions').update({refresh_lock_until:null}).eq('id',row.id);}
}
export async function inspectSsoSession(id:string,activity=false){const row=await readSsoSession(id);if(!row)throw new Error('Unauthorized');try{
 const value=await credentials(row);const state=await central(value.accessToken,activity);
 // Re-resolve every time so central lock/delete/merge/profile changes are authoritative.
 const mapped=await resolve(state,row.subject);if(mapped!==row.app_user_id)throw new Error('Unauthorized');return {row,state};
 }catch(e){if(e instanceof Error&&e.message==='Unauthorized')await revokeSsoSession(id);throw e;}}
export async function linkSsoSession(id:string,email:string,password:string){const row=await readSsoSession(id);if(!row||row.app_user_id)throw new Error('Unauthorized');
 const db=createSupabaseAdminClient();const {data:allowed,error}=await db.rpc('bookfolio_sso_link_attempt',{p_session:id});if(error||!allowed)throw new Error('연결 시도 횟수를 초과했습니다. 통합 로그인을 다시 시작해 주세요.');
 const old=await verifyAppUserCredentials(email.trim().toLowerCase(),password);if(!old)throw new Error('기존 계정의 이메일과 비밀번호를 확인해 주세요.');
 const state=await central((await credentials(row)).accessToken);const userId=await resolve(state,row.subject,old.id);if(userId!==old.id)throw new Error('SSO_ACCOUNT_CONFLICT');
 const {error:save}=await db.from('bookfolio_sso_sessions').update({app_user_id:userId}).eq('id',id).is('revoked_at',null);if(save)throw new Error('SSO_STORAGE_UNAVAILABLE');return userId;
}
export async function revokeSsoSession(id:string){await createSupabaseAdminClient().from('bookfolio_sso_sessions').update({revoked_at:new Date().toISOString()}).eq('id',id);}
export function centralLogoutUrl(){const secret=process.env.BOOKFOLIO_LOGOUT_SECRET;if(!secret||secret.length<32)throw new Error('BOOKFOLIO_LOGOUT_SECRET is required');const now=Math.floor(Date.now()/1000);const payload=Buffer.from(JSON.stringify({source:'bookfolio',aud:'auth',iat:now,exp:now+120,nonce:randomUUID()})).toString('base64url');return 'https://auth.enjoydev.net/sso/bookfolio/logout?ticket='+payload+'.'+createHmac('sha256',secret).update(payload).digest('base64url');}
export async function endSsoSession(id:string){const row=await readSsoSession(id);if(row){try{const value=await credentials(row);await fetch(api+'/session/end',{method:'POST',headers:{Authorization:'Bearer '+value.accessToken},cache:'no-store',signal:AbortSignal.timeout(5000)});await fetch(ssoIssuer+'/logout?scope=global',{method:'POST',headers:{Authorization:'Bearer '+value.accessToken,apikey:process.env.ENJOY_SSO_PUBLISHABLE_KEY||''},signal:AbortSignal.timeout(5000)});}finally{await revokeSsoSession(id);}}return centralLogoutUrl();}
