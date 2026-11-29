import {auth,signOut} from '@/auth';
import {endSsoSession,centralLogoutUrl} from '@/lib/auth/sso';
import {NextRequest,NextResponse} from 'next/server';
export async function POST(request:NextRequest){const expected=new URL(process.env.AUTH_URL||process.env.NEXT_PUBLIC_APP_URL||request.url).origin;if(request.headers.get('origin')!==expected)return new NextResponse('Forbidden',{status:403});const session=await auth();const target=session?.ssoSessionId?await endSsoSession(session.ssoSessionId):centralLogoutUrl();await signOut({redirectTo:target});}
