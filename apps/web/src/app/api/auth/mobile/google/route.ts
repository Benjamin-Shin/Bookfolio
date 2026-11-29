import {NextResponse} from 'next/server';
export async function POST(){return NextResponse.json({code:'SSO_REQUIRED',error:'Enjoy ID 통합 로그인을 사용해 주세요.'},{status:410});}
