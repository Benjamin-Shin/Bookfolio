import {SignJWT,jwtVerify} from 'jose';
import {getAuthSecret} from './get-auth-secret';
import {inspectSsoSession} from './sso';
export const MOBILE_JWT_ISSUER='bookfolio-mobile';
export const MOBILE_JWT_ACCESS_TTL='24h';
export const MOBILE_JWT_REFRESH_GRACE_SECONDS=0;
export const MOBILE_JWT_ABSOLUTE_MAX_SECONDS=24*60*60;
export async function signMobileAccessToken(params:{userId:string;email:string;sessionId?:string}){
 if(!params.sessionId)throw new Error('SSO_SESSION_REQUIRED');
 return new SignJWT({email:params.email,sid:params.sessionId}).setProtectedHeader({alg:'HS256'}).setIssuer(MOBILE_JWT_ISSUER).setSubject(params.userId).setIssuedAt().setExpirationTime(MOBILE_JWT_ACCESS_TTL).sign(new TextEncoder().encode(getAuthSecret()));
}
export async function mobileSession(token:string){try{const {payload}=await jwtVerify(token,new TextEncoder().encode(getAuthSecret()),{issuer:MOBILE_JWT_ISSUER,algorithms:['HS256']});if(typeof payload.sid!=='string'||typeof payload.sub!=='string')return null;const current=await inspectSsoSession(payload.sid);if(current.row.app_user_id!==payload.sub)return null;return {userId:payload.sub,email:current.state.account.email,sessionId:payload.sid};}catch(e){if(e instanceof Error&&e.message.startsWith('SSO_'))throw e;return null;}}
export async function verifyMobileAccessToken(token:string){return (await mobileSession(token))?.userId||null;}
export const verifyMobileAccessTokenForRefresh=mobileSession;
