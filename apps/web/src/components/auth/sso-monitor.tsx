'use client';
import {useEffect} from 'react';
import {useSession} from 'next-auth/react';
export function SsoMonitor(){const {status,data}=useSession();useEffect(()=>{if(status!=='authenticated'||!data?.user?.id)return;let last=0;let busy=false;
 const check=async(activity=false)=>{if(document.hidden||busy)return;busy=true;try{const response=await fetch('/api/auth/sso/session',activity?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'activity'})}:{cache:'no-store'});if(response.status===401)window.location.assign('/login?error=session_expired');}finally{busy=false;}};
 const touch=()=>{if(Date.now()-last<15000)return;last=Date.now();void check(true).catch(()=>{});};
 const timer=setInterval(()=>void check().catch(()=>{}),15000);const visibility=()=>{if(!document.hidden)void check().catch(()=>{});};
 for(const event of ['pointerdown','keydown','wheel'])window.addEventListener(event,touch,{passive:true});document.addEventListener('visibilitychange',visibility);
 return()=>{clearInterval(timer);for(const event of ['pointerdown','keydown','wheel'])window.removeEventListener(event,touch);document.removeEventListener('visibilitychange',visibility);};},[status,data?.user?.id]);return null;}
