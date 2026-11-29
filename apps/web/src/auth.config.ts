import type {NextAuthConfig} from 'next-auth';
import {createSsoSession,inspectSsoSession,ssoIssuer,endSsoSession} from '@/lib/auth/sso';
import {getAppUserRole} from '@/lib/auth/get-app-user-role';
export const authConfig={
 providers:[{id:'enjoy-sso',name:'Enjoy ID',type:'oidc',issuer:ssoIssuer,
 clientId:process.env.ENJOY_SSO_WEB_CLIENT_ID,clientSecret:process.env.ENJOY_SSO_WEB_CLIENT_SECRET,
 client:{token_endpoint_auth_method:'client_secret_post'},
 authorization:{params:{scope:'openid email profile'}},checks:['pkce','state','nonce'],
 profile(profile){return {id:profile.sub,email:profile.email,name:profile.name,image:profile.picture};}}],
 session:{strategy:'jwt'},pages:{signIn:'/login',error:'/login'},trustHost:true,
 callbacks:{
  async redirect({url,baseUrl}){const target=new URL(url,baseUrl);if(target.origin===new URL(baseUrl).origin)return target.href;if(target.origin==='https://auth.enjoydev.net'&&target.pathname==='/sso/bookfolio/logout'&&target.searchParams.has('ticket'))return target.href;return baseUrl;},
  async jwt({token,account}){
   if(account?.provider==='enjoy-sso'){
    if(!account.access_token||!account.refresh_token||!process.env.ENJOY_SSO_WEB_CLIENT_ID)throw new Error('SSO_TOKEN_REQUIRED');
    const session=await createSsoSession(account.access_token,account.refresh_token,process.env.ENJOY_SSO_WEB_CLIENT_ID);token.ssoSessionId=session.id;
   }
   if(typeof token.ssoSessionId!=='string')return null;
   try{const {row,state}=await inspectSsoSession(token.ssoSessionId);token.sub=row.app_user_id||'';token.email=state.account.email;token.name=state.account.nickname||state.account.displayName;token.picture=state.account.avatarUrl;token.role=row.app_user_id?await getAppUserRole(row.app_user_id):'USER';return token;}
   catch(e){if(e instanceof Error&&e.message==='Unauthorized')return null;throw e;}
  },
  async session({session,token}){session.user.id=token.sub||'';session.user.email=token.email||'';session.user.name=token.name;session.user.image=token.picture;session.user.role=token.role==='ADMIN'?'ADMIN':token.role==='STAFF'?'STAFF':'USER';session.ssoSessionId=typeof token.ssoSessionId==='string'?token.ssoSessionId:undefined;session.needsAccountLink=!token.sub;return session;}
 },events:{async signOut(message){if('token' in message&&typeof message.token?.ssoSessionId==='string')await endSsoSession(message.token.ssoSessionId);}}
} satisfies NextAuthConfig;
