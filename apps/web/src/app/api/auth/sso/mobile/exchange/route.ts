import {NextRequest,NextResponse} from 'next/server';
import {createSsoSession,revokeSsoSession} from '@/lib/auth/sso';
import {signMobileAccessToken} from '@/lib/auth/mobile-jwt';
export async function POST(request:NextRequest){try{
 const body=await request.json();if(typeof body.accessToken!=='string'||typeof body.refreshToken!=='string'||body.accessToken.length>16000||body.refreshToken.length>16000)return NextResponse.json({error:'Invalid token'},{status:400});
 const clientId=process.env.ENJOY_SSO_MOBILE_CLIENT_ID;if(!clientId)return NextResponse.json({error:'SSO_NOT_CONFIGURED'},{status:503});
 const session=await createSsoSession(body.accessToken,body.refreshToken,clientId);
 if(!session.userId){await revokeSsoSession(session.id);return NextResponse.json({error:'기존 계정 연결이 필요합니다. 웹에서 기존 비밀번호로 연결하거나 관리자에게 연결을 요청해 주세요.',code:'ACCOUNT_LINK_REQUIRED'},{status:409});}
 return NextResponse.json({accessToken:await signMobileAccessToken({userId:session.userId,email:session.state.account.email,sessionId:session.id})},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:'통합 인증을 확인하지 못했습니다.'},{status:401});}}
