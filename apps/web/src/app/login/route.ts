import {NextRequest,NextResponse} from 'next/server';
import {auth,signIn} from '@/auth';
export async function GET(request:NextRequest){
 const params=request.nextUrl.searchParams;
 const base=new URL(process.env.AUTH_URL||process.env.NEXT_PUBLIC_APP_URL||request.url);
 if(params.has('signedOut'))return NextResponse.redirect(new URL('/',base));
 if(params.has('error'))return NextResponse.redirect(new URL('/auth/error',base));
 const raw=params.get('callbackUrl')||'/dashboard';
 const candidate=new URL(raw,base);
 const target=candidate.origin===base.origin?candidate.pathname+candidate.search:'/dashboard';
 const session=await auth();
 if(session?.needsAccountLink)return NextResponse.redirect(new URL('/auth/link-account',base));
 if(session?.user?.id)return NextResponse.redirect(new URL(target,base));
 await signIn('enjoy-sso',{redirectTo:target});
}
