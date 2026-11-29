import {NextRequest,NextResponse} from 'next/server';
import {auth} from '@/auth';
import {mobileSession} from '@/lib/auth/mobile-jwt';
import {inspectSsoSession,endSsoSession} from '@/lib/auth/sso';
async function id(request:NextRequest){const token=request.headers.get('authorization');if(token?.startsWith('Bearer '))return (await mobileSession(token.slice(7)))?.sessionId;const session=await auth();return session?.user?.id?session.ssoSessionId:undefined;}
export async function GET(request:NextRequest){try{const sid=await id(request);if(!sid)throw new Error('Unauthorized');await inspectSsoSession(sid);return NextResponse.json({active:true},{headers:{'Cache-Control':'no-store'}});}catch(e){return NextResponse.json({active:false},{status:e instanceof Error&&e.message==='Unauthorized'?401:503});}}
export async function POST(request:NextRequest){
 const origin=request.headers.get('origin');if(!request.headers.get('authorization')&&origin!==new URL(process.env.AUTH_URL||process.env.NEXT_PUBLIC_APP_URL||request.url).origin)return NextResponse.json({error:'Forbidden'},{status:403});
 try{const sid=await id(request);if(!sid)throw new Error('Unauthorized');const body=await request.json();if(body.action==='logout')return NextResponse.json({logoutUrl:await endSsoSession(sid)},{headers:{'Cache-Control':'no-store'}});if(body.action!=='activity')return NextResponse.json({error:'Invalid action'},{status:400});await inspectSsoSession(sid,true);return NextResponse.json({active:true});}catch(e){return NextResponse.json({active:false},{status:e instanceof Error&&e.message==='Unauthorized'?401:503});}
}
