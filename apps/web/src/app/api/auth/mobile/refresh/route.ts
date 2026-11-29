import {NextRequest,NextResponse} from 'next/server';
import {signMobileAccessToken,mobileSession} from '@/lib/auth/mobile-jwt';
export async function POST(request:NextRequest){try{const auth=request.headers.get('authorization');const current=auth?.startsWith('Bearer ')?await mobileSession(auth.slice(7)):null;if(!current)return NextResponse.json({error:'세션이 만료되었습니다.'},{status:401});return NextResponse.json({accessToken:await signMobileAccessToken(current)},{headers:{'Cache-Control':'no-store'}});}catch{return NextResponse.json({error:'인증 서버에 연결하지 못했습니다.'},{status:503});}}
